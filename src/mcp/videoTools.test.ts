import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { findFfmpeg } from "../video/ffmpeg.js";
import { parseWords } from "../video/transcribe.js";
import { skillDescription } from "./skillTools.js";

const tools = findFfmpeg();
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const json = (r: McpToolCallResult): Json => {
  const text = r.content?.filter((c) => c.type === "text").at(-1)?.text ?? "";
  assert.ok(!r.isError, text);
  return JSON.parse(text) as Json;
};

describe("video tools", { skip: tools ? false : "ffmpeg is not installed" }, () => {
  let h: McpTestHarness;
  const file = (...p: string[]) => path.join(h.workspaceDir, "clip", ...p);
  const ff = (...args: string[]) =>
    execFileSync(tools!.ffmpeg, ["-v", "error", "-y", ...args], { stdio: "pipe" });
  const save = (edit: unknown) =>
    fs.writeFileSync(file("project.video.json"), JSON.stringify(edit));
  const render = async (mode: string) => {
    let r = json(await h.callTool("video_render", { dir: "clip", mode }));
    const { file: out } = r;
    while (r.status === "running") {
      r = json(await h.callTool("wait_for_process_output", { job_id: r.job_id }));
    }
    assert.equal(r.status, "done", JSON.stringify(r));
    return out as string;
  };

  before(async () => {
    h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    fs.mkdirSync(file("media"), { recursive: true });
    // 2 s red with a tone, 2 s blue and silent, 2 s green with a tone
    ff(
      ...[
        "-f",
        "lavfi",
        "-i",
        "color=red:s=640x360:d=2:r=25[a];color=blue:s=640x360:d=2:r=25[b];color=lime:s=640x360:d=2:r=25[c];[a][b][c]concat=n=3",
      ],
      ...["-f", "lavfi", "-i", "sine=440:d=6,volume='if(between(t,2,4),0,1)':eval=frame"],
      ...["-pix_fmt", "yuv420p", "-shortest", file("media", "take.mp4")],
    );
    ff("-f", "lavfi", "-i", "testsrc=s=800x600", "-frames:v", "1", file("media", "pic.png"));
    // A name ffmpeg would otherwise read as a numbered sequence
    fs.renameSync(file("media", "pic.png"), file("media", "pic [1]%d.png"));
    ff("-f", "lavfi", "-i", "sine=220:d=2", file("media", "music.mp3"));
  });
  after(() => h?.dispose());

  it("finds cuts, pauses and frames in footage", async () => {
    const at = { path: "clip/media/take.mp4" };
    const cuts = json(await h.callTool("video_inspect", { ...at, what: "scenes" })).cuts;
    assert.deepEqual(cuts, [2, 4]);
    const { keep } = json(await h.callTool("video_inspect", { ...at, what: "silences" }));
    assert.equal(keep.length, 2);
    assert.ok(Math.abs(keep[0].to - 2.1) < 0.1 && Math.abs(keep[1].from - 3.9) < 0.1);
    const loud = json(await h.callTool("video_inspect", { ...at, what: "loudness" }));
    assert.ok(loud.lufs < -5 && loud.lufs > -40);
    const frames = await h.callTool("video_inspect", { ...at, what: "frames", times: [1, 3] });
    const image = frames.content?.find((c) => c.type === "image") as unknown as { data: string };
    assert.deepEqual([...Buffer.from(image.data, "base64").subarray(0, 2)], [0xff, 0xd8]);
  });

  it("renders an edit that uses every feature, at the planned length", async () => {
    const opened = json(await h.callTool("video_open", { dir: "clip" }));
    assert.equal(opened.project.exists, false);
    assert.equal(opened.media.length, 3);

    fs.mkdirSync(file("words"));
    fs.writeFileSync(file("words", "take.json"), JSON.stringify([{ w: "hello", s: 0.2, e: 0.6 }]));
    save({
      version: 1,
      canvas: { w: 720, h: 1280, fps: 30, fit: "blur" },
      sources: { a: "media/take.mp4" },
      clips: [
        { src: "a", in: 0, out: 2, saturation: 0.5 },
        { src: "a", in: 4, out: 6, speed: 0.4, volumeDb: -6 },
        {
          src: "media/pic [1]%d.png",
          duration: 2,
          zoom: [1, 1.3],
          transition: { type: "slideleft", d: 0.5 },
        },
        { background: "#0000ff", duration: 1 },
        { src: "a", in: 0, out: 1, mute: true, transition: { d: 0.3 } },
      ],
      overlays: [
        { text: "It's {50%}: a, b; [c]\\n", at: 0.2, for: 1.5, pos: "top", anim: "pop", box: true },
        { src: "media/pic [1]%d.png", at: 1, for: 1, pos: "bottom-right" },
        { src: "a", in: 1, at: 3, for: 1, width: 1 },
      ],
      captions: {},
      audio: { music: "media/music.mp3", tracks: [{ src: "a", at: 1, db: -10 }] },
    });
    const expected = 2 + 5 + 2 - 0.5 + 1 + 1 - 0.3;
    const [draft, final] = [await render("draft"), await render("final")];
    assert.equal(draft, "clip/renders/draft-001.mp4");
    const d = json(await h.callTool("video_inspect", { path: draft, what: "probe" }));
    const f = json(await h.callTool("video_inspect", { path: final, what: "probe" }));
    assert.deepEqual([d.width, d.height, f.width, f.height], [540, 960, 720, 1280]);
    for (const out of [d, f]) {
      assert.ok(out.hasAudio && Math.abs(out.duration - expected) < 0.1, `${out.duration}`);
    }
    assert.deepEqual(fs.readdirSync(file(".video")), []);
  });

  it("moves the camera, crops to the subject in another shape, and warns before a render", async () => {
    // Left half red, right half blue
    ff(
      ...[
        "-f",
        "lavfi",
        "-i",
        "color=red:s=320x360:d=3:r=25[l];color=blue:s=320x360:d=3:r=25[r];[l][r]hstack",
      ],
      ...["-pix_fmt", "yuv420p", file("media", "halves.mp4")],
    );
    const pixel = (out: string, at: number, crop: string) => [
      ...execFileSync(tools!.ffmpeg, [
        ...["-v", "error", "-ss", String(at), "-i", path.join(h.workspaceDir, out)],
        ...["-frames:v", "1", "-vf", `crop=${crop},scale=1:1:flags=area,format=rgb24`],
        ...["-f", "rawvideo", "-"],
      ]),
    ];
    const isRed = ([r, , b]: number[]) => r > 180 && b < 80;
    const isBlue = ([r, , b]: number[]) => b > 180 && r < 80;
    const camera = [{ t: 0.5 }, { t: 1.5, zoom: 2, x: 1 }, { t: 2.5, zoom: 2, x: 0 }];
    const edit = {
      version: 1,
      canvas: { w: 640, h: 360, fps: 30 },
      clips: [{ src: "media/halves.mp4", camera, focus: [1, 0.5] }],
      overlays: [{ text: "far too many words to read here", at: 0, for: 0.5 }],
    };
    save(edit);
    const left = "20:20:10:300";
    const wide = await render("draft");
    assert.ok(isRed(pixel(wide, 0.2, left)), "starts on the whole picture");
    assert.ok(isBlue(pixel(wide, 1.5, left)), "then only the right half");
    assert.ok(isRed(pixel(wide, 2.8, "20:20:600:300")), "then only the left half");

    save({ ...edit, clips: [{ src: "media/halves.mp4", focus: [1, 0.5] }] });
    let tall = json(await h.callTool("video_render", { dir: "clip", aspect: "9:16" }));
    assert.match(tall.warnings.join(), /too short to read/);
    const { file: out } = tall;
    while (tall.status === "running") {
      tall = json(await h.callTool("wait_for_process_output", { job_id: tall.job_id }));
    }
    const { width, height } = json(await h.callTool("video_inspect", { path: out, what: "probe" }));
    assert.deepEqual([width, height], [360, 640]);
    assert.ok(isBlue(pixel(out, 1, left)), "cropping keeps the focus point");

    save({ ...edit, clips: [{ src: "media/halves.mp4", camera, zoom: 2 }] });
    const both = await h.callTool("video_validate", { dir: "clip" });
    assert.match(JSON.stringify(both.content), /either .*zoom.* or .*camera/);

    const slim = await h.callTool("video_open", { dir: "clip", guide: false });
    const full = await h.callTool("video_open", { dir: "clip" });
    const size = (r: McpToolCallResult) => JSON.stringify(r.content).length;
    assert.ok(size(slim) < size(full) / 4, `${size(slim)} of ${size(full)}`);
    const { schema } = json(full);
    assert.match(schema, /src\?: string/);
    assert.match(schema, /speed\?: 0\.25\.\.4 \| \[0\.25\.\.4, 0\.25\.\.4\]/);
  });

  it("renders a video with no footage and no sound", async () => {
    save({
      version: 1,
      canvas: { w: 320, h: 240 },
      clips: [{ background: "#102030", duration: 1 }],
      overlays: [{ text: "Hi", at: 0, for: 1 }],
    });
    assert.match(await render("draft"), /^clip\/renders\/draft-\d+\.mp4$/);
  });

  it("refuses paths outside the project, disguised scripts, and leaves nothing behind", async () => {
    fs.writeFileSync(path.join(h.rootDir, "secret.mp4"), "x");
    const text = async (name: string, args: Json) => {
      const r = await h.callTool(name, args);
      assert.equal(r.isError, true);
      return r.content?.map((c) => c.text).join("\n") ?? "";
    };
    await text("video_inspect", { path: "../secret.mp4", what: "probe" });
    await text("video_inspect", { path: "clip/project.video.json", what: "probe" });
    fs.writeFileSync(file("media", "script.mp4"), `ffconcat version 1.0\nfile take.mp4\n`);
    assert.match(
      await text("video_inspect", { path: "clip/media/script.mp4", what: "probe" }),
      /Cannot read media/,
    );
    const before = fs.readdirSync(file("renders"));
    save({ version: 1, clips: [{ src: "media/take.mp4", out: 99 }] });
    assert.match(await text("video_render", { dir: "clip" }), /past the end/);
    assert.deepEqual(fs.readdirSync(file("renders")), before);
  });

  it("shows images, reducing large ones", async () => {
    const small = await h.callTool("view_image", { path: "clip/media/pic [1]%d.png" });
    assert.equal(
      small.content?.some((c) => c.type === "image"),
      true,
    );
    ff(
      "-f",
      "lavfi",
      "-i",
      "nullsrc=s=1600x1200,geq=random(1)*255:128:128",
      "-frames:v",
      "1",
      file("big.png"),
    );
    const big = await h.callTool("view_image", { path: "clip/big.png" });
    const image = big.content?.find((c) => c.type === "image") as unknown as { mimeType: string };
    assert.equal(image.mimeType, "image/jpeg");
  });
});

