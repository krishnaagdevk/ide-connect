import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { findBrowser, findFfmpeg } from "../video/ffmpeg.js";
import { generateImage } from "../video/imageGenerate.js";
import { readPageFile } from "../video/motionRender.js";

const tools = findFfmpeg();
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const text = (r: McpToolCallResult) =>
  r.content?.filter((c) => c.type === "text").at(-1)?.text ?? "";

describe("media tools", { skip: tools ? false : "ffmpeg is not installed" }, () => {
  let h: McpTestHarness;
  const file = (...p: string[]) => path.join(h.workspaceDir, "clip", ...p);
  const ff = (...args: string[]) =>
    execFileSync(tools!.ffmpeg, ["-v", "error", "-y", ...args], { stdio: "pipe" });
  const call = async (name: string, args: Json): Promise<Json> => {
    const r = await h.callTool(name, { dir: "clip", ...args });
    assert.ok(!r.isError, text(r));
    let out = JSON.parse(text(r)) as Json;
    while (out.status === "running") {
      const next = await h.callTool("wait_for_process_output", { job_id: out.job_id });
      out = { ...out, ...(JSON.parse(text(next)) as Json) };
    }
    return out;
  };
  const refused = async (name: string, args: Json) => {
    const r = await h.callTool(name, { dir: "clip", ...args });
    assert.equal(r.isError, true, text(r));
    return text(r);
  };
  /** Average colour of a frame, optionally over a crop. */
  const colour = (src: string, at: number, crop = "null") => [
    ...execFileSync(
      tools!.ffmpeg,
      [
        ...["-v", "error", "-ss", String(at), "-i", file(src), "-frames:v", "1"],
        ...["-vf", `${crop},scale=1:1:flags=area,format=rgba`, "-f", "rawvideo", "-"],
      ],
      { stdio: "pipe" },
    ),
  ];

  before(async () => {
    h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    fs.mkdirSync(file("media"), { recursive: true });
    ff(
      ...["-f", "lavfi", "-i", "color=red:s=200x100[a];color=blue:s=200x100[b];[a][b]hstack"],
      ...["-frames:v", "1", file("media", "pair.png")],
    );
  });
  after(() => h?.dispose());

  it("saves base64 media under its real type, without replacing files", async () => {
    const base64 = fs.readFileSync(file("media", "pair.png")).toString("base64");
    const first = await call("media_add", { name: "pic", base64 });
    const again = await call("media_add", {
      name: "pic",
      base64: `data:image/png;base64,${base64}`,
    });
    assert.deepEqual([first.src, again.src], ["media/pic.png", "media/pic-2.png"]);
    const script = Buffer.from("<script>alert(1)</script>").toString("base64");
    assert.match(await refused("media_add", { name: "bad", base64: script }), /not an image/);
    assert.match(
      await refused("media_add", { name: "x", url: "http://192.168.0.1/a.png" }),
      /public/,
    );
    await refused("media_add", { name: "../up", base64 });
    await refused("media_add", { dir: "../..", name: "up", base64 });
    await refused("media_add", { dir: ".git", name: "up", base64 });
    assert.deepEqual(fs.readdirSync(file(".video")), []);
  });

  it("takes only recent chat-made pictures from Downloads, in order", async () => {
    const home = path.join(h.workspaceDir, "home");
    const put = (name: string, minutesAgo: number, from = "pair.png") => {
      const to = path.join(home, "Downloads", name);
      fs.copyFileSync(file("media", from), to);
      const when = Date.now() / 1000 - minutesAgo * 60;
      fs.utimesSync(to, when, when);
    };
    fs.mkdirSync(path.join(home, "Downloads"), { recursive: true });
    ff("-f", "lavfi", "-i", "color=lime:s=64x64", "-frames:v", "1", file("media", "green.png"));
    put("Gemini_Generated_Image_new.png", 1, "green.png");
    put("ChatGPT Image Dec 23, 2026.png", 5);
    put("Gemini_Generated_Image_old.png", 90);
    put("passport.png", 0);
    const saved = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
    Object.assign(process.env, { USERPROFILE: home, HOME: home });
    try {
      const { files } = await call("media_add", { name: "scene", downloaded: 2 });
      assert.deepEqual(
        files.map((f: Json) => f.src),
        ["media/scene.png", "media/scene-2.png"],
      );
      assert.ok(colour("media/scene-2.png", 0)[1] > 200, "newest last");
      const message = await refused("media_add", { name: "more", downloaded: 3 });
      assert.match(message, /Found 2 of 3/);
      assert.doesNotMatch(message, /passport/);
      await refused("media_add", { name: "both", downloaded: 1, base64: "AAAA" });
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it("waits for new chat-made pictures and never takes one twice", async () => {
    const home = path.join(h.workspaceDir, "home2");
    fs.mkdirSync(path.join(home, "Downloads"), { recursive: true });
    const put = (name: string, minutesAgo = 0) => {
      const to = path.join(home, "Downloads", name);
      fs.copyFileSync(file("media", "pair.png"), to);
      const when = Date.now() / 1000 - minutesAgo * 60;
      fs.utimesSync(to, when, when);
    };
    put("Gemini_Generated_Image_before.png", 30);
    put("passport.png");
    const saved = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
    Object.assign(process.env, { USERPROFILE: home, HOME: home });
    try {
      setTimeout(() => put("Gemini_Generated_Image_1.png"), 500);
      setTimeout(() => put("Gemini_Generated_Image_2.png"), 1_200);
      const done = await call("media_watch_downloads", { count: 2, names: ["hero", "clash"] });
      assert.equal(done.status, "done");
      assert.deepEqual(
        done.files.map((f: Json) => [f.src, f.size]),
        [
          ["media/hero.png", "400x100"],
          ["media/clash.png", "400x100"],
        ],
      );
      const again = await call("media_watch_downloads", { count: 1, timeout_ms: 1_000 });
      assert.deepEqual([again.status, again.found], ["waiting", 0]);
      await refused("media_watch_downloads", { count: 2, names: ["one"] });
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it("takes a new short clip whatever its name, and leaves long and old videos alone", async () => {
    const home = path.join(h.workspaceDir, "home3");
    const downloads = path.join(home, "Downloads");
    fs.mkdirSync(downloads, { recursive: true });
    const make = (name: string, seconds: number, minutesAgo = 0) => {
      const to = path.join(downloads, name);
      const source = ["-f", "lavfi", "-i", `color=red:s=64x36:r=5:d=${seconds}`];
      ff(...source, "-pix_fmt", "yuv420p", to);
      const when = Date.now() / 1000 - minutesAgo * 60;
      fs.utimesSync(to, when, when);
    };
    make("old clip.mp4", 2, 30);
    make("holiday.mp4", 25);
    make("A baker opens the oven.mp4", 8, 5);
    fs.writeFileSync(path.join(downloads, "broken.mp4"), "still being written");
    const saved = { USERPROFILE: process.env.USERPROFILE, HOME: process.env.HOME };
    Object.assign(process.env, { USERPROFILE: home, HOME: home });
    try {
      const ask = { kind: "video", count: 1, names: ["oven"], timeout_ms: 5_000 };
      const { files } = await call("media_watch_downloads", ask);
      assert.deepEqual(
        files.map((f: Json) => [f.src, f.seconds, f.downloaded_as]),
        [["media/oven.mp4", 8, "A baker opens the oven.mp4"]],
      );
      const again = await call("media_watch_downloads", { ...ask, timeout_ms: 1_500 });
      assert.deepEqual([again.status, again.found], ["waiting", 0]);
      // Pictures still need a chat app's name
      const none = await call("media_watch_downloads", { count: 1, timeout_ms: 1_000 });
      assert.equal(none.found, 0);
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
    const guide = await h.callTool("use_skill", { name: "video-studio", file: "ai-clips.md" });
    assert.match(text(guide), /media_watch_downloads/);
  });

  it("waits its turn for a free picture, stores PNG and never accepts a paid answer", async () => {
    ff("-i", file("media", "pair.png"), file("media", "answer.jpg"));
    const asked: string[] = [];
    const answers: Array<[number, Record<string, string>, string | Buffer]> = [];
    const server = http.createServer((req, res) => {
      asked.push(req.url ?? "");
      const [status, headers, body] = answers.shift()!;
      res.writeHead(status, headers).end(body);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const output = file("media", "made.png");
    const make = () =>
      generateImage(
        { ffmpeg: tools!.ffmpeg, prompt: "a hero? 50%/x", aspectRatio: "9:16", seed: 7, output },
        `http://127.0.0.1:${(server.address() as AddressInfo).port}/prompt/`,
      );
    const limit = JSON.stringify({ error: { code: "FREE_LIMIT", message: "wait" } });
    const pay = JSON.stringify({ error: { code: "PAYMENT", message: "please pay" } });
    try {
      answers.push([402, { "Retry-After": "1" }, limit]);
      answers.push([503, { "Retry-After": "1" }, "at its limit"]);
      answers.push([200, {}, fs.readFileSync(file("media", "answer.jpg"))]);
      await make();
      assert.equal(fs.readFileSync(output).toString("latin1", 1, 4), "PNG");
      const url = "/prompt/a%20hero%3F%2050%25%2Fx?width=576&height=1024&seed=7";
      assert.deepEqual(asked, [url, url, url]);
      answers.push([402, { "Retry-After": "1" }, pay]);
      await assert.rejects(make(), /402: please pay/);
      answers.push([200, {}, "<html>down</html>"]);
      await assert.rejects(make());
    } finally {
      server.close();
    }
  });

  it("splits a side-by-side picture and fills an exact size", async () => {
    const { files } = await call("media_transform", {
      ...{ src: "media/pair.png", split: 2, width: 90, height: 160 },
    });
    assert.equal(files.length, 2);
    const [left, right] = files.map((f: Json) => colour(f.src, 0));
    assert.ok(left[0] > 200 && left[2] < 50 && right[0] < 50 && right[2] > 200);
    const before = fs.readdirSync(file("media"));
    await refused("media_transform", {
      ...{ src: "media/pair.png", crop: { x: 390, y: 0, w: 50, h: 50 } },
    });
    assert.deepEqual(fs.readdirSync(file("media")), before);
  });

  it("gives the schema, and names the allowed keys next to a wrong one", async () => {
    const { schema, project } = await call("video_open", {});
    const track = /tracks\?: Array<\{([^}]*)\}/.exec(schema)![1];
    assert.deepEqual(track.match(/\w+(?=\??: )/g), ["src", "in", "at", "for", "db"]);
    assert.ok(project);
    fs.writeFileSync(
      file("project.video.json"),
      JSON.stringify({
        version: 1,
        clips: [{ background: "#000000", duration: 1, speed: "fast" }],
        audio: { tracks: [{ src: "media/a.mp3", at: 0, volume: 1, captions: true }] },
        text: "hi",
      }),
    );
    const message = await refused("video_validate", {});
    assert.match(message, /audio\.tracks\.0: .*volume.*Allowed keys: src, in, at, for, db/);
    assert.match(message, /top level\): .*Allowed keys: version, canvas, sources, clips/);
    assert.match(message, /clips\.0\.speed: .*number.* or /);
    fs.rmSync(file("project.video.json"));
  });

  it("applies effects, speed ramps and green screen, and validates first", async () => {
    ff(
      ...[
        "-f",
        "lavfi",
        "-i",
        "color=0x00ff00:s=320x180:d=4,drawbox=x=120:y=50:w=80:h=80:color=red:t=fill",
      ],
      ...["-f", "lavfi", "-i", "sine=440:d=4", "-pix_fmt", "yuv420p", file("media", "green.mp4")],
    );
    const save = (edit: Json) =>
      fs.writeFileSync(file("project.video.json"), JSON.stringify({ version: 1, ...edit }));
    save({ clips: [{ src: "media/none.mp4" }] });
    assert.match(await refused("video_validate", {}), /none\.mp4/);
    save({
      canvas: { w: 320, h: 180 },
      clips: [
        { background: "#0000ff", duration: 1 },
        {
          ...{ src: "media/green.mp4", speed: [0.5, 2], grade: "cinematic" },
          fx: ["shake", "glitch", "flash", "vignette"],
        },
        { src: "media/green.mp4", out: 0.5, fx: ["grain", "glow"], grade: "vintage" },
      ],
      overlays: [{ src: "media/green.mp4", at: 0, for: 1, width: 1, anim: "none", key: {} }],
      audio: { tracks: [{ src: "media/green.mp4", in: 1, for: 0.5, at: 0.2 }] },
    });
    const { seconds } = await call("video_validate", {});
    assert.ok(Math.abs(seconds - (1 + 3.7 + 0.5)) < 0.05, String(seconds));
    const out = await call("video_render", { mode: "draft" });
    assert.equal(out.status, "done", JSON.stringify(out));
    const shown = out.file.replace("clip/", "");
    const [corner, middle] = [
      colour(shown, 0.5, "crop=40:40:10:10"),
      colour(shown, 0.5, "crop=40:40:140:70"),
    ];
    assert.ok(corner[2] > 180 && corner[1] < 60, `green removed: ${corner}`);
    assert.ok(middle[0] > 180 && middle[2] < 80, `subject kept: ${middle}`);
  });

  it(
    "records an HTML page frame by frame, transparent and offline",
    { skip: findBrowser() ? false : "no browser" },
    async () => {
      fs.writeFileSync(file("lib.js"), "window.lib = 1;");
      fs.writeFileSync(
        file("title.html"),
        `<body style="margin:0"><script src="lib.js"></script><script src="https://example.com/x.js"></script>
        <style>@keyframes go { to { transform: translateX(200px) } }
        div { position:absolute; width:100px; height:100px }
        #css { background:#f00; animation: go 1s linear forwards }
        #raf { background:#0f0; top:100px }</style><div id="css"></div><div id="raf"></div>
        <script>const t0 = performance.now();
        (function f() { raf.style.left = (performance.now() - t0) / 5 + "px"; requestAnimationFrame(f); })();
        setTimeout(() => { if (lib) raf.style.background = "#00f"; }, 500);</script>`,
      );
      const made = await call("motion_render", {
        ...{ html: "title.html", name: "title", seconds: 1.2, width: 300, height: 200 },
        ...{ fps: 10, transparent: true },
      });
      const [{ src, seconds }] = made.files;
      assert.equal(src, "media/title.mov");
      assert.ok(Math.abs(seconds - 1.2) < 0.01, String(seconds));
      assert.match(JSON.stringify(made.problems), /example\.com/);
      const at = (t: number, x: number, y: number) => colour(src, t, `crop=20:20:${x}:${y}`);
      assert.ok(at(0, 40, 40)[0] > 200 && at(0, 40, 140)[1] > 200, "starts at the left");
      assert.equal(at(0, 240, 40)[3], 0, "empty parts are transparent");
      assert.ok(at(1.05, 240, 40)[0] > 200, "CSS moved");
      assert.ok(at(1.05, 240, 140)[2] > 200, "script moved, and the timer changed its colour");
    },
  );

  it("gives a page only web files from its own folder", async () => {
    fs.writeFileSync(path.join(h.workspaceDir, "outside.js"), "1");
    fs.writeFileSync(file("credentials.json"), "{}");
    fs.mkdirSync(file(".secret"));
    fs.writeFileSync(file(".secret", "a.js"), "1");
    fs.writeFileSync(file("ok.js"), "1");
    const get = (p: string) => readPageFile(file(), `https://project.local/${p}`);
    assert.equal((await get("ok.js?v=2"))?.body.toString(), "1");
    for (const p of [
      "..%2foutside.js",
      "..%5coutside.js",
      "credentials.json",
      ".secret/a.js",
      "project.video",
    ]) {
      assert.equal(await get(p), undefined, p);
    }
    assert.equal(await readPageFile(file(), "file:///ok.js"), undefined);
  });
});
