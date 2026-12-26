import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { describe, it } from "node:test";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { findBrowser, findFfmpeg, run } from "../video/ffmpeg.js";
import { buildSubtitles, compileRender, parseProject, type Word } from "../video/project.js";
import { roughCut, unwanted } from "../video/roughCut.js";
import { makeEffect, makeMusic, parseTune, SAMPLE_RATE, SFX, wav } from "../video/sound.js";
import { animatic, placeScenes } from "../video/storyboard.js";

/** "a b | c" with 0.3 s per word and a pause of 0.8 s at each bar. */
function say(text: string): Word[] {
  let t = 1;
  return text.split(" ").flatMap((w) => {
    if (w === "|") {
      t += 0.8;
      return [];
    }
    t += 0.3;
    return [{ w, s: t - 0.3, e: t }];
  });
}
const kept = (text: string, remove?: string[]) => {
  const words = say(text);
  const drop = unwanted(words, remove);
  return words
    .filter((_, i) => !drop[i])
    .map((w) => w.w)
    .join(" ");
};
const texts = (r: McpToolCallResult) => r.content!.map((c) => c.text ?? "");
const body = (r: McpToolCallResult) => JSON.parse(texts(r).find((t) => t.startsWith("{"))!);

describe("rough cut", () => {
  it("drops fillers, restarts and chosen phrases, and keeps emphasis", () => {
    assert.equal(kept("Um, we build uh websites."), "we build websites.");
    assert.equal(kept("We build | we build websites."), "we build websites.");
    assert.equal(kept("very very good"), "very very good");
    assert.equal(kept("we | we go"), "we go");
    assert.equal(kept("But wait, it is good", ["but wait"]), "it is good");
    assert.equal(kept("हम हम्म वेबसाइट"), "हम हम्म वेबसाइट");
  });

  it("cuts pauses, trusts measured silence, and loses no sound inside one take", () => {
    const words = [
      { w: "One", s: 0.5, e: 1 },
      { w: "two.", s: 1, e: 2.6 }, // stretched over the pause that follows
      { w: "Three", s: 2.6, e: 3 },
    ];
    const cut = roughCut(words, [{ from: 1.4, to: 2.55 }], 4, {
      fps: 30,
      maxPause: 0.3,
      zoom: true,
    });
    assert.deepEqual(
      cut.map((c) => c.text),
      ["One two.", "Three"],
    );
    assert.ok(cut[0].out >= 1.4 && cut[0].out <= 1.55);
    assert.ok(cut[1].in >= 2.45 && cut[1].in <= 2.6);

    // The voice goes on after the word is said to end, and "but" is removed right after "so"
    const late = roughCut(
      [
        { w: "so", s: 0.5, e: 1 },
        { w: "but", s: 1, e: 1.3 },
        { w: "go", s: 2, e: 2.3 },
      ],
      [
        { from: 0.9, to: 0.96 },
        { from: 1.3, to: 1.9 },
        { from: 2.55, to: 4 },
      ],
      4,
      { fps: 30, maxPause: 0.3, zoom: false, remove: ["but"] },
    );
    assert.ok(late[0].out <= 0.96, "nothing of the removed word is heard");
    assert.ok(late[1].out >= 2.6, "the last word is heard to its end");

    const long = "a b c d e f g h i j. k l m n".split(" ").map((w, i) => ({
      w,
      s: i * 0.3,
      e: i * 0.3 + 0.3,
    }));
    const split = roughCut(long, [], 5, { fps: 30, maxPause: 0.3, zoom: true });
    assert.equal(split.length, 2);
    assert.equal(split[0].out, split[1].in);
    assert.notDeepEqual(split[0].zoom, split[1].zoom);
  });
});

describe("storyboard", () => {
  it("times scenes to the voice and the beat", () => {
    const words = [
      { w: "Hi", s: 0.2, e: 0.5 },
      { w: "there", s: 0.5, e: 1.1 },
    ];
    const placed = placeScenes(
      [
        { id: "a", show: "x", say: "Hi there" },
        { id: "b", show: "y", seconds: 1 },
      ],
      new Map([["a", { src: "media/a.mp3", words }]]),
      30,
      120,
    );
    assert.equal(placed[0].end, 1.5);
    assert.equal(placed[1].start, 1.5);
    assert.equal(placed[1].end, 2.5);
    const { track } = placed[0];
    assert.ok(track);
    // The captions on the page must match the sound in the edit
    assert.ok(Math.abs(placed[0].words[0].s - (track.at + words[0].s - track.in)) < 0.002);
    assert.ok(track.at + track.for <= placed[0].end);
    const project = parseProject(
      JSON.stringify(
        animatic(placed, { w: 1080, h: 1920, fps: 30, accent: "#12965A", font: "Arial" }),
      ),
    );
    assert.equal(project.clips.length, 2);
  });
});

