// Original music and sound effects, calculated here: nothing is downloaded and no licence applies.
// The only borrowed tune is the "Jingle Bells" chorus (J. Pierpont, 1857), which is public domain.

export const SAMPLE_RATE = 48_000;
export const SFX = [
  "whoosh",
  "pop",
  "hit",
  "riser",
  "ding",
  "click",
  "sparkle",
  "drumroll",
] as const;
export type Sfx = (typeof SFX)[number];

type Lead = "pluck" | "bell" | "santoor" | "keys";
interface Style {
  bpm: number;
  /** One chord per bar: bass note, then the chord. MIDI numbers. */
  chords: number[][];
  lead: Lead;
  leadGain: number;
  pad: number;
  /** 16 steps each. x is loud, o is soft. */
  drums: Partial<Record<"kick" | "clap" | "hat" | "tabla" | "dhol" | "bells", string>>;
  tune?: string;
}

const JINGLE =
  "E5:1 E5:1 E5:2 E5:1 E5:1 E5:2 E5:1 G5:1 C5:1.5 D5:.5 E5:4 F5:1 F5:1 F5:1.5 F5:.5 F5:1 E5:1 E5:1 E5:.5 E5:.5 E5:1 D5:1 D5:1 E5:1 D5:2 G5:2";

export const STYLES = {
  upbeat: {
    bpm: 116,
    chords: [
      [36, 60, 64, 67],
      [43, 59, 62, 67],
      [45, 60, 64, 69],
      [41, 60, 65, 69],
    ],
    lead: "pluck",
    leadGain: 0.16,
    pad: 0.2,
    drums: {
      kick: "x...x...x...x...",
      clap: "....x.......x...",
      hat: "..x...x...x...xo",
    },
  },
  corporate: {
    bpm: 104,
    chords: [
      [38, 62, 66, 69],
      [45, 61, 64, 69],
      [47, 62, 66, 71],
      [43, 62, 67, 71],
    ],
    lead: "keys",
    leadGain: 0.17,
    pad: 0.26,
    drums: { kick: "x.......x.x.....", clap: "....o.......o...", hat: "..o...o...o...o." },
  },
  calm: {
    bpm: 80,
    chords: [
      [41, 60, 65, 69],
      [36, 60, 64, 67],
      [38, 62, 65, 69],
      [34, 58, 62, 65],
    ],
    lead: "keys",
    leadGain: 0.16,
    pad: 0.36,
    drums: {},
  },
  cinematic: {
    bpm: 90,
    chords: [
      [33, 57, 60, 64],
      [29, 57, 60, 65],
      [36, 55, 60, 64],
      [31, 55, 59, 62],
    ],
    lead: "pluck",
    leadGain: 0.08,
    pad: 0.44,
    drums: { dhol: "x.....x.x...x...", kick: "x.......x......." },
  },
  lofi: {
    bpm: 78,
    chords: [
      [38, 60, 65, 69],
      [43, 59, 65, 69],
      [36, 59, 64, 67],
      [33, 60, 64, 67],
    ],
    lead: "keys",
    leadGain: 0.18,
    pad: 0.2,
    drums: { kick: "x.....x...x.....", clap: "....o.......o...", hat: "o.o.o.oo..o.o.o." },
  },
  tech: {
    bpm: 122,
    chords: [
      [33, 57, 60, 64],
      [33, 57, 60, 64],
      [29, 57, 60, 65],
      [31, 55, 59, 62],
    ],
    lead: "pluck",
    leadGain: 0.18,
    pad: 0.14,
    drums: { kick: "x...x...x...x...", clap: "....x.......x..o", hat: "o.x.o.x.o.x.o.xo" },
  },
  indian: {
    bpm: 108,
    chords: [
      [38, 62, 66, 69],
      [38, 62, 67, 71],
      [38, 62, 66, 69],
      [45, 61, 64, 69],
    ],
    lead: "santoor",
    leadGain: 0.2,
    pad: 0.18,
    drums: { tabla: "x.xox.o.x.xoxxo.", dhol: "x.....x...x.....", bells: "....o.......o..." },
  },
  christmas: {
    bpm: 122,
    chords: [
      [36, 60, 64, 67],
      [36, 60, 64, 67],
      [36, 60, 64, 67],
      [36, 60, 64, 67],
      [41, 60, 65, 69],
      [36, 60, 64, 67],
      [38, 62, 66, 69],
      [43, 59, 62, 67],
    ],
    lead: "santoor",
    leadGain: 0.09,
    pad: 0.2,
    drums: { kick: "x...x...x...x...", clap: "....o.......o...", bells: "x.o.x.o.x.o.x.o." },
    tune: JINGLE,
  },
} satisfies Record<string, Style>;
export type StyleName = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as [StyleName, ...StyleName[]];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const TAU = 2 * Math.PI;

