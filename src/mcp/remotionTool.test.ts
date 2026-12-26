import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, it } from "node:test";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { findBrowser, findFfmpeg, findOnPath } from "../video/ffmpeg.js";

const ready = findFfmpeg() && findBrowser() && findOnPath("node");
const text = (r: McpToolCallResult) => r.content!.map((c) => c.text ?? "").join("\n");

// Stands in for @remotion/cli: writes real media with ffmpeg and records how it was called
const FAKE_CLI = `
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"); const path = require("node:path");
const args = process.argv.slice(2);
fs.writeFileSync("called.json", JSON.stringify(args));
const ff = (...a) => execFileSync(process.env.TEST_FFMPEG || "ffmpeg", ["-v", "error", "-y", ...a]);
if (args[0] === "compositions") console.log("Bundling 100%\\nThe following compositions are available:\\n\\nTitle 30 1280x720 60 (2.00 sec)");
else if (args[2] === "Broken") { console.error("Could not find composition"); process.exit(1); }
else if (args.includes("--sequence")) {
  fs.mkdirSync(args[3], { recursive: true });
  for (const n of ["05", "40"]) ff("-f", "lavfi", "-i", "color=red:s=64x36", "-frames:v", "1", path.join(args[3], "element-" + n + ".png"));
} else ff("-f", "lavfi", "-i", "color=blue:s=64x36:d=1", "-pix_fmt", "yuv420p", args[3]);
`;

describe("remotion_render", { skip: ready ? false : "needs ffmpeg, a browser and node" }, () => {
  it("lists, shows frames and renders with the project's own Remotion", async () => {
    const h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    try {
      const at = (...p: string[]) => path.join(h.workspaceDir, "promo", ...p);
      const call = (args: object) => h.callTool("remotion_render", { dir: "promo", ...args });
      fs.mkdirSync(at("src"), { recursive: true });
      fs.writeFileSync(at("src", "index.tsx"), "");
      assert.match(text(await call({ mode: "list" })), /use_skill remotion-video/);

      fs.mkdirSync(at("node_modules/@remotion/cli"), { recursive: true });
      fs.writeFileSync(at("node_modules/@remotion/cli/remotion-cli.js"), FAKE_CLI);
      assert.match(text(await call({ mode: "list" })), /"Title 30 1280x720 60/);

      const seen = await call({ mode: "frames", composition: "Title", frames: [40, 5, 40] });
      assert.ok(
        seen.content!.some((c) => c.type === "image"),
        text(seen),
      );
      assert.match(text(seen), /"frames":\[5,40\]/);

      const props = { title: 'It\'s "50%" & more' };
      const made = await call({ mode: "render", composition: "Title", props });
      assert.match(text(made), /"src":"media\/title\.mp4"/);
      const args = JSON.parse(fs.readFileSync(at("called.json"), "utf8")) as string[];
      assert.ok(args.includes(`--props=${JSON.stringify(props)}`));

      assert.match(text(await call({ mode: "render", composition: "Broken" })), /Could not find/);
      assert.match(text(await call({ mode: "render" })), /Give \\?"composition/);
      assert.ok((await call({ mode: "list", entry: "../../x.tsx" })).isError);
      assert.ok((await call({ mode: "list", entry: "--config=x.ts" })).isError);
      assert.deepEqual(fs.readdirSync(at("media")), ["title.mp4"]);
      assert.deepEqual(fs.readdirSync(at(".video")), []);
    } finally {
      await h.dispose();
    }
  });
});
