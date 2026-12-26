import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSubtitles,
  buildTimeline,
  compileRender,
  mapWords,
  parseProject,
  placeOverlays,
  type MediaInfo,
} from "./project.js";
import { STARTER_PROJECT } from "./guide.js";

const media = new Map<string, MediaInfo>([
  ["a.mp4", { duration: 20, width: 1920, height: 1080, hasVideo: true, hasAudio: true }],
]);
const project = (over: Record<string, unknown>) =>
  parseProject(JSON.stringify({ version: 1, sources: { a: "a.mp4" }, ...over }));

describe("video project", () => {
  it("places clips with speed and overlapping transitions, and moves words along", () => {
    const p = project({
      clips: [
        { src: "a", in: 2, out: 6 },
        { src: "a", in: 10, out: 14, speed: 2, transition: { d: 0.5 } },
      ],
    });
    const { clips, duration } = buildTimeline(p, media);
    assert.deepEqual(
      clips.map((c) => [c.start, c.duration]),
      [
        [0, 4],
        [3.5, 2],
      ],
    );
    assert.equal(duration, 5.5);
    const words = mapWords(
      clips,
      p,
      new Map([
        [
          "a.mp4",
          [
            { w: "cut", s: 7, e: 8 },
            { w: "two", s: 11, e: 12 },
            { w: "one", s: 3, e: 3.5 },
          ],
        ],
      ]),
    );
    assert.deepEqual(words, [
      { w: "one", s: 1, e: 1.5 },
      { w: "two", s: 4, e: 4.5 },
    ]);
  });

  it("keeps words in step with a speed ramp and with voice-over tracks", () => {
    const p = project({
      clips: [{ src: "a", in: 0, out: 8, speed: [1, 3] }],
      audio: { tracks: [{ src: "voice.mp3", in: 1, at: 2 }] },
    });
    const { clips, duration } = buildTimeline(p, media);
    // 8 source seconds, speeding up evenly from 1x to 3x: 4 ln 3
    assert.ok(Math.abs(duration - 4 * Math.log(3)) < 0.04);
    const words = mapWords(
      clips,
      p,
      new Map([
        ["a.mp4", [{ w: "half", s: 4, e: 4 }]],
        [
          "voice.mp3",
          [
            { w: "cut", s: 0.2, e: 0.5 },
            { w: "said", s: 1.5, e: 2 },
          ],
        ],
      ]),
    );
    assert.deepEqual(
      words.map((w) => [w.w, Number(w.s.toFixed(2))]),
      [
        ["said", 2.5],
        ["half", 2.77],
      ],
    );
  });

  it("explains what is wrong, naming the clip", () => {
    const fails = (over: Record<string, unknown>, message: RegExp) =>
      assert.throws(() => buildTimeline(project(over), media), message);
    fails({ clips: [{ id: "x", src: "a", in: 1, out: 25 }] }, /clips\[0\] "x".*past the end/);
    fails({ clips: [{ src: "a", in: 5, out: 4 }] }, /"out" must be later/);
    fails({ clips: [{ src: "p.png" }] }, /need "duration"/);
    fails({ clips: [{ src: "a", background: "#000000", duration: 1 }] }, /either "src" or/);
    fails(
      {
        clips: [
          { src: "a", out: 1 },
          { src: "a", out: 1, transition: { d: 1 } },
        ],
      },
      /longer than one of its two clips/,
    );
    assert.throws(() => parseProject("{"), /not valid JSON/);
    assert.throws(() => project({ clips: [{ src: "a", filter: "movie=x" }] }), /filter/);
  });

  it("puts graphics on spoken words, also after a new cut, and on the end card", () => {
    const p = project({
      clips: [{ src: "a", in: 4, out: 8, hold: { d: 2 } }],
      overlays: [
        { text: "APPS", pill: true, icon: "\u2713", on: "apps", for: 2, pos: "top" },
        { text: "AI", pill: true, on: "AI", for: 2, pos: "top" },
        { text: "Bye", on: "@end", for: 2 },
      ],
      captions: { keywords: ["ai"], dim: true },
    });
    const { clips, duration } = buildTimeline(p, media);
    assert.equal(duration, 6);
    const source = new Map([
      [
        "a.mp4",
        [
          { w: "Apps,", s: 5, e: 5.4 },
          { w: "AI.", s: 6, e: 6.4 },
        ],
      ],
    ]);
    const words = mapWords(clips, p, source);
    const placed = placeOverlays(p, clips, words);
    assert.deepEqual(
      placed.overlays.map((o) => Number(o.at.toFixed(2))),
      [0.93, 1.93, 4],
    );
    const ass = buildSubtitles(placed, words)!;
    const at = [...ass.matchAll(/Dialogue: 2.*?pos\((\d+),(\d+)\)/g)].map((m) =>
      m.slice(1).map(Number),
    );
    assert.equal(at[0][1], at[1][1], "two short pills share a row");
    assert.ok(at[1][0] - at[0][0] > 100);
    assert.match(ass, /alpha&H73&/);
    const lost = project({
      clips: [{ src: "a", out: 1 }],
      overlays: [{ text: "x", on: "no", for: 1 }],
    });
    assert.throws(() => placeOverlays(lost, clips, words), /"no" is not spoken.*Apps, AI/);
  });

  it("keeps chat text out of the filter graph and unable to add subtitle codes", () => {
    const evil = "a{\\pos(0,0)}'];movie=C:/x\nb";
    const p = project({
      clips: [{ src: "a", out: 3 }],
      overlays: [{ text: evil, at: 0, for: 1 }],
    });
    const ass = buildSubtitles(p, [])!;
    const line = ass.split("\n").filter((l) => l.startsWith("Dialogue"));
    assert.equal(line.length, 1);
    assert.match(line[0], /a\\\{\\\u2060pos\(0,0\)\\\}/);
    const plan = compileRender(p, media, {
      mode: "final",
      absolute: (s) => `C:/v/${s}`,
      subtitles: "f.ass",
    });
    assert.doesNotMatch(plan.filter, /movie|C:/);
    assert.throws(() => project({ clips: [{ background: "red;movie=x", duration: 1 }] }));
  });

  it("the example shown to chats is a valid project", () => {
    assert.equal(parseProject(JSON.stringify(STARTER_PROJECT)).clips.length, 4);
  });
});
