import { afterEach, it } from "node:test";
import assert from "node:assert/strict";
import { setNgrokForTests } from "./loadNgrok.js";
import { startNgrokTunnel } from "./tunnel.js";
import type { Logger } from "../logger.js";

const log = { info() {}, warn() {}, error() {} } as unknown as Logger;
afterEach(() => setNgrokForTests(undefined));

it("restarting after the ngrok session died opens a new session", async () => {
  // Same shape as the SDK: one cached session, replaced only by force_new_session or kill().
  let session: { alive: boolean } | undefined;
  const listener = () => ({
    url: () => "https://x.ngrok-free.app",
    close: async () => {
      if (!session?.alive) {
        throw new Error("failed to open muxado stream");
      }
    },
  });
  setNgrokForTests({
    forward: async (cfg: { force_new_session?: boolean }) => {
      if (!session || cfg.force_new_session) {
        session = { alive: true };
      }
      if (!session.alive) {
        throw new Error("failed to start listener: failed to open muxado stream");
      }
      return listener();
    },
    kill: async () => {
      if (!session?.alive) {
        throw new Error("failed to open muxado stream");
      }
      session = undefined;
    },
  } as never);

  const first = await startNgrokTunnel(1, { authtoken: "t" }, log);
  session!.alive = false; // network dropped
  await first.stop();
  const second = await startNgrokTunnel(1, { authtoken: "t" }, log);
  assert.equal(second.connectorUrl, "https://x.ngrok-free.app/mcp");
});
