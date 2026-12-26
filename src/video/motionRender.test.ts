import assert from "node:assert/strict";
import * as os from "node:os";
import * as path from "node:path";
import { it, mock } from "node:test";
import { findFfmpeg } from "./ffmpeg.js";
import { renderMotion } from "./motionRender.js";

it(
  "tries once more when the browser quits, then says how it ended",
  { skip: !findFfmpeg() },
  async () => {
    const log = mock.method(console, "log", () => undefined);
    // Node does not know Chrome's flags, so it quits at once with code 9
    const job = {
      ...{ browser: process.execPath, ffmpeg: findFfmpeg()!.ffmpeg, root: os.tmpdir() },
      ...{ html: "/a.html", output: path.join(os.tmpdir(), "never-made.mp4") },
      ...{ width: 64, height: 64, fps: 10, seconds: 1, transparent: false },
    };
    await assert.rejects(renderMotion(job), /closed unexpectedly/);
    assert.equal(log.mock.callCount(), 1);
    log.mock.restore();
  },
);
