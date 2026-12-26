import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as http from "node:http";
import { probeTunnel, TunnelMonitor, type TunnelProbe } from "./tunnelMonitor.js";

const BAD: TunnelProbe = { ok: false, detail: "timeout" };
const GOOD: TunnelProbe = { ok: true };

function setup(healthyIntervalMs = 600_000) {
  const s = { now: 0, probe: GOOD as TunnelProbe, probes: 0, restarts: 0, restartFails: false };
  const states: string[] = [];
  const monitor = new TunnelMonitor({
    healthyIntervalMs,
    now: () => s.now,
    probe: async () => {
      s.probes++;
      return s.probe;
    },
    restart: async () => {
      s.restarts++;
      if (s.restartFails) {
        throw new Error("failed to open muxado stream");
      }
    },
    publish: (state) => void states.push(state),
  });
  const ticks = async (n: number) => {
    for (let i = 0; i < n; i++) {
      s.now += 30_000;
      await monitor.tick();
    }
  };
  return { s, states, monitor, ticks };
}

describe("TunnelMonitor", () => {
  it("stays far below ngrok's 20,000 requests/month while healthy", async () => {
    const { s, ticks } = setup();
    await ticks(2 * 60 * 24); // one day
    assert.ok(s.probes * 31 < 5_000, `${s.probes} probes a day`);
  });

  it("ignores one slow probe, reports a second, restarts on the third", async () => {
    const { s, states, monitor, ticks } = setup();
    monitor.poke();
    s.probe = BAD;
    await ticks(1);
    assert.deepEqual(states, []);
    await ticks(1);
    assert.deepEqual(states, ["reconnecting"]);
    assert.equal(s.restarts, 0);
    await ticks(1);
    assert.equal(s.restarts, 1);
  });

  it("never gives up, and only says connected after a probe succeeds", async () => {
    const { s, states, monitor, ticks } = setup();
    monitor.poke();
    s.probe = BAD;
    s.restartFails = true;
    await ticks(60);
    assert.ok(s.restarts > 10, `${s.restarts} restarts`);
    assert.equal(states.includes("connected"), false);
    s.probe = GOOD;
    await ticks(1);
    assert.equal(states.at(-1), "connected");
  });

  it("reports a used-up ngrok quota as an error and does not restart for it", async () => {
    const { s, states, monitor, ticks } = setup();
    monitor.poke();
    s.probe = { ok: false, quota: true, detail: "monthly limit" };
    await ticks(40);
    assert.deepEqual(states, ["error"]);
    assert.equal(s.restarts, 0);
    assert.ok(s.probes <= 3, `${s.probes} probes`);
  });

  it("probes straight away after the computer slept", async () => {
    const { s, monitor, ticks } = setup();
    await ticks(1);
    const before = s.probes;
    s.now += 120_000;
    await monitor.tick();
    assert.equal(s.probes, before + 1);
  });

  it("recovers when a restart hangs forever", async () => {
    let restarts = 0;
    let now = 0;
    const monitor = new TunnelMonitor({
      healthyIntervalMs: 0,
      restartTimeoutMs: 20,
      now: () => now,
      probe: async () => BAD,
      restart: () => {
        restarts++;
        return new Promise(() => undefined);
      },
      publish: () => undefined,
    });
    for (let i = 0; i < 8; i++) {
      now += 60_000;
      await monitor.tick();
    }
    assert.ok(restarts >= 2, `${restarts} restarts`);
  });
});

describe("probeTunnel", () => {
  const serve = async (
    handler: http.RequestListener,
    run: (url: string) => Promise<void>,
  ): Promise<void> => {
    const server = http.createServer(handler);
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      await run(`http://127.0.0.1:${(server.address() as { port: number }).port}`);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  };

  it("accepts only our own health reply", async () => {
    await serve(
      (_q, r) => r.end('{"ok":true}'),
      async (url) => assert.equal((await probeTunnel(url)).ok, true),
    );
    await serve(
      (_q, r) => r.end("<html>Wi-Fi login</html>"),
      async (url) => assert.equal((await probeTunnel(url)).ok, false),
    );
  });

  it("recognises ngrok's monthly limit error", async () => {
    await serve(
      (_q, r) => r.writeHead(403, { "ngrok-error-code": "ERR_NGROK_727" }).end("x"),
      async (url) => {
        const res = await probeTunnel(url);
        assert.equal(res.quota, true);
        assert.match(res.detail ?? "", /limit/i);
      },
    );
  });
});