describe("sound", () => {
  it("makes music of the asked length that is the same every time", () => {
    const make = () => makeMusic({ style: "indian", seconds: 4, drop: 1.5, ending: 3 });
    const { sound } = make();
    assert.equal(sound.length, 4 * SAMPLE_RATE);
    assert.ok(sound.every(Number.isFinite));
    assert.deepEqual(wav(sound), wav(make().sound));
    const loud = (from: number, to: number) =>
      Math.hypot(
        ...sound.slice(from * SAMPLE_RATE, to * SAMPLE_RATE).filter((_, i) => i % 9 === 0),
      );
    assert.ok(loud(1.6, 2.6) > loud(0.2, 1.2) * 1.2, "the drop is louder");
    for (const name of SFX) {
      assert.ok(
        makeEffect(name).some((v) => Math.abs(v) > 0.05),
        name,
      );
    }
  });

  it("reads notes", () => {
    assert.deepEqual(parseTune("A4:1 F#5:.5 Bb3:2 -:1"), [
      { beats: 1, midi: 69 },
      { beats: 0.5, midi: 78 },
      { beats: 2, midi: 58 },
      { beats: 1 },
    ]);
    assert.throws(() => parseTune("H4:1"), /Cannot read note/);
  });
});

describe("renderer additions", () => {
  it("converts HDR, holds the focus point and boxes the spoken word", () => {
    const project = parseProject(
      JSON.stringify({
        version: 1,
        clips: [{ src: "a.mp4", in: 0, out: 2, zoom: 1.2, focus: [0.5, 0.27] }],
        captions: { style: "box", highlight: "#12965A" },
      }),
    );
    const compiled = JSON.stringify(
      compileRender(
        project,
        new Map([
          [
            "a.mp4",
            { duration: 5, width: 1080, height: 1920, hasVideo: true, hasAudio: true, hdr: true },
          ],
        ]),
        { mode: "draft", absolute: (s: string) => s, subtitles: "s.ass" },
      ),
    );
    assert.match(compiled, /tonemap=hable/);
    assert.match(compiled, /\*0\.27/);
    const captions = buildSubtitles(project, [{ w: "Hello", s: 0.5, e: 1 }]);
    assert.match(captions!, /\\3c&H5A9612&\\bord\d+\}Hello/);
  });
});

