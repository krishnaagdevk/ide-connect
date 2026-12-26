import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { copySkill, findSkills, parseGithubUrl } from "../skills/addSkill.js";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { setTestConfig } from "../testing/vscodeStub.js";
import { findFfmpeg } from "../video/ffmpeg.js";
import { findPythonWith } from "../video/transcribe.js";
import { checkSkillArgs } from "./ffmpegSkill.js";

const tools = findFfmpeg();
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const text = (r: McpToolCallResult) => r.content?.at(-1)?.text ?? "";
const json = (r: McpToolCallResult): Json => {
  assert.ok(!r.isError, text(r));
  return JSON.parse(text(r)) as Json;
};

describe("video_skill", { skip: tools ? false : "ffmpeg is not installed" }, () => {
  let h: McpTestHarness;
  const file = (...p: string[]) => path.join(h.workspaceDir, "clip", ...p);
  const skill = async (tool: string, ...args: string[]): Promise<Json> => {
    let r = json(await h.callTool("video_skill", { dir: "clip", tool, args }));
    while (r.status === "running") {
      r = json(await h.callTool("wait_for_process_output", { job_id: r.job_id }));
    }
    return r;
  };

  before(async () => {
    h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    fs.mkdirSync(file("media"), { recursive: true });
    fs.mkdirSync(file("src"));
    execFileSync(tools!.ffmpeg, [
      ...["-v", "error", "-f", "lavfi", "-i", "testsrc=s=640x360:d=4:r=25"],
      ...["-f", "lavfi", "-i", "sine=440:d=4", "-pix_fmt", "yuv420p", file("media", "take.mp4")],
    ]);
    fs.copyFileSync(file("media", "take.mp4"), path.join(h.rootDir, "outside.mp4"));
    fs.writeFileSync(file("cues.txt"), "Hello there\n");
    fs.writeFileSync(file(".env"), "API_KEY=12345\n");
  });
  after(() => h?.dispose());

  it("edits, measures and cleans up after itself", async (t) => {
    if (!(await findPythonWith("ffmpeg-skill"))) {
      return t.skip("no Python 3.10");
    }
    const before = fs.readFileSync(file("media", "take.mp4"));
    const cut = await skill(
      "cut",
      ...["media/take.mp4", "--start", "1", "--end", "3", "-o", "media/part.mp4"],
    );
    assert.equal(cut.status, "done", JSON.stringify(cut));
    assert.ok(fs.statSync(file("media", "part.mp4")).size > 1_000);
    assert.equal((await skill("probe", "media/part.mp4")).status, "done");
    // A failed check is an answer
    const check = await skill("check", "media/part.mp4", "--platform", "reels");
    assert.equal(check.status, "done", JSON.stringify(check));
    assert.match(JSON.stringify(await skill("fit", "--help")), /--aspect/);

    const again = await skill("cut", "media/take.mp4", "--start", "1", "-o", "media/part.mp4");
    assert.equal(again.status, "failed", "must not replace a file");
    assert.ok(before.equals(fs.readFileSync(file("media", "take.mp4"))));
    assert.deepEqual(fs.readdirSync(file(".video")), []);
  });

  it("stays inside the project and away from secrets", async (t) => {
    if (!(await findPythonWith("ffmpeg-skill"))) {
      return t.skip("no Python 3.10");
    }
    const outside = path.join(h.rootDir, "outside.mp4");
    for (const [tool, ...args] of [
      ["cut", outside, "--start", "1", "-o", "media/x.mp4"],
      ["cut", "../../outside.mp4", "--start", "1", "-o", "media/x.mp4"],
      ["cut", "media/take.mp4", "--start", "1", "-o", "src/x.mp4"],
      ["cut", "media/take.mp4", "--start", "1", "-o", path.join(h.rootDir, "x.mp4")],
    ]) {
      assert.equal((await skill(tool, ...args)).status, "failed", args.join(" "));
    }
    assert.deepEqual(fs.readdirSync(file("src")), []);
    assert.equal(fs.existsSync(path.join(h.rootDir, "x.mp4")), false);

    setTestConfig("ideconnect", "autonomy", "ask"); // prompts are answered with no
    for (const env of [".env", "./media/../.env", path.resolve(file(".env"))]) {
      for (const args of [["--text", env], [`--text=${env}`]]) {
        const r = await h.callTool("video_skill", {
          ...{ dir: "clip", tool: "caption" },
          args: ["media/take.mp4", ...args, "-o", "media/secret.mp4"],
        });
        assert.equal(r.isError, true);
        assert.match(text(r), /Reading this file was denied|RECENTLY_DENIED/, args.join(" "));
      }
    }
  });

  it("refuses flags that replace files, load models or run project files", () => {
    for (const [tool, ...args] of [
      ["cut", "a.mp4", "--overwrite"],
      ["cut", "a.mp4", "--over"],
      ["caption", "a.mp4", "--model=x.pt"],
      ["silence", "a.mp4", "--mode", "x.pt"],
      ["render", "project.json"],
      ["render", "--template", "../evil.json", "a.mp4"],
      ["render", "--template", "reels", "project.json"],
    ]) {
      assert.throws(
        () => checkSkillArgs(tool, args),
        /not available|needs --template/,
        args.join(" "),
      );
    }
    checkSkillArgs("caption", ["a.mp4", "--srt", "a.srt", "--mode", "mux", "-o", "b.mp4"]);
    checkSkillArgs("render", ["--template", "reels", "a.mp4", "--brand", "brand.json"]);
  });
});

