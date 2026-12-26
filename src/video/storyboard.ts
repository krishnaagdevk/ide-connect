// Storyboard maths: spoken scenes in, exact scene times out.
import type { Word } from "./project.js";

export interface BoardScene {
  id: string;
  /** What the viewer sees. */
  show: string;
  say?: string;
  /** Shortest length, in seconds. */
  seconds?: number;
  /** For the page that draws it. */
  look?: object;
}

export interface Voice {
  src: string;
  words: Word[];
}

export interface PlacedScene {
  id: string;
  show: string;
  say?: string;
  look?: object;
  start: number;
  end: number;
  /** Seconds in the finished video. */
  words: Word[];
  track?: { src: string; in: number; at: number; for: number };
}

const LEAD = 0.12; // the picture changes just before the voice
const TAIL = 0.28;

/** Each scene lasts as long as its line. With a tempo, every scene starts on a beat of the music. */
export function placeScenes(
  scenes: readonly BoardScene[],
  voices: ReadonlyMap<string, Voice>,
  fps: number,
  bpm?: number,
): PlacedScene[] {
  const beat = bpm ? 60 / bpm : 0;
  let at = 0;
  return scenes.map((scene) => {
    const voice = voices.get(scene.id);
    const first = voice?.words[0];
    const last = voice?.words.at(-1);
    // The voice engine adds silence before and after the line
    const from = Math.max(0, (first?.s ?? 0) - 0.03);
    const spoken = first && last ? last.e + 0.12 - from : 0;
    let length = Math.max(
      scene.seconds ?? (spoken ? 0 : 2),
      spoken ? LEAD + spoken + TAIL - 0.12 : 0,
    );
    const start = at;
    if (beat) {
      length = Math.ceil((start + length) / beat - 0.05) * beat - start;
    }
    const end = Math.round((start + length) * fps) / fps;
    at = beat ? start + length : end;
    const shown = Math.round(start * fps) / fps;
    const shift = shown + LEAD - from;
    return {
      id: scene.id,
      show: scene.show,
      ...(scene.say && { say: scene.say }),
      ...(scene.look && { look: scene.look }),
      start: round(shown),
      end: round(end),
      words: (voice?.words ?? []).map((w) => ({
        w: w.w,
        s: round(w.s + shift),
        e: round(w.e + shift),
      })),
      ...(voice &&
        spoken && {
          track: { src: voice.src, in: round(from), at: round(shown + LEAD), for: round(spoken) },
        }),
    };
  });
}

const round = (t: number) => Math.round(t * 1000) / 1000;

export interface BoardStyle {
  w: number;
  h: number;
  fps: number;
  accent: string;
  font: string;
}

/** An animatic: the real voice, captions and timing over plain cards that say what will be shown. */
export function animatic(placed: readonly PlacedScene[], style: BoardStyle) {
  const portrait = style.h > style.w;
  const lines = (text: string) => {
    const width = portrait ? 24 : 46;
    const out = [""];
    for (const word of text.split(/\s+/)) {
      if (out.at(-1) && `${out.at(-1)} ${word}`.length > width) {
        out.push("");
      }
      out[out.length - 1] = `${out.at(-1)} ${word}`.trim();
    }
    return out.slice(0, 7).join("\n");
  };
  return {
    version: 1,
    canvas: { w: style.w, h: style.h, fps: style.fps, fit: "cover" },
    clips: placed.map((s, i) => ({
      id: s.id,
      background: i % 2 ? "#1b2430" : "#101820",
      duration: round(s.end - s.start),
    })),
    overlays: placed.map((s) => ({
      id: `note-${s.id}`,
      text: `${s.id}\n${lines(s.show)}`,
      at: s.start,
      for: round(s.end - s.start),
      pos: "center",
      size: Math.round(Math.min(style.w, style.h) * 0.05),
      anim: "none",
    })),
    captions: {
      maxWords: 3,
      y: portrait ? 70 : 86,
      size: 100,
      font: style.font,
      style: "box",
      highlight: style.accent,
    },
    audio: { tracks: placed.flatMap((s) => (s.track ? [s.track] : [])), lufs: -14 },
  };
}