describe("studio tools", () => {
  const ready = findFfmpeg() && findBrowser();

  it("makes a silent storyboard, a still, and a passing check", { skip: !ready }, async () => {
    const h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    try {
      const scenes = [
        { id: "one", show: "A shop at night", seconds: 1 },
        { id: "two", show: "The end", seconds: 1 },
        {
          ...{ id: "three", show: "Draws itself", seconds: 1 },
          look: { place: "village", who: ["sam", "meera"], title: "Hello", emoji: "\u{1F34E}" },
        },
        { id: "four", show: "End card", seconds: 1, look: { title: "Shop", pill: "Visit us" } },
      ];
      const lost = await h.callTool("video_storyboard", { dir: ".", scenes });
      assert.match(texts(lost).join(), /Not in cast: sam, meera/);
      const cast = { sam: { skin: 5, outfit: "kurta" }, meera: { who: "meera" } };
      const board = await h.callTool("video_storyboard", { dir: ".", scenes, cast });
      assert.equal(body(board).seconds, 4);
      assert.deepEqual(body(board).calls[0].args.times, [0.5, 1.5, 2.5, 3.5]);
      assert.match(
        await fs.readFile(path.join(h.workspaceDir, "index.html"), "utf8"),
        /studio\/index\.js/,
      );
      const skill = body(await h.callTool("use_skill", { name: "video-studio" }));
      const first = JSON.parse(skill.start_with.create.args.args);
      assert.deepEqual(first.scenes[0].look.who, Object.keys(first.cast));
      const example = await h.callTool("use_skill", { name: "video-studio", file: "example.html" });
      assert.match(body(example).text, /play\(board/);
      const text = body(await h.callTool("video_open", {})).tools.video_storyboard;
      assert.equal(text.split("en-US-AndrewNeural").length, 2, "scenes have no voice of their own");
      const again = await h.callTool("video_storyboard", { dir: ".", scenes, cast });
      assert.equal(again.isError, true);
      assert.match(texts(again).join(), /already exists/);

      await fs.writeFile(
        path.join(h.workspaceDir, "index.html"),
        `<!doctype html><body><img src="logo.svg" width="50"><script type="module">
         import board from "./storyboard.js";
         import { play, Person, Bot, Backdrop, Code, Counter, List, Line, Words } from "/studio/index.js";
         import * as S from "/studio/index.js";
         const hero = S.Svg("logo.svg");
         const has = (text, part) => { if (!text.includes(part)) reportError(new Error("missing " + part)); return text; };
         play(board, { scenes: {
           one: (t, s) => Person({ who: "meera", x: 540, y: 800, s: 1, t, arms: ["wave"] }) +
             has(hero(540, 400, { w: 300, draw: 0.5, parts: { arm: { rot: 20 } } }), "rotate(20deg)") +
             S.Pill("a") + S.Keys(1, 0, ["Ctrl"]) + S.Panel(t, 500, 400, S.Say(400, 200, "b", { tag: "c" }), { title: "d", status: "e" }) +
             S.Tile(300, 200, "", { name: "f", on: true }) + S.Laptop(500, 300) + S.Stamp(1, "g") + S.Strike(1, 90) + S.Mark() + S.Shield() +
             S.Cloud("h") + S.Arrow(1, 0, 0, 90, 90, { bend: 20 }) + S.Signs(1) + S.Orbit(t, S.Apple()) + S.Globe(t) + S.LeafTree(t, { fruit: "red" }) +
             S.Book(1) + S.Hills([0.5, 0.6], "green") + S.Walker(t, { dress: true, hat: "", hold: S.Apple() }),
           two: (t) => ["room", "office", "city", "nature", "stage", "space", "night", "village", "sea", "desert", "classroom", "gradient", "dots", "grid", "waves", "blobs", "burst"]
               .map((k) => Backdrop(k, { t })).join("") + Bot({ x: 540, y: 800, s: 1, t }) +
             ["tee", "hoodie", "shirt", "suit", "doctor", "apron", "kurta", "coat"].map((outfit, i) =>
               Person({ outfit, skin: (i % 6) + 1, hair: ["long", "bun", "bald"][i % 3], x: i * 180, y: 900, s: 1, t })).join("") +
             Code(t, "let a = 1;") + Counter(t, 0, 9) + List(t, ["a", "b"]) + Line(t, [1, 3, 2]) + Words(t, "any topic") } });</script>`,
      );
      await fs.writeFile(
        path.join(h.workspaceDir, "logo.svg"),
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g"/></defs><path id="arm" fill="url(#g)" d="M0 0H10V10Z"/></svg>',
      );
      const still = await h.callTool("motion_still", {
        dir: ".",
        html: "index.html",
        times: [0.5, 1.5, 2.5, 3.5],
      });
      assert.equal(still.isError, undefined, texts(still).join());
      assert.equal(body(still).problems, undefined);
      assert.ok(still.content!.some((c) => c.type === "image"));
      const saved = await h.callTool("motion_still", {
        ...{ dir: ".", html: "index.html", times: [0], save: "person" },
      });
      assert.equal(body(saved).saved, "media/person.png");
      assert.ok(existsSync(path.join(h.workspaceDir, "media/person.png")));

      const made = body(await h.callTool("sound_generate", { dir: ".", sfx: ["pop"] }));
      assert.equal(made.sfx.pop, "media/sfx-pop.wav");

      const { ffmpeg } = findFfmpeg()!;
      await run(ffmpeg, [
        ...["-y", "-f", "lavfi", "-i", "color=black:s=320x568:d=3:r=30", "-pix_fmt", "yuv420p"],
        path.join(h.workspaceDir, "black.mp4"),
      ]);
      const qc = body(
        await h.callTool("video_inspect", { dir: ".", path: "black.mp4", what: "qc" }),
      );
      assert.match(qc.problems.join(), /no sound.*black picture/);
    } finally {
      await h.dispose();
    }
  });

  it("asks for a transcript before a rough cut", { skip: !ready }, async () => {
    const h = await McpTestHarness.create({
      toolProfile: "lite",
      config: { autonomy: "unrestricted" },
    });
    try {
      await run(findFfmpeg()!.ffmpeg, [
        ...["-y", "-f", "lavfi", "-i", "testsrc=s=320x568:d=6:r=30", "-f", "lavfi"],
        ...["-i", "sine=d=6", "-pix_fmt", "yuv420p", path.join(h.workspaceDir, "a.mp4")],
      ]);
      const early = await h.callTool("video_rough_cut", { dir: ".", sources: ["a.mp4"] });
      assert.match(texts(early).join(), /video_transcribe/);
      await fs.mkdir(path.join(h.workspaceDir, "words"));
      await fs.writeFile(
        path.join(h.workspaceDir, "words/a.json"),
        JSON.stringify(say("Um hello there. | Second line. | Third line.")),
      );
      const cut = body(await h.callTool("video_rough_cut", { dir: ".", sources: ["a.mp4"] }));
      assert.equal(cut.clips.length, 3);
      const call = { dir: ".", sources: ["a.mp4"], use: ["c03", "c01"] };
      assert.equal(body(await h.callTool("video_rough_cut", call)).written, false);
      const next = body(await h.callTool("video_rough_cut", { ...call, replace: true }));
      assert.match(next.clips[0], /^c03 at 0: Third line/);
      assert.equal(next.clips.length, 2);
    } finally {
      await h.dispose();
    }
  });
});