describe("user skills", () => {
  it("adds a skill without links or git data, and reads only its own files", async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), "ideconnect-home-"));
    const saved = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
    Object.assign(process.env, { HOME: home, USERPROFILE: home });
    const h = await McpTestHarness.create({
      toolProfile: "lite",
    });
    try {
      const repo = path.join(home, "repo");
      fs.mkdirSync(path.join(repo, "skills", "Clean Code", "references"), { recursive: true });
      fs.mkdirSync(path.join(repo, ".git"));
      const from = path.join(repo, "skills", "Clean Code");
      fs.writeFileSync(path.join(from, "SKILL.md"), "---\ndescription: Tidy\n---\nBe tidy");
      fs.writeFileSync(path.join(from, "references", "a.md"), "0123456789".repeat(5_000));
      fs.writeFileSync(path.join(home, "secret.txt"), "secret");
      const linked = path.join(home, "linked");
      fs.mkdirSync(linked);
      fs.writeFileSync(path.join(linked, "l.md"), "outside");
      fs.symlinkSync(linked, path.join(from, "link"), "junction");

      const found = await findSkills(repo, "repo");
      assert.deepEqual(
        found.map((s) => [s.name, s.description]),
        [["clean-code", "Tidy"]],
      );
      const to = path.join(home, ".ideconnect", "skills", "clean-code");
      await copySkill(found[0].folder, to);
      await copySkill(found[0].folder, to); // again, as an update
      assert.deepEqual(fs.readdirSync(to).sort(), ["SKILL.md", "references"]);
      assert.deepEqual(fs.readdirSync(path.dirname(to)), ["clean-code"]);

      const use = (args: Json) => h.callTool("use_skill", args);
      const loaded = json(await use({ name: "clean-code" }));
      assert.match(loaded.instructions, /Be tidy/);
      assert.ok(!JSON.stringify(loaded).includes(path.basename(home)), "shows a private path");
      const part = json(await use({ name: "clean-code", file: "references/a.md", offset: 40_000 }));
      assert.equal(part.text.length, 10_000);
      fs.symlinkSync(linked, path.join(to, "link"), "junction");
      for (const file of ["../../../secret.txt", "link/l.md", path.join(home, "secret.txt"), "."]) {
        assert.equal((await use({ name: "clean-code", file })).isError, true, file);
      }
      const { skills } = json(await use({}));
      assert.deepEqual(
        skills.map((s: Json) => [s.name, s.from]),
        [
          ["clean-code", "user"],
          ["explainer-video", "built-in"],
          ["ffmpeg-skill", "built-in"],
          ["remotion-video", "built-in"],
          ["video-studio", "built-in"],
        ],
      );
    } finally {
      await h.dispose();
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  it("understands GitHub links and refuses everything else", () => {
    assert.deepEqual(parseGithubUrl("https://github.com/a/b.git"), {
      url: "https://github.com/a/b.git",
      folder: "",
    });
    assert.deepEqual(parseGithubUrl("github.com/a/b.c/tree/main/skills/x"), {
      url: "https://github.com/a/b.c.git",
      branch: "main",
      folder: "skills/x",
    });
    for (const bad of [
      ...["https://evil.com/a/b", "https://github.com.evil.com/a/b", "ext::sh -c x"],
      ...["https://github.com/a/b/tree/main/../..", "https://github.com/a/b/tree/--upload-pack"],
      ...["file:///c/x", "https://github.com/a"],
    ]) {
      assert.equal(parseGithubUrl(bad), undefined, bad);
    }
  });
});
