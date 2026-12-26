import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { after, before, describe, it } from "node:test";
import { McpToolBridge } from "../agent/toolBridge.js";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { isToolAllowedForScope } from "./server.js";
import { VIDEO_STEPS } from "./toolDefinitions.js";
import { stepArguments } from "./videoGateway.js";

const text = (r: McpToolCallResult) => r.content!.map((c) => c.text ?? "").join("\n");

/** Claude's tool search and similar ones rank by shared words. This does the same, in small. */
function rank(tools: Array<{ name: string; description?: string }>, request: string): string[] {
  const words = (s: string) =>
    (s.toLowerCase().match(/[a-z]+/g) ?? []).map((w) => w.replace(/(ing|es|s|e)$/, ""));
  const docs = tools.map((t) => new Set(words(`${t.name.replace(/_/g, " ")} ${t.description}`)));
  const score = (doc: Set<string>) =>
    [...new Set(words(request))]
      .filter((w) => doc.has(w))
      .reduce((sum, w) => sum + Math.log(1 + docs.length / docs.filter((d) => d.has(w)).length), 0);
  return tools
    .map((t, i) => ({ name: t.name, score: score(docs[i]) }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((t) => t.name);
}

/** What people type, and the tools that would be a right first step. */
const REQUESTS: Array<[string, string[]]> = [
  ["edit my video and add captions", ["video_open", "video_run"]],
  ["make a short reel from this clip", ["video_open", "video_run"]],
  ["add a voice-over and music", ["video_open", "video_run"]],
  ["generate an image for my page", ["video_run"]],
  ["fix the error in my code", ["edit_file", "search_file", "start_session", "get_diagnostics"]],
  ["look at my project on my computer", ["start_session", "get_repo_map", "read_files"]],
  ["explain this code", ["read_file", "read_files", "start_session"]],
  ["install the packages and build it", ["run_command", "run_checks"]],
  ["run the tests", ["run_tests", "run_checks"]],
  ["start the dev server", ["start_process"]],
  ["what changed since the last commit", ["git_diff", "git_status"]],
  ["continue my work", ["start_session"]],
];

describe("tools a chat can recognise", () => {
  let h: McpTestHarness;
  before(async () => {
    h = await McpTestHarness.create({
      toolProfile: "core",
      config: { autonomy: "unrestricted" },
    });
  });
  after(() => h.dispose());

  it("finds a right tool among the first three for what people ask", async () => {
    const tools = await h.listTools();
    for (const [request, right] of REQUESTS) {
      const top = rank(tools, request).slice(0, 3);
      assert.ok(
        top.some((name) => right.includes(name)),
        `"${request}" found ${top.join(", ")}`,
      );
    }
  });

  it("always lists the way into video, and explains the rest when a video is opened", async () => {
    const tools = await h.listTools();
    const names = tools.map((t) => t.name);
    assert.ok(["video_open", "video_inspect", "video_run"].every((n) => names.includes(n)));
    assert.ok(names.every((n) => !VIDEO_STEPS.has(n)));
    assert.doesNotMatch(JSON.stringify(tools), /\$schema|"execution"|"items":\[/);
    const opened = text(await h.callTool("video_open", { dir: "clip" }));
    for (const step of VIDEO_STEPS) {
      assert.ok(opened.includes(`"${step}":"`), step);
    }
    assert.match(text(await h.callTool("start_session", {})), /you_can/);
  });

  it("runs a step under its own name, however the chat writes the arguments", async () => {
    const edit = { version: 1, clips: [{ background: "#102030", duration: 1 }] };
    fs.mkdirSync(path.join(h.workspaceDir, "clip"), { recursive: true });
    fs.writeFileSync(path.join(h.workspaceDir, "clip", "project.video.json"), JSON.stringify(edit));
    const tool = "video_validate";
    for (const args of [
      { tool, args: '{"dir":"clip"}' },
      { tool, args: { dir: "clip" } },
      { tool, dir: "clip" },
    ]) {
      assert.match(text(await h.callTool("video_run", args)), /"valid":true/);
    }
    // A chat that remembers the name may skip video_run
    assert.match(text(await h.callTool(tool, { dir: "clip" })), /"valid":true/);

    const wrong = async (args: object) => {
      const r = await h.callTool("video_run", args as Record<string, unknown>);
      assert.equal(r.isError, true);
      return text(r);
    };
    assert.match(await wrong({ tool, args: "{dir: clip}" }), /not valid JSON/);
    assert.match(await wrong({ tool, args: '{"dir":5}' }), /dir/);
    assert.match(await wrong({ tool: "run_command", args: '{"command":"dir"}' }), /video_render/);
  });

  it("gives the built-in agent the same tools", async () => {
    const bridge = new McpToolBridge({
      services: h.services,
      workspace: h.services.workspace,
    } as unknown as ConstructorParameters<typeof McpToolBridge>[0]);
    const names = (await bridge.listTools()).map((t) => t.name);
    assert.ok(names.includes("video_run") && !names.includes("video_render"));
    await bridge.close();
  });

  it("keeps video_run away from tokens that may not run things", () => {
    assert.equal(isToolAllowedForScope("video_run", "edit"), false);
    assert.equal(isToolAllowedForScope("video_run", "read"), false);
    assert.throws(() => stepArguments({ args: "[]" }), /JSON object/);
  });
});