/** mulberry32: the same seed always gives the same sound. */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function tone(seconds: number, at: (t: number, i: number) => number): Float32Array {
  return Float32Array.from({ length: Math.floor(seconds * SAMPLE_RATE) }, (_, i) =>
    at(i / SAMPLE_RATE, i),
  );
}

/** One-pole filters: enough to shape noise. */
function filtered(x: Float32Array, low: number, high = 0): Float32Array {
  const a = 1 - Math.exp((-TAU * low) / SAMPLE_RATE);
  const b = high ? 1 - Math.exp((-TAU * high) / SAMPLE_RATE) : 0;
  let one = 0;
  let two = 0;
  let base = 0;
  return x.map((v) => {
    one += a * (v - one);
    two += a * (one - two);
    base += b * (two - base);
    return two - base;
  });
}

/** "E5:1 F#5:.5 -:2" as notes with their beats. */
export function parseTune(text: string): Array<{ midi?: number; beats: number }> {
  return text
    .trim()
    .split(/[\s|,]+/)
    .filter(Boolean)
    .map((part) => {
      const m = /^(?:([A-Ga-g])([#b]?)(\d)|-):(\d*\.?\d+)$/.exec(part);
      const beats = Number(m?.[4]);
      if (!m || !(beats >= 0.125 && beats <= 32)) {
        throw new Error(`Cannot read note "${part}". Write notes as E5:1 F#5:.5 and rests as -:1.`);
      }
      const step = m[1] ? "C D EF G A B".indexOf(m[1].toUpperCase()) : 0;
      return {
        beats,
        ...(m[1] && {
          midi: 12 * (Number(m[3]) + 1) + step + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0),
        }),
      };
    });
}

class Kit {
  private readonly made = new Map<string, Float32Array>();
  private readonly random: () => number;
  constructor(seed: number) {
    this.random = createRng(seed);
  }

  private once(key: string, make: () => Float32Array): Float32Array {
    const known = this.made.get(key) ?? make();
    this.made.set(key, known);
    return known;
  }

  noise(seconds: number): Float32Array {
    return tone(seconds, () => this.random() * 2 - 1);
  }

  private burst(seconds: number, low: number, high: number, decay: number): Float32Array {
    return filtered(this.noise(seconds), low, high).map(
      (v, i) => v * Math.exp(-i / SAMPLE_RATE / decay),
    );
  }

  drum(name: string): Float32Array {
    return this.once(name, () => {
      switch (name) {
        case "kick":
          return tone(
            0.32,
            (t) =>
              Math.sin(TAU * (50 * t + 3.2 * (1 - Math.exp(-t / 0.035)))) * Math.exp(-t / 0.11),
          );
        case "clap":
          return this.burst(0.2, 5_000, 900, 0.05).map((v) => v * 1.6);
        case "hat":
          return this.burst(0.08, 16_000, 7_000, 0.018);
        case "dhol": {
          const slap = this.burst(0.4, 900, 60, 0.012);
          return tone(
            0.4,
            (t, i) => Math.sin(TAU * (78 * t + 60 * t * t)) * Math.exp(-t / 0.13) + slap[i],
          );
        }
        case "tabla": {
          const slap = this.burst(0.28, 12_000, 3_000, 0.006);
          return tone(
            0.28,
            (t, i) =>
              0.8 * Math.sin(TAU * 392 * t) * Math.exp(-t / 0.09) +
              0.5 * Math.sin(TAU * 788 * t) * Math.exp(-t / 0.06) +
              0.3 * Math.sin(TAU * 1184 * t) * Math.exp(-t / 0.04) +
              0.3 * slap[i],
          );
        }
        default: {
          const shake = this.burst(0.16, 16_000, 6_500, 0.035);
          return tone(
            0.16,
            (t, i) =>
              shake[i] * 0.6 +
              0.12 *
                (Math.sin(TAU * 5230 * t) + Math.sin(TAU * 6420 * t) + Math.sin(TAU * 7810 * t)) *
                Math.exp(-t / 0.035),
          );
        }
      }
    });
  }

  note(kind: Lead | "bass", midi: number, seconds: number): Float32Array {
    return this.once(`${kind}${midi}/${seconds.toFixed(3)}`, () => {
      const f = hz(midi);
      const partials = (list: Array<[ratio: number, gain: number, decay: number]>) =>
        tone(seconds, (t) => {
          let v = 0;
          for (const [r, g, d] of list) {
            v += g * Math.sin(TAU * f * r * t) * Math.exp(-t / d);
          }
          return v * Math.min(1, t / 0.003) * Math.min(1, (seconds - t) / 0.02);
        });
      switch (kind) {
        case "bell":
          return partials([
            [1, 1, 0.45],
            [2, 0.5, 0.28],
            [3.01, 0.3, 0.16],
            [5.4, 0.2, 0.08],
          ]);
        case "santoor":
          return partials(
            Array.from({ length: 7 }, (_, k) => [
              (k + 1) * (1 + 0.0004 * k * k),
              1 / (k + 1),
              1 / (5 + 3 * k),
            ]),
          );
        case "keys":
          return partials([
            [1, 1, 0.5],
            [2, 0.35, 0.3],
            [4, 0.12, 0.12],
          ]);
        case "pluck":
          return partials(
            Array.from({ length: 6 }, (_, k) => [k + 1, 1 / (k + 1), 0.16 / (1 + 0.5 * k)]),
          );
        case "bass":
          return tone(
            seconds,
            (t) =>
              Math.tanh(1.6 * (Math.sin(TAU * f * t) + 0.3 * Math.sin(2 * TAU * f * t))) *
              Math.min(1, t / 0.008) *
              Math.min(1, (seconds - t) / 0.03),
          );
      }
    });
  }

  pad(notes: readonly number[], seconds: number): Float32Array {
    return this.once(`pad${notes.join()}/${seconds.toFixed(3)}`, () =>
      tone(seconds, (t) => {
        let v = 0;
        notes.forEach((midi, i) => {
          for (const detune of [-0.003, 0, 0.003]) {
            v += Math.sin(TAU * hz(midi) * (1 + detune) * t + i);
          }
        });
        return (v / (3 * notes.length)) * Math.min(1, t / 0.25) * Math.min(1, (seconds - t) / 0.3);
      }),
    );
  }

  effect(name: Sfx): Float32Array {
    switch (name) {
      case "whoosh": {
        const air = filtered(this.noise(0.36), 5_000, 500);
        return air.map((v, i) => v * Math.sin((Math.PI * i) / air.length) ** 2);
      }
      case "pop":
        return tone(0.1, (t) => Math.sin(TAU * (500 * t + 3500 * t * t)) * Math.exp(-t / 0.03));
      case "hit":
        return tone(
          0.6,
          (t) => Math.sin(TAU * (55 * t + 2.5 * (1 - Math.exp(-t / 0.05)))) * Math.exp(-t / 0.18),
        );
      case "riser": {
        const air = filtered(this.noise(1.6), 14_000, 1_800);
        return air.map((v, i) => {
          const u = i / air.length;
          return (
            v * u * u + 0.12 * u * u * Math.sin((TAU * (200 * u + 350 * u * u) * i) / air.length)
          );
        });
      }
      case "ding":
        return this.note("bell", 88, 1.4);
      case "click":
        return this.burst(0.04, 9_000, 1_500, 0.005);
      case "sparkle": {
        const out = new Float32Array(SAMPLE_RATE * 1.4);
        [93, 98, 102, 105, 110].forEach((m, i) => add(out, i * 0.06, this.note("bell", m, 1), 0.5));
        return out;
      }
      case "drumroll": {
        const out = new Float32Array(SAMPLE_RATE * 1.5);
        for (let i = 0; i < 30; i++) {
          add(out, i * 0.045, this.drum("tabla"), 0.2 + (0.6 * i) / 30);
        }
        return out;
      }
    }
  }
}

function add(bus: Float32Array, at: number, sound: Float32Array, gain: number): void {
  const from = Math.round(at * SAMPLE_RATE);
  for (let i = Math.max(0, -from); i < sound.length && from + i < bus.length; i++) {
    bus[from + i] += sound[i] * gain;
  }
}

export interface MusicOptions {
  style: StyleName;
  seconds: number;
  bpm?: number;
  /** The full beat starts here; it is quieter before. */
  drop?: number;
  /** The beat stops here and a last chord rings, for an end card. */
  ending?: number;
  tune?: string;
  seed?: number;
}

export function makeMusic(options: MusicOptions): {
  sound: Float32Array;
  downbeat: number;
  bpm: number;
} {
  const style: Style = STYLES[options.style];
  const bpm = options.bpm ?? style.bpm;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const { seconds, drop = 0 } = options;
  const ending = Math.min(options.ending ?? Math.max(0, seconds - bar / 2), seconds);
  const kit = new Kit(options.seed ?? 7);
  const bus = new Float32Array(Math.ceil(seconds * SAMPLE_RATE));
  const pump = new Float32Array(bus.length).fill(1);
  // The bar lines are laid out so that one falls exactly on the drop
  const firstBar = -Math.ceil(drop / bar - 0.001);

  for (let b = firstBar; drop + b * bar < ending - 0.01; b++) {
    const start = drop + b * bar;
    const [root, ...chord] = style.chords.at(b % style.chords.length)!;
    const full = b >= 0;
    add(bus, start, kit.pad(chord, bar + 0.25), style.pad);
    for (let k = 0; k < 16; k++) {
      const t = start + (k * beat) / 4;
      if (t < -0.001 || t >= ending - 0.01) {
        continue;
      }
      for (const [drum, steps] of Object.entries(style.drums)) {
        const hit = steps[k];
        if (hit === "." || (!full && !["bells", "tabla", "hat"].includes(drum))) {
          continue;
        }
        const loud = { kick: 0.8, dhol: 0.5, tabla: 0.24, clap: 0.35, hat: 0.3, bells: 0.4 }[drum]!;
        add(bus, t, kit.drum(drum), loud * (hit === "o" ? 0.5 : 1) * (full ? 1 : 0.5));
        if (drum === "kick") {
          const from = Math.round(t * SAMPLE_RATE);
          for (let i = 0; i < 0.22 * SAMPLE_RATE && from + i < pump.length; i++) {
            pump[from + i] = 0.6 + (0.4 * i) / (0.22 * SAMPLE_RATE);
          }
        }
      }
      if (k % 2 === 0) {
        const note = chord[[0, 1, 2, 1][(k / 2) % 4]] + 12;
        add(bus, t, kit.note(style.lead, note, 0.6), style.leadGain * (full ? 1 : 0.6));
      }
      if (full && k % 4 === 0) {
        add(bus, t, kit.note("bass", root, beat * 0.9), 0.24);
      }
    }
  }

  const tune = options.tune ?? style.tune;
  if (tune) {
    const notes = parseTune(tune);
    const length = notes.reduce((sum, n) => sum + n.beats, 0) * beat;
    for (let round = drop; round < ending; round += length) {
      let t = round;
      for (const { midi, beats } of notes) {
        if (midi !== undefined && t < ending - 0.05) {
          add(bus, t, kit.note("bell", midi, 1.3), 0.32);
        }
        t += beats * beat;
      }
    }
  }
  if (drop > 1) {
    add(bus, drop - 1.6, kit.effect("riser"), 0.25);
  }
  const [root, ...last] = style.chords[0];
  const ring = Math.max(0.5, seconds - ending);
  [...last, last[0] + 12].forEach((m, i) =>
    add(bus, ending + i * 0.05, kit.note("bell", m + 12, Math.min(2.6, ring)), 0.2),
  );
  add(bus, ending, kit.pad([root + 12, ...last], ring), 0.5);
  add(bus, ending, kit.drum("kick"), 0.7);

  const fade = Math.min(0.8, ring) * SAMPLE_RATE;
  const sound = bus.map(
    (v, i) =>
      v * pump[i] * Math.min(1, i / (0.02 * SAMPLE_RATE)) * Math.min(1, (bus.length - i) / fade),
  );
  return { sound, downbeat: drop % bar, bpm };
}

export function makeEffect(name: Sfx): Float32Array {
  return new Kit(11).effect(name);
}

/** 16-bit mono WAV with its loudest point at -3 dB. */
export function wav(sound: Float32Array): Buffer {
  let peak = 1e-6;
  for (const v of sound) {
    peak = Math.max(peak, Math.abs(v));
  }
  const out = Buffer.alloc(44 + sound.length * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(out.length - 8, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(SAMPLE_RATE, 24);
  out.writeUInt32LE(SAMPLE_RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => out.writeInt16LE(Math.round((v / peak) * 0.7 * 32_767), 44 + i * 2));
  return out;
}