describe("project skills", () => {
  it("lists skills and commands, loads one, and mentions them at session start", async () => {
    const h = await McpTestHarness.create({
      toolProfile: "lite",
    });
    try {
      const put = (rel: string, text: string) => {
        const p = path.join(h.workspaceDir, rel);
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, text);
      };
      put(
        ".claude/skills/ship/SKILL.md",
        "---\nname: ship\ndescription: >-\n  How we\n  release\n---\nDo it",
      );
      put(".claude/commands/fix.md", "Fix issue $ARGUMENTS now");
      const { skills } = json(await h.callTool("use_skill"));
      assert.deepEqual(
        skills
          .filter((s: Json) => s.from === "project")
          .map((s: Json) => [s.name, s.kind, s.description]),
        [
          ["ship", "skill", "How we release"],
          ["fix", "command", ""],
        ],
      );
      const fix = json(await h.callTool("use_skill", { name: "/fix", arguments: "$& 7" }));
      assert.equal(fix.instructions, "Fix issue $& 7 now");
      assert.equal((await h.callTool("use_skill", { name: "../x" })).isError, true);
      const { names } = json(await h.callTool("start_session")).skills;
      assert.deepEqual(names.slice(0, 2), ["ship", "fix"]);
      assert.ok(names.includes("ffmpeg-skill"));
    } finally {
      await h.dispose();
    }
  });

  it("reads descriptions and ignores broken word entries", () => {
    assert.equal(skillDescription('---\ndescription: "A: b"\n---'), "A: b");
    assert.equal(skillDescription("no front matter"), "");
    assert.deepEqual(parseWords('[{"w":"a","s":1,"e":2},{"w":"b"},null]'), [
      { w: "a", s: 1, e: 2 },
    ]);
  });
});
