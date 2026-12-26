import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import * as http from "node:http";
import * as net from "node:net";
import * as os from "node:os";
import * as path from "node:path";
import { gzipSync } from "node:zlib";
import { registerWindowWithHub, sendHubHeartbeat } from "./hubClient.js";
import { startHubServer, type HubServerHandle } from "./hubServer.js";

describe("hub stays up and keeps projects registered", () => {
  let hub: HubServerHandle;
  let win: http.Server;
  let baseDir: string;
  let mode: "ok" | "reset" | "stream" | "gzip" = "ok";
  let hits = 0;
  const conn = () => ({ port: hub.port, localBaseUrl: "", hubSecret: hub.hubSecret });
  const call = () =>
    fetch(`http://127.0.0.1:${hub.port}/mcp`, {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "x" } }),
    });
  const raw = (target: string) =>
    new Promise<string>((resolve, reject) => {
      const s = net.connect(hub.port, "127.0.0.1", () =>
        s.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`),
      );
      let out = "";
      s.on("data", (d) => (out += d));
      s.on("end", () => resolve(out));
      s.on("error", reject);
      s.setTimeout(3_000, () => reject(new Error("no reply")));
    });

  before(async () => {
    baseDir = await fs.mkdtemp(path.join(os.tmpdir(), "hub-res-"));
    win = http.createServer((req, res) => {
      hits++;
      if (mode === "reset") {
        req.socket.destroy();
      } else if (mode === "stream") {
        res.writeHead(200, { "Content-Type": "text/event-stream" });
        res.write("data: first\n\n");
        setTimeout(() => res.end("data: last\n\n"), 1_000);
      } else if (mode === "gzip") {
        res.writeHead(200, { "Content-Encoding": "gzip" }).end(gzipSync('{"zipped":true}'));
      } else {
        res.end('{"ok":true}');
      }
    });
    await new Promise<void>((r) => win.listen(0, "127.0.0.1", r));
    hub = await startHubServer({
      port: 0,
      hubSecret: "s".repeat(32),
      baseDir,
      requireAuth: false,
      idleShutdownMs: 0,
      healthIntervalMs: 0,
    });
    await registerWindowWithHub(conn(), {
      slug: "app",
      name: "App",
      folder: "App",
      port: (win.address() as net.AddressInfo).port,
      pid: process.pid,
    });
  });
  after(async () => {
    await hub.stop();
    win.closeAllConnections();
    win.close();
    await fs.rm(baseDir, { recursive: true, force: true });
  });

  it("answers malformed URLs instead of crashing", async () => {
    assert.match(await raw("/p/%E0%A4%A/mcp"), /^HTTP\/1\.1 400/);
    assert.match(await raw("//"), /^HTTP\/1\.1 4/);
    assert.equal((await fetch(`http://127.0.0.1:${hub.port}/healthz`)).status, 200);
  });

  it("keeps the project after one dropped reply, and does not run the call twice", async () => {
    mode = "reset";
    hits = 0;
    const res = await call();
    assert.equal(res.status, 503);
    assert.equal(((await res.json()) as { id: number }).id, 7);
    assert.equal(hits, 1);
    mode = "ok";
    assert.deepEqual(await (await call()).json(), { ok: true });
  });

  it("streams replies through and leaves compressed ones intact", async () => {
    mode = "stream";
    const started = Date.now();
    const reader = (await call()).body!.getReader();
    assert.match(new TextDecoder().decode((await reader.read()).value), /first/);
    assert.ok(Date.now() - started < 800, "first event was held back");
    await reader.cancel();
    mode = "gzip";
    assert.deepEqual(await (await call()).json(), { zipped: true });
    mode = "ok";
  });

  it("tells windows the real tunnel state with every heartbeat", async () => {
    await hub.setPublicTunnelInfo({
      publicUrl: "https://a.example",
      tunnelState: "reconnecting",
      tunnelDetail: "HTTP 502",
    });
    const beat = await sendHubHeartbeat(conn(), { slug: "app" });
    assert.deepEqual(beat, {
      registered: true,
      publicUrl: "https://a.example",
      tunnelState: "reconnecting",
      tunnelDetail: "HTTP 502",
    });
    assert.equal((await sendHubHeartbeat(conn(), { slug: "gone" }))?.registered, false);
    assert.equal(await sendHubHeartbeat({ ...conn(), port: 1 }, { slug: "app" }), undefined);
  });

  it("does not drop a busy window that is still sending heartbeats", async () => {
    const beat = { slug: "busy", name: "Busy", folder: "Busy", port: 1, pid: process.pid };
    await registerWindowWithHub(conn(), beat);
    await hub.pruneStaleWindows();
    await hub.pruneStaleWindows();
    await hub.pruneStaleWindows();
    assert.ok(hub.listWindows().some((w) => w.slug === "busy"));
  });
});
