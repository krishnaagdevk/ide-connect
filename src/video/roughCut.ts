// The first cut of someone talking: removes pauses, fillers and false starts, and reframes on cuts.
import type { Range } from "./ffmpeg.js";
import type { Word } from "./project.js";

export interface CutOptions {
  fps: number;
  /** Pauses this long or longer are removed. */
  maxPause: number;
  /** Extra words or phrases to remove, lower case. */
  remove?: readonly string[];
  zoom: boolean;
}

export interface RoughClip {
  in: number;
  out: number;
  text: string;
  zoom?: [number, number];
}

const FILLER = /^(u+m+|u+h+|e+r+m*|h+m+|m+m+|a+h+|uh-?huh)$/;
const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'-]/gu, "");
/** Wide, tight, wide: a new framing hides the jump of a cut. */
const FRAMING = [1, 1.12, 1.03, 1.15];
const SHORTEST_FRAMING = 1;
const PAD_BEFORE = 0.07;
const PAD_AFTER = 0.1;
/** A long take is reframed at a sentence end after this many seconds. */
const LONG_TAKE = 2.6;

/** Marks words to leave out. The later of two takes is usually the good one. */
export function unwanted(words: readonly Word[], remove: readonly string[] = []): boolean[] {
  const text = words.map((w) => plain(w.w));
  const drop = text.map((w) => w === "" || FILLER.test(w));
  for (const phrase of remove) {
    const parts = phrase.split(/\s+/).map(plain).filter(Boolean);
    for (let i = 0; parts.length > 0 && i + parts.length <= text.length; i++) {
      if (parts.every((p, k) => text[i + k] === p)) {
        drop.fill(true, i, i + parts.length);
      }
    }
  }
  const kept = text.flatMap((_, i) => (drop[i] ? [] : [i]));
  for (let size = 5; size >= 1; size--) {
    for (let k = 0; k + size * 2 <= kept.length; k++) {
      const first = kept.slice(k, k + size);
      const second = kept.slice(k + size, k + size * 2);
      const same = first.every((at, n) => text[at] === text[second[n]]);
      // "very very" is emphasis; "we we" with a gap is a restart
      const restart = size > 1 || words[second[0]].s - words[first[0]].e > 0.25;
      if (same && restart) {
        first.forEach((at) => (drop[at] = true));
        kept.splice(k, size);
        k--;
      }
    }
  }
  return drop;
}

/** Speech recognition stretches words over pauses; the measured silence is right. */
function tighten(word: Word, silences: readonly Range[]): Word {
  let { s, e } = word;
  for (const quiet of silences) {
    if (quiet.from <= s && quiet.to >= e) {
      return { ...word, s, e }; // spoken too softly to measure
    }
    if (quiet.from <= s && quiet.to > s) {
      s = quiet.to;
    } else if (quiet.to >= e && quiet.from < e) {
      e = quiet.from;
    } else if (quiet.from > s && quiet.to < e) {
      if (e - quiet.to >= 0.12) {
        s = quiet.to;
      } else {
        e = quiet.from;
      }
    }
  }
  return { ...word, s, e };
}

/**
 * Speech recognition is often off by a quarter of a second, so cuts go into the longest quiet moment
 * near the edge of a word. `step` is 1 for the end of a word and -1 for its start.
 */
function edge(at: number, neighbour: number, quiet: readonly Range[], step: 1 | -1): number {
  const reach = Math.abs(neighbour - at) < 0.15 ? 0.15 : Math.min(0.7, Math.abs(neighbour - at));
  let best: Range | undefined;
  for (const q of quiet) {
    const beyond = ((step === 1 ? q.from : q.to) - at) * step;
    if (beyond >= -0.15 && beyond <= reach && (!best || q.to - q.from > best.to - best.from)) {
      best = q;
    }
  }
  if (!best) {
    return at + step * Math.min(step === 1 ? PAD_AFTER : PAD_BEFORE, Math.abs(neighbour - at));
  }
  const middle = (best.from + best.to) / 2;
  return step === 1
    ? Math.min(best.from + PAD_AFTER, middle)
    : Math.max(best.to - PAD_BEFORE, middle);
}

/** `quiet` holds every quiet moment, down to a few hundredths of a second. */
export function roughCut(
  spoken: readonly Word[],
  quiet: readonly Range[],
  duration: number,
  options: CutOptions,
): RoughClip[] {
  const pauses = quiet.filter((q) => q.to - q.from >= Math.min(0.3, options.maxPause));
  const words = spoken.map((w) => tighten(w, pauses));
  const drop = unwanted(words, options.remove);
  const frame = (t: number) => Math.round(t * options.fps) / options.fps;
  const groups: Array<{ first: number; last: number; joined: boolean }> = [];
  words.forEach((word, i) => {
    if (drop[i]) {
      return;
    }
    const group = groups.at(-1);
    if (!group || group.last !== i - 1 || word.s - words[i - 1].e >= options.maxPause) {
      groups.push({ first: i, last: i, joined: false });
    } else if (
      options.zoom &&
      /[.!?…।]["')\]]?$/.test(words[i - 1].w) &&
      words[i - 1].e - words[group.first].s >= LONG_TAKE
    ) {
      groups.push({ first: i, last: i, joined: true });
    } else {
      group.last = i;
    }
  });
  const clips: RoughClip[] = [];
  let framing = 0;
  let held = 0;
  groups.forEach((group, g) => {
    const start = words[group.first].s;
    const end = words[group.last].e;
    const from = group.joined
      ? clips.at(-1)!.out // the same take goes on, so no sound may be lost
      : frame(Math.max(0, edge(start, words[group.first - 1]?.e ?? 0, quiet, -1)));
    const to = groups[g + 1]?.joined
      ? frame((end + words[groups[g + 1].first].s) / 2)
      : frame(Math.min(duration, edge(end, words[group.last + 1]?.s ?? duration, quiet, 1)));
    if (to - from < 2 / options.fps) {
      return;
    }
    // A framing that changes with every short word is restless
    if (held >= SHORTEST_FRAMING || group.joined) {
      framing++;
      held = 0;
    }
    held += to - from;
    const wide = FRAMING[framing % FRAMING.length];
    clips.push({
      in: round(from),
      out: round(to),
      text: words
        .slice(group.first, group.last + 1)
        .map((w) => w.w)
        .join(" "),
      ...(options.zoom && { zoom: [wide, round(wide + 0.03)] as [number, number] }),
    });
  });
  return clips;
}

const round = (t: number) => Math.round(t * 1000) / 1000;
