// The edit file (project.video.json): its schema, timeline maths, and translation to one ffmpeg call.
import { z } from "zod";
import { IDEConnectError } from "../core/errors.js";

export const PROJECT_FILE = "project.video.json";
export const IMAGE_EXT = /\.(png|jpe?g|webp|bmp)$/i;

const TRANSITIONS = [
  "fade",
  "fadeblack",
  "fadewhite",
  "dissolve",
  "slideleft",
  "slideright",
  "slideup",
  "slidedown",
  "wipeleft",
  "wiperight",
  "smoothleft",
  "smoothright",
  "circleopen",
  "circleclose",
  "radial",
  "pixelize",
  "zoomin",
] as const;

/** Looks added to a clip. Written for the clip's own clock, where t starts at 0. */
const EFFECTS = {
  shake: (w: number, h: number) =>
    `scale=${even(w * 1.06)}:${even(h * 1.06)},crop=${w}:${h}:x='(iw-ow)/2*(1+0.6*sin(t*41)+0.4*sin(t*67))':y='(ih-oh)/2*(1+0.6*cos(t*47)+0.4*sin(t*59))'`,
  glitch: (w: number) => {
    const shift = Math.max(2, Math.round(w * 0.012));
    return `rgbashift=rh=${shift}:bh=-${shift}:enable='lt(mod(t,0.8),0.14)',noise=alls=40:allf=t:enable='lt(mod(t+0.05,0.8),0.1)'`;
  },
  flash: () => "fade=t=in:d=0.25:color=white",
  // The small push that goes with it is part of the zoom
  kick: () => "eq=brightness='0.25*max(0,1-t/0.13)':eval=frame",
  vignette: () => "vignette=PI/4",
  grain: () => "noise=alls=14:allf=t+u",
  glow: (w: number, _h: number, id: string) =>
    `format=gbrp,split[${id}a][${id}b];[${id}b]gblur=sigma=${Math.max(2, Math.round(w * 0.02))}[${id}c];[${id}a][${id}c]blend=all_mode=screen:all_opacity=0.4`,
} as const;

const GRADES = {
  cinematic: "colorbalance=rs=-0.08:bs=0.1:rh=0.1:bh=-0.1,eq=contrast=1.08:saturation=1.05",
  warm: "colorbalance=rm=0.1:bm=-0.1",
  cold: "colorbalance=rm=-0.1:bm=0.1",
  noir: "hue=s=0,eq=contrast=1.25",
  vintage: "curves=preset=vintage",
  vivid: "eq=contrast=1.08:saturation=1.4",
} as const;

const names = <T extends object>(table: T) => Object.keys(table) as [keyof T & string];
const even = (value: number) => Math.round(value / 2) * 2;

/** Position name to ASS alignment number, plus x and y as fractions of the canvas. */
const POSITIONS = {
  "top-left": [7, 0.05, 0.08],
  top: [8, 0.5, 0.08],
  "top-right": [9, 0.95, 0.08],
  left: [4, 0.05, 0.5],
  center: [5, 0.5, 0.5],
  right: [6, 0.95, 0.5],
  low: [5, 0.5, 0.64],
  "bottom-left": [1, 0.05, 0.92],
  bottom: [2, 0.5, 0.92],
  "bottom-right": [3, 0.95, 0.92],
} as const;

const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/, "use a colour like #ff8800");
const seconds = z.number().min(0).max(36_000);
const db = z.number().min(-60).max(20);
const position = z.enum(names(POSITIONS));
const rate = z.number().min(0.25).max(4);
const font = z.string().regex(/^[\p{L}\p{N} _-]{1,60}$/u);

/** A camera move: at `t` seconds into the clip, this point is in the middle at this zoom. */
const cameraSchema = z
  .array(
    z.strictObject({
      t: z.number().min(0).max(3_600),
      zoom: z.number().min(1).max(5).default(1),
      x: z.number().min(0).max(1).default(0.5),
      y: z.number().min(0).max(1).default(0.5),
    }),
  )
  .min(1)
  .max(20);

const clipSchema = z.strictObject({
  id: z.string().max(60).optional(),
  src: z.string().optional(),
  background: colour.optional(),
  in: seconds.optional(),
  out: seconds.optional(),
  duration: z.number().min(0.1).max(3_600).optional(),
  speed: z.union([rate, z.tuple([rate, rate])]).default(1),
  zoom: z
    .union([
      z.number().min(1).max(5),
      z.tuple([z.number().min(1).max(5), z.number().min(1).max(5)]),
    ])
    .optional(),
  focus: z
    .tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
    .default([0.5, 0.5])
    .describe("Point that zoom holds still and cropping keeps, as fractions"),
  camera: cameraSchema
    .optional()
    .describe("Instead of zoom: eased moves. t = seconds into the clip as played, x/y = centre"),
  brightness: z.number().min(-1).max(1).optional(),
  contrast: z.number().min(0).max(3).optional(),
  saturation: z.number().min(0).max(3).optional(),
  grade: z.enum(names(GRADES)).optional(),
  fx: z
    .array(z.enum(names(EFFECTS)))
    .max(4)
    .default([]),
  volumeDb: db.default(0),
  mute: z.boolean().default(false),
  transition: z
    .strictObject({ type: z.enum(TRANSITIONS).default("fade"), d: z.number().min(0.05).max(5) })
    .optional(),
  hold: z
    .strictObject({ d: z.number().min(0.5).max(10).default(2.4), color: colour.default("#0b0d17") })
    .optional()
    .describe(
      'End card: the last picture stands still, blurred under this colour. Add texts with on "@end"',
    ),
});

const overlaySchema = z.strictObject({
  id: z.string().max(60).optional(),
  text: z.string().max(500).optional(),
  src: z.string().optional(),
  in: seconds.default(0),
  at: seconds.optional(),
  on: z
    .string()
    .min(1)
    .max(80)
    .optional()
    .describe(
      'Instead of at: appears when this word is spoken, also after a new cut. "@end": end card',
    ),
  nth: z.number().int().min(1).max(50).default(1).describe("Which time that word is spoken"),
  for: z.number().min(0.1).max(3_600),
  small: z.string().max(60).optional().describe("Small white line above a big title"),
  pill: z
    .boolean()
    .default(false)
    .describe("Dark label, or in color with box; several at once arrange themselves"),
  icon: z
    .string()
    .max(4)
    .optional()
    .describe("Symbol in a pill, in color: \u2715 \u2713 \u2605 \u26a1 \u25c8"),
  pos: position.default("center"),
  size: z.number().min(8).max(600).optional(),
  width: z.number().min(0.02).max(1).default(0.25),
  key: z
    .strictObject({
      color: colour.default("#00ff00"),
      similarity: z.number().min(0.01).max(1).default(0.15),
      blend: z.number().min(0).max(1).default(0.05),
    })
    .optional(),
  color: colour.default("#ffffff"),
  font: font.default("Arial"),
  box: z.boolean().default(false),
  anim: z.enum(["none", "fade", "pop", "slide"]).default("fade"),
});

export const projectSchema = z.strictObject({
  version: z.literal(1),
  canvas: z
    .strictObject({
      w: z.number().int().min(64).max(4096).multipleOf(2),
      h: z.number().int().min(64).max(4096).multipleOf(2),
      fps: z.number().int().min(10).max(60).default(30),
      fit: z.enum(["cover", "contain", "blur"]).default("cover"),
    })
    .default({ w: 1080, h: 1920, fps: 30, fit: "cover" }),
  sources: z.record(z.string(), z.string()).default({}),
  clips: z.array(clipSchema).min(1).max(150),
  overlays: z.array(overlaySchema).max(100).default([]),
  captions: z
    .strictObject({
      maxWords: z.number().int().min(1).max(12).default(4),
      size: z.number().min(8).max(400).optional(),
      y: z.number().min(5).max(98).default(80),
      color: colour.default("#ffffff"),
      highlight: colour.default("#ffd400"),
      font: font.default("Arial"),
      upper: z.boolean().default(false),
      style: z.enum(["word", "box"]).default("word").describe("box: highlight behind the word"),
      keywords: z.array(z.string().max(40)).max(100).default([]).describe("Words shown larger"),
      dim: z.boolean().default(false).describe("Words not spoken yet are fainter"),
      shade: z.boolean().default(false).describe("Darkens the top and bottom, so text is readable"),
    })
    .optional(),
  audio: z
    .strictObject({
      music: z.string().optional(),
      musicDb: db.default(-20),
      duck: z.boolean().default(true),
      tracks: z
        .array(
          z.strictObject({
            src: z.string(),
            in: seconds.default(0),
            at: seconds,
            for: z.number().min(0.05).max(36_000).optional(),
            db: db.default(0),
          }),
        )
        .max(50)
        .default([]),
      lufs: z.number().min(-40).max(-5).default(-14),
      clean: z.boolean().default(false).describe("Less rumble and hiss, steadier voice in clips"),
    })
    .default({ musicDb: -20, duck: true, tracks: [], lufs: -14, clean: false }),
});

/** What the edit file may contain, for the chat that writes it. */
export const PROJECT_JSON_SCHEMA = z.toJSONSchema(projectSchema, { io: "input" });

interface SchemaNode {
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  type?: string;
  enum?: string[];
  const?: unknown;
  anyOf?: SchemaNode[];
  prefixItems?: SchemaNode[];
  additionalProperties?: SchemaNode | boolean;
  required?: string[];
  default?: unknown;
  description?: string;
  pattern?: string;
  minimum?: number;
  maximum?: number;
}

/** The schema in TypeScript-like notation: a third of the tokens of JSON Schema. */
export function describeSchema(node = PROJECT_JSON_SCHEMA as SchemaNode, indent = ""): string {
  if (node.enum) {
    return node.enum.map((v) => JSON.stringify(v)).join("|");
  }
  if (node.const !== undefined) {
    return JSON.stringify(node.const);
  }
  if (node.anyOf) {
    return node.anyOf.map((n) => describeSchema(n, indent)).join(" | ");
  }
  if (node.prefixItems) {
    return `[${node.prefixItems.map((n) => describeSchema(n, indent)).join(", ")}]`;
  }
  if (node.items) {
    return `Array<${describeSchema(node.items, indent)}>`;
  }
  if (node.properties) {
    const inner = `${indent} `;
    const lines = Object.entries(node.properties).map(([key, value]) => {
      const notes = [
        ...(value.default !== undefined && typeof value.default !== "object"
          ? [`default ${JSON.stringify(value.default)}`]
          : []),
        ...(value.description ? [value.description] : []),
      ];
      const optional = node.required?.includes(key) ? "" : "?";
      return `${inner}${key}${optional}: ${describeSchema(value, inner)}${notes.length > 0 ? ` // ${notes.join("; ")}` : ""}`;
    });
    return `{\n${lines.join("\n")}\n${indent}}`;
  }
  if (node.type === "object" && typeof node.additionalProperties === "object") {
    return `Record<string, ${describeSchema(node.additionalProperties, indent)}>`;
  }
  if (node.type === "number" || node.type === "integer") {
    const max = node.maximum === Number.MAX_SAFE_INTEGER ? undefined : node.maximum;
    const min = node.minimum === Number.MIN_SAFE_INTEGER ? undefined : node.minimum;
    return min === undefined && max === undefined ? "number" : `${min ?? ""}..${max ?? ""}`;
  }
  return node.pattern?.includes("#") ? "#rrggbb" : (node.type ?? "any");
}

/** An error line that says what would be right, so one edit fixes it. */
function explain(issue: z.core.$ZodIssue): string {
  const where = issue.path.join(".") || "(top level)";
  if (issue.code === "unrecognized_keys") {
    const node = issue.path.reduce<SchemaNode | undefined>(
      (at, key) => (typeof key === "number" ? at?.items : at?.properties?.[String(key)]),
      PROJECT_JSON_SCHEMA as SchemaNode,
    );
    const allowed = Object.keys(node?.properties ?? {}).join(", ");
    return `- ${where}: ${issue.message}. Allowed keys: ${allowed}`;
  }
  if (issue.code === "invalid_union") {
    return `- ${where}: ${issue.errors.map((e) => e[0]?.message).join(" or ")}`;
  }
  return `- ${where}: ${issue.message}`;
}

type Parsed = z.infer<typeof projectSchema>;
type Overlay = Parsed["overlays"][number] & { at: number };
export type VideoProject = Omit<Parsed, "overlays"> & { overlays: Overlay[] };

export interface MediaInfo {
  duration: number;
  width?: number;
  height?: number;
  hasVideo: boolean;
  hasAudio: boolean;
  fps?: number;
  codec?: string;
  /** Phone footage in HLG or PQ. It looks grey unless converted. */
  hdr?: boolean;
}

export interface Word {
  w: string;
  s: number;
  e: number;
  /** How sure speech recognition is, 0 to 1. */
  p?: number;
}

export interface TimelineClip {
  label: string;
  /** Path of the source as written in the edit file; undefined for a plain background. */
  src?: string;
  start: number;
  duration: number;
  in: number;
  /** Seconds read from the source, before the speed change. */
  sourceDuration: number;
  overlap: number;
}

export function parseProject(text: string): VideoProject {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw invalid(`${PROJECT_FILE} is not valid JSON: ${(err as Error).message}`);
  }
  const parsed = projectSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.slice(0, 10).map(explain);
    throw invalid(`${PROJECT_FILE} has errors:\n${lines.join("\n")}`);
  }
  const lost = parsed.data.overlays.findIndex((o) => o.at === undefined && o.on === undefined);
  if (lost >= 0) {
    throw invalid(`${PROJECT_FILE} has errors:\n- overlays.${lost}: give either "at" or "on"`);
  }
  // "on" gets its real time from placeOverlays, once the words are known
  return { ...parsed.data, overlays: parsed.data.overlays.map((o) => ({ ...o, at: o.at ?? 0 })) };
}

function invalid(message: string): IDEConnectError {
  return new IDEConnectError("INVALID_ARGUMENT", message);
}

/** A clip, overlay or track may name an entry of "sources" or give a path directly. */
export function sourcePath(project: VideoProject, ref: string): string {
  return Object.hasOwn(project.sources, ref) ? project.sources[ref] : ref;
}

export function projectMedia(project: VideoProject): string[] {
  const refs = [
    ...project.clips.map((c) => c.src),
    ...project.overlays.map((o) => o.src),
    ...project.audio.tracks.map((t) => t.src),
    project.audio.music,
  ];
  return [
    ...new Set(refs.filter((r): r is string => Boolean(r)).map((r) => sourcePath(project, r))),
  ];
}

type Speed = number | [number, number];

/** The steady speed that takes as long as the ramp (its logarithmic mean). */
export function meanSpeed(speed: Speed): number {
  if (typeof speed === "number") {
    return speed;
  }
  const [a, b] = speed;
  return Math.abs(b - a) < 0.001 ? a : (b - a) / Math.log(b / a);
}

/** Seconds of finished video after `t` source seconds, in a clip reading `length` of them. */
function retime(speed: Speed, t: number, length: number): number {
  if (typeof speed === "number" || Math.abs(speed[1] - speed[0]) < 0.001) {
    return t / meanSpeed(speed);
  }
  const k = (speed[1] - speed[0]) / length;
  return Math.log(1 + (k * t) / speed[0]) / k;
}

/** Places every clip in the finished video and checks it against the real media. */
export function buildTimeline(
  project: VideoProject,
  media: ReadonlyMap<string, MediaInfo>,
): { clips: TimelineClip[]; duration: number } {
  const { fps } = project.canvas;
  const errors: string[] = [];
  const clips: TimelineClip[] = [];
  let end = 0;
  project.clips.forEach((clip, i) => {
    const label = `clips[${i}]${clip.id ? ` "${clip.id}"` : ""}`;
    const src = clip.src === undefined ? undefined : sourcePath(project, clip.src);
    const isStill = src === undefined || IMAGE_EXT.test(src);
    const from = clip.in ?? 0;
    const speed = isStill ? 1 : meanSpeed(clip.speed);
    let sourceDuration = 0;
    if ((src === undefined) === (clip.background === undefined)) {
      errors.push(`${label}: give either "src" or "background"`);
    } else if (isStill) {
      if (clip.duration === undefined) {
        errors.push(`${label}: images and backgrounds need "duration" in seconds`);
      }
      sourceDuration = clip.duration ?? 1;
    } else {
      const info = media.get(src);
      if (!info?.hasVideo) {
        errors.push(`${label}: ${src} has no video`);
      }
      const until = clip.out ?? (clip.duration ? from + clip.duration * speed : info?.duration);
      if (info && until !== undefined && until > info.duration + 0.05) {
        errors.push(
          `${label}: ends at ${until} s, past the end of ${src} (${info.duration.toFixed(2)} s)`,
        );
      }
      sourceDuration = (until ?? 0) - from;
      if (sourceDuration <= 0) {
        errors.push(`${label}: "out" must be later than "in"`);
      }
    }
    if (clip.camera && clip.zoom !== undefined) {
      errors.push(`${label}: give either "zoom" or "camera"`);
    }
    if (clip.camera?.some((key, k, all) => k > 0 && key.t <= all[k - 1].t)) {
      errors.push(`${label}: camera times must go up`);
    }
    // Whole frames, so picture and sound stay the same length over many cuts
    const hold = clip.hold?.d ?? 0;
    const duration = Math.max(1, Math.round((sourceDuration / speed + hold) * fps)) / fps;
    const overlap = i > 0 ? Math.round((clip.transition?.d ?? 0) * fps) / fps : 0;
    const previous = clips[i - 1];
    // Each clip must also outlast the transition before it, or the two would overlap
    if (overlap && (overlap >= duration || overlap >= previous.duration - previous.overlap)) {
      errors.push(`${label}: the ${overlap} s transition is longer than one of its two clips`);
    }
    const start = Math.max(0, end - overlap);
    clips.push({ label, src, start, duration, in: from, sourceDuration, overlap });
    end = start + duration;
  });
  project.overlays.forEach((o, i) => {
    const label = `overlays[${i}]${o.id ? ` "${o.id}"` : ""}`;
    if ((o.text === undefined) === (o.src === undefined)) {
      errors.push(`${label}: give either "text" or "src"`);
    }
    if (o.at >= end) {
      errors.push(`${label}: starts at ${o.at} s, after the video ends (${end.toFixed(2)} s)`);
    }
  });
  if (errors.length > 0) {
    throw invalid(`${PROJECT_FILE} cannot be rendered:\n- ${errors.slice(0, 10).join("\n- ")}`);
  }
  return { clips, duration: end };
}

export const ASPECTS = { "9:16": 9 / 16, "4:5": 4 / 5, "1:1": 1, "16:9": 16 / 9 } as const;

/** The same edit for another platform. The short side stays, so text keeps its size. */
export function withAspect(project: VideoProject, aspect: keyof typeof ASPECTS): VideoProject {
  const short = Math.min(project.canvas.w, project.canvas.h);
  const ratio = ASPECTS[aspect];
  const w = ratio > 1 ? even(short * ratio) : short;
  const h = ratio < 1 ? even(short / ratio) : short;
  return { ...project, canvas: { ...project.canvas, w, h } };
}

/** Things that render but look wrong, found without spending a render or a picture on them. */
export function editWarnings(
  project: VideoProject,
  clips: readonly TimelineClip[],
  media: ReadonlyMap<string, MediaInfo>,
): string[] {
  const { w, h, fit } = project.canvas;
  const out: string[] = [];
  clips.forEach((clip, i) => {
    const spec = project.clips[i];
    if (clip.duration < 0.3) {
      out.push(`${clip.label}: only ${clip.duration.toFixed(2)} s, reads as a flicker`);
    }
    const last = spec.camera?.at(-1);
    if (last && last.t > clip.duration + 0.05) {
      out.push(`${clip.label}: camera key at ${last.t} s is after the clip ends`);
    }
    const info = clip.src ? media.get(clip.src) : undefined;
    if (info?.width && info.height) {
      const sides = [w / info.width, h / info.height];
      const scale = fit === "cover" ? Math.max(...sides) : Math.min(...sides);
      const zoom = Math.max(...[spec.zoom ?? 1].flat(), ...(spec.camera ?? []).map((k) => k.zoom));
      if (scale * zoom > 2) {
        out.push(`${clip.label}: enlarged ${(scale * zoom).toFixed(1)}x, will look soft`);
      }
    }
  });
  const texts = project.overlays.flatMap((o, i) => (o.text ? [{ ...o, text: o.text, i }] : []));
  texts.forEach((o, n) => {
    const need = 0.4 + 0.25 * o.text.split(/\s+/).filter(Boolean).length;
    if (o.for < need - 0.05) {
      out.push(`overlays[${o.i}]: ${o.for} s is too short to read, needs ${need.toFixed(1)} s`);
    }
    const clash = texts
      .slice(n + 1)
      .find(
        (b) => b.pos === o.pos && !(b.pill && o.pill) && b.at < o.at + o.for && o.at < b.at + b.for,
      );
    if (clash) {
      out.push(`overlays[${o.i}] and overlays[${clash.i}]: two texts at ${o.pos} at the same time`);
    }
    if (h > w && o.pos.startsWith("bottom") && o.on !== "@end") {
      out.push(`overlays[${o.i}]: the buttons of reels and shorts cover the bottom, move it up`);
    }
  });
  return out.slice(0, 12);
}

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, "");

/** Gives overlays that wait for a spoken word their time. `words` are those of the finished video. */
export function placeOverlays(
  project: VideoProject,
  timeline: readonly TimelineClip[],
  words: readonly Word[],
): VideoProject {
  const spoken = words.map((w) => bare(w.w));
  const lead = 2 / project.canvas.fps;
  const overlays = project.overlays.map((o, i) => {
    if (o.on === undefined) {
      return o;
    }
    if (o.on === "@end") {
      const last = timeline.at(-1)!;
      const hold = project.clips.at(-1)!.hold?.d;
      if (!hold) {
        throw invalid(`overlays[${i}]: on "@end" needs "hold" on the last clip`);
      }
      return { ...o, at: last.start + last.duration - hold };
    }
    const wanted = o.on.split(/\s+/).map(bare).filter(Boolean);
    const hits = spoken.flatMap((_, at) =>
      wanted.length > 0 && wanted.every((w, k) => spoken[at + k] === w) ? [at] : [],
    );
    const hit = hits[o.nth - 1];
    if (hit === undefined) {
      const heard = words.map((w) => w.w).join(" ");
      throw invalid(
        `overlays[${i}]: "${o.on}" is ${hits.length > 0 ? `only spoken ${hits.length} times` : "not spoken"}. The words are: ${heard.slice(0, 1_500) || "none, run video_transcribe first"}`,
      );
    }
    return { ...o, at: Math.max(0, words[hit].s - lead) };
  });
  return { ...project, overlays };
}

/** Moves source word times onto the finished timeline. */
export function mapWords(
  timeline: readonly TimelineClip[],
  project: VideoProject,
  words: ReadonlyMap<string, readonly Word[]>,
): Word[] {
  const out: Word[] = [];
  const last = timeline.at(-1);
  const total = last ? last.start + last.duration : 0;
  timeline.forEach((clip, i) => {
    const { speed, mute } = project.clips[i];
    if (!clip.src || mute) {
      return;
    }
    const until = clip.in + clip.sourceDuration;
    for (const word of words.get(clip.src) ?? []) {
      const middle = (word.s + word.e) / 2;
      if (middle >= clip.in && middle < until) {
        const at = (t: number) =>
          clip.start +
          retime(speed, Math.min(Math.max(t, clip.in), until) - clip.in, clip.sourceDuration);
        out.push({ w: word.w, s: at(word.s), e: at(word.e) });
      }
    }
  });
  for (const track of project.audio.tracks) {
    const until = track.in + (track.for ?? Infinity);
    for (const word of words.get(sourcePath(project, track.src)) ?? []) {
      const shift = track.at - track.in;
      if (word.s >= track.in && word.e <= until && word.s + shift < total) {
        out.push({ w: word.w, s: word.s + shift, e: Math.min(total, word.e + shift) });
      }
    }
  }
  return out.sort((a, b) => a.s - b.s);
}

function assTime(t: number): string {
  const cs = Math.max(0, Math.round(t * 100));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(cs / 360_000)}:${pad(Math.floor(cs / 6_000) % 60)}:${pad(Math.floor(cs / 100) % 60)}.${pad(cs % 100)}`;
}

/** Text from a chat must not be able to add ASS override codes. */
function assText(text: string): string {
  return text
    .replace(/\\/g, "\\\u2060")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/\r?\n/g, "\\N");
}

function assColour(hex: string): string {
  return `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`;
}

/** Rough width of bold capitals and small letters. ASS sizes are line heights, so letters are smaller. */
const wide = (text: string, size: number) =>
  [...text].reduce(
    (sum, c) => sum + (/[\s.,:;!|'iIl1]/.test(c) ? 0.27 : /\p{Lu}|[mw]/u.test(c) ? 0.53 : 0.47),
    0,
  ) * size;

/** Middle of every pill. Those that are on screen together at one place share its rows. */
function placePills(project: VideoProject, size: (o: Overlay) => number): Map<Overlay, number[]> {
  const { w, h } = project.canvas;
  const out = new Map<Overlay, number[]>();
  const groups: Overlay[][] = [];
  const pills = project.overlays.filter((o) => o.pill).sort((a, b) => a.at - b.at);
  for (const o of pills) {
    const group = groups.find((g) => g[0].pos === o.pos && g.some((b) => o.at < b.at + b.for));
    if (group) {
      group.push(o);
    } else {
      groups.push([o]);
    }
  }
  for (const group of groups) {
    const rows: Array<Array<{ o: Overlay; width: number }>> = [];
    const gap = size(group[0]) * 0.35;
    const length = (row: (typeof rows)[number]) =>
      row.reduce((sum, p) => sum + p.width, 0) + gap * (row.length - 1);
    for (const o of group) {
      const width = wide(`${o.icon ? `${o.icon}  ` : ""}${o.text}`, size(o)) + size(o) * 1.1;
      const row = rows.at(-1);
      if (row && length([...row, { o, width }]) <= w * 0.92) {
        row.push({ o, width });
      } else {
        rows.push([{ o, width }]);
      }
    }
    const [align, fx, fy] = POSITIONS[group[0].pos];
    const step = size(group[0]) * 1.75;
    const top =
      align >= 7
        ? h * 0.125
        : align <= 3
          ? fy * h - step * rows.length
          : fy * h - (step * (rows.length - 1)) / 2;
    rows.forEach((row, r) => {
      const all = length(row);
      let x = fx === 0.5 ? (w - all) / 2 : fx < 0.5 ? w * 0.04 : w * 0.96 - all;
      for (const { o, width } of row) {
        out.set(o, [x + width / 2, top + r * step]);
        x += width + gap;
      }
    });
  }
  return out;
}

export function buildSubtitles(project: VideoProject, words: readonly Word[]): string | undefined {
  const { w, h } = project.canvas;
  const short = Math.min(w, h);
  const outline = Math.max(1, Math.round(short * 0.006));
  const events: string[] = [];
  const event = (layer: number, from: number, to: number, style: string, text: string) =>
    events.push(`Dialogue: ${layer},${assTime(from)},${assTime(to)},${style},,0,0,0,,${text}`);

  if (project.captions?.shade) {
    const strips = 30;
    for (const [from, to, dark] of [
      [0.26, 0, 0.5],
      [0.58, 1, 0.65],
    ]) {
      // Edges on multiples of 4: a half-size draft shows no line between strips. Overlapping
      // strips would hide it too, but make rendering three times slower.
      const edge = (i: number) => Math.round(((from + ((to - from) * i) / strips) * h) / 4) * 4;
      for (let i = 0; i < strips; i++) {
        const [a, b] = [edge(i), i === strips - 1 ? to * h : edge(i + 1)];
        const clear = Math.round(255 * (1 - (dark * (i + 1)) / strips))
          .toString(16)
          .padStart(2, "0")
          .toUpperCase();
        const box = `m 0 ${a} l ${w} ${a} ${w} ${b} 0 ${b}`;
        const look = `{\\an7\\pos(0,0)\\bord0\\shad0\\1c&H000000&\\1a&H${clear}&\\p1}`;
        events.push(`Dialogue: 0,0:00:00.00,9:59:59.00,Text,,0,0,0,,${look}${box}`);
      }
    }
  }

  const pillSize = (o: Overlay) => Math.round(o.size ?? short * 0.05);
  const pills = placePills(project, pillSize);
  for (const o of project.overlays) {
    if (o.text === undefined) {
      continue;
    }
    const pill = pills.get(o);
    const [align, fx, fy] = pill ? [5, 0, 0] : POSITIONS[o.pos];
    const x = Math.round(pill ? pill[0] : fx * w);
    // A title with a small line leaves room for a logo above it
    const y = Math.round(pill ? pill[1] : o.small && align >= 7 ? h * 0.1 : fy * h);
    const place =
      o.anim === "slide"
        ? `\\move(${x},${y + Math.round(short * 0.08)},${x},${y},0,250)\\fad(200,150)`
        : `\\pos(${x},${y})`;
    const motion =
      o.anim === "pop"
        ? "\\fscx60\\fscy60\\t(0,140,\\fscx106\\fscy106)\\t(140,220,\\fscx100\\fscy100)\\fad(80,120)"
        : o.anim === "fade"
          ? "\\fad(200,200)"
          : "";
    if (pill) {
      const size = pillSize(o);
      const icon = o.icon
        ? `{\\fnSegoe UI Symbol\\1c${assColour(o.color)}}${assText(o.icon)}{\\fn${o.font}}  `
        : "";
      const text = `${icon}{\\1c&HFFFFFF&}${assText(o.text)}`;
      const base = `{\\an5${place}${motion}\\fs${size}\\fn${o.font}\\shad0`;
      // A thick outline of the letters is a label with round corners that always fits the text
      const label = `\\bord${Math.round(size * 0.42)}\\3c${o.box ? assColour(o.color) : "&H1C1410&"}}`;
      event(1, o.at, o.at + o.for, "Text", `${base}${label}${text}`);
      event(2, o.at, o.at + o.for, "Text", `${base}\\bord0}${text}`);
      continue;
    }
    let size = Math.round(o.size ?? short * (o.small ? 0.16 : 0.09));
    if (o.small) {
      const longest = Math.max(...o.text.split("\n").map((line) => wide(line, 1)));
      size = Math.round(Math.min(size, (w * 0.9) / longest));
    }
    const above = o.small
      ? `{\\fs${Math.round(short * 0.055)}\\1c&HFFFFFF&}${assText(o.small)}\\N{\\fs${size}\\1c${assColour(o.color)}}`
      : "";
    event(
      1,
      o.at,
      o.at + o.for,
      o.box ? "Box" : "Text",
      `{\\an${align}${place}${motion}\\fs${size}\\fn${o.font}\\1c${assColour(o.color)}}${above}${assText(o.text)}`,
    );
  }

  const cap = project.captions;
  if (cap) {
    const head = `{\\an5\\pos(${Math.round(w / 2)},${Math.round((cap.y / 100) * h)})\\fs${Math.round(cap.size ?? short * 0.075)}\\fn${cap.font}\\1c${assColour(cap.color)}}`;
    // A thick coloured outline fills the gaps between letters and reads as a label
    const normal = Math.round(cap.size ?? short * 0.075);
    const label = Math.round(normal * 0.2);
    const keywords = new Set(cap.keywords.map(bare));
    let group: Word[] = [];
    const flush = (next?: Word) => {
      group.forEach((word, i) => {
        // Hold until the next word, but do not leave a caption up through a long pause
        const following = group[i + 1] ?? next;
        const until = Math.min(following?.s ?? Infinity, word.e + 0.6);
        const line = group
          .map((g, j) => {
            const plain = assText(cap.upper ? g.w.toUpperCase() : g.w);
            const text = keywords.has(bare(g.w))
              ? `{\\fs${Math.round(normal * 1.2)}}${plain}{\\fs${normal}}`
              : plain;
            if (j !== i) {
              return cap.dim && j > i ? `{\\alpha&H73&}${text}{\\alpha&H00&}` : text;
            }
            return cap.style === "box"
              ? `{\\3c${assColour(cap.highlight)}\\bord${label}}${text}{\\3c&H000000&\\bord${outline}}`
              : `{\\1c${assColour(cap.highlight)}}${text}{\\1c${assColour(cap.color)}}`;
          })
          .join(" ");
        event(0, word.s, Math.max(until, word.s + 0.05), "Text", head + line);
      });
      group = [];
    };
    for (const word of words) {
      const last = group.at(-1);
      if (
        last &&
        (group.length >= cap.maxWords || word.s - last.e > 0.6 || /[.!?…]["')\]]?$/.test(last.w))
      ) {
        flush(word);
      }
      group.push(word);
    }
    flush();
  }

  if (events.length === 0) {
    return undefined;
  }
  const style = (name: string, border: number, size: number) =>
    `Style: ${name},Arial,60,&H00FFFFFF,&H00FFFFFF,&H${border === 3 ? "40" : "00"}000000,&H80000000,-1,0,0,0,100,100,0,0,${border},${size},0,5,${Math.round(w * 0.05)},${Math.round(w * 0.05)},0,1`;
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    style("Text", 1, outline),
    style("Box", 3, outline * 3),
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events,
    "",
  ].join("\n");
}

/** Known media containers only: a playlist or script renamed to .mp4 could open other files. */
export const SAFE_INPUT = [
  "-protocol_whitelist",
  "file,pipe",
  "-format_whitelist",
  "mov,matroska,avi,mpegts,flv,asf,mp3,wav,flac,ogg,aac,gif,image2",
];

/** HDR to normal colours. Runs after scaling, because it is slow. */
const TO_SDR =
  "zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p";

const CLEAN_VOICE =
  "highpass=f=80,afftdn=nr=10:nf=-40:tn=1,acompressor=threshold=-20dB:ratio=3:attack=8:release=120:makeup=2";

const n = (value: number) => String(Number(value.toFixed(4)));

/** zoompan arguments that ease from key to key and hold before the first and after the last. */
function cameraMove(keys: NonNullable<VideoProject["clips"][number]["camera"]>, fps: number) {
  const value = (of: (key: (typeof keys)[number]) => number) => {
    let expr = n(of(keys.at(-1)!));
    for (let i = keys.length - 1; i > 0; i--) {
      const [a, b] = [keys[i - 1], keys[i]];
      const p = `((on-${n(a.t * fps)})/${n((b.t - a.t) * fps)})`;
      const moved = `${n(of(a))}+${n(of(b) - of(a))}*${p}*${p}*(3-2*${p})`;
      expr = `if(lt(on,${n(b.t * fps)}),${moved},${expr})`;
    }
    return `if(lt(on,${n(keys[0].t * fps)}),${n(of(keys[0]))},${expr})`;
  };
  const centre = (size: string, of: (key: (typeof keys)[number]) => number) =>
    `clip(${size}*(${value(of)})-${size}/zoom/2,0,${size}-${size}/zoom)`;
  return `z='${value((k) => k.zoom)}':x='${centre("iw", (k) => k.x)}':y='${centre("ih", (k) => k.y)}'`;
}

/** The held picture goes out of focus and dark within a quarter of a second. */
function endCard(from: number, colour: string, width: number): string {
  const steps = [0.35, 0.6, 0.78, 0.86];
  const dark = steps.map((alpha, i) => {
    const at = from + i * 0.07;
    const when =
      i === steps.length - 1 ? `gte(t,${n(at)})` : `between(t,${n(at)},${n(at + 0.069)})`;
    return `,drawbox=x=0:y=0:w=iw:h=ih:color=0x${colour.slice(1)}@${alpha}:t=fill:enable='${when}'`;
  });
  return `,gblur=sigma=${n(width * 0.02)}:enable='gte(t,${n(from)})'${dark.join("")}`;
}

export interface RenderPlan {
  /** ffmpeg input and mapping arguments; the filter graph is passed separately. */
  inputs: string[];
  filter: string;
  output: string[];
  duration: number;
}

/**
 * Translates the edit into a single ffmpeg run. Every value in the filter graph is a number, an
 * enum or a checked colour; paths are separate arguments and text goes into the subtitle file.
 */
export function compileRender(
  project: VideoProject,
  media: ReadonlyMap<string, MediaInfo>,
  options: {
    mode: "draft" | "final";
    absolute: (src: string) => string;
    /** Subtitle file name, relative to ffmpeg's working folder. */
    subtitles?: string;
  },
): RenderPlan {
  const timeline = buildTimeline(project, media);
  const total = timeline.duration;
  const { fps, fit } = project.canvas;
  const shrink =
    options.mode === "draft" ? Math.min(1, 540 / Math.min(project.canvas.w, project.canvas.h)) : 1;
  const W = even(project.canvas.w * shrink);
  const H = even(project.canvas.h * shrink);

  const inputs: string[] = [];
  const graph: string[] = [];
  let inputCount = 0;
  const addInput = (src: string, before: string[]): number => {
    const still = IMAGE_EXT.test(src);
    inputs.push(
      ...SAFE_INPUT,
      ...(still
        ? ["-f", "image2", "-pattern_type", "none", "-loop", "1", "-framerate", String(fps)]
        : []),
      ...before,
      "-i",
      options.absolute(src),
    );
    return inputCount++;
  };

  timeline.clips.forEach((clip, i) => {
    const spec = project.clips[i];
    const D = n(clip.duration);
    let video: string;
    let audio: string | undefined;
    if (clip.src === undefined) {
      video = `color=c=0x${spec.background!.slice(1)}:s=${W}x${H}:r=${fps}:d=${D}`;
    } else {
      const input = addInput(clip.src, ["-ss", n(clip.in), "-t", n(clip.sourceDuration)]);
      const cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H}:(iw-ow)*${n(spec.focus[0])}:(ih-oh)*${n(spec.focus[1])}`;
      const contain = `scale=${W}:${H}:force_original_aspect_ratio=decrease:force_divisible_by=2`;
      const fitted =
        fit === "cover"
          ? cover
          : fit === "contain"
            ? `${contain},pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2`
            : `split[bg${i}][fg${i}];[bg${i}]${cover},boxblur=20:2[bb${i}];[fg${i}]${contain}[ff${i}];[bb${i}][ff${i}]overlay=(W-w)/2:(H-h)/2`;
      const speed = IMAGE_EXT.test(clip.src) ? 1 : spec.speed;
      const ramp =
        typeof speed === "number" || Math.abs(speed[1] - speed[0]) < 0.001 ? undefined : speed;
      let clock = `(PTS-STARTPTS)/${n(meanSpeed(speed))}`;
      if (ramp) {
        const k = (ramp[1] - ramp[0]) / clip.sourceDuration;
        clock = `log(1+(PTS-STARTPTS)*TB*${(k / ramp[0]).toFixed(8)})/${k.toFixed(8)}/TB`;
      }
      video = `[${input}:v:0]setpts='${clock}',fps=${fps},${fitted}${media.get(clip.src)?.hdr ? `,${TO_SDR}` : ""},setsar=1`;
      if (!spec.mute && media.get(clip.src)?.hasAudio) {
        const tempo = (s: number) =>
          s < 0.5 ? `atempo=0.5,atempo=${n(s / 0.5)}` : `atempo=${n(s)}`;
        const sound = `[${input}:a:0]aresample=48000:async=1:first_pts=0,aformat=sample_fmts=fltp:channel_layouts=stereo${project.audio.clean ? `,${CLEAN_VOICE}` : ""}`;
        let played = `${sound},${tempo(meanSpeed(speed))}`;
        if (ramp) {
          // atempo cannot glide, so the sound follows the ramp in 12 steps
          const steps = 12;
          const part = clip.sourceDuration / steps;
          const at = (s: number) => ramp[0] + ((ramp[1] - ramp[0]) * s) / steps;
          const ids = Array.from({ length: steps }, (_, s) => `r${i}_${s}`);
          graph.push(`${sound},asplit=${steps}${ids.map((id) => `[${id}]`).join("")}`);
          ids.forEach((id, s) =>
            graph.push(
              `[${id}]atrim=${n(s * part)}:${n((s + 1) * part)},asetpts=PTS-STARTPTS,${tempo(meanSpeed([at(s), at(s + 1)]))}[${id}s]`,
            ),
          );
          played = `${ids.map((id) => `[${id}s]`).join("")}concat=n=${steps}:v=0:a=1`;
        }
        audio = `${played},volume=${n(spec.volumeDb)}dB,apad`;
      }
    }
    const hold = spec.hold?.d ?? 0;
    const kick = spec.fx.includes("kick");
    if (spec.zoom !== undefined || spec.camera || kick) {
      const [from, to] = [spec.zoom ?? 1].flat().concat(spec.zoom ?? 1);
      const frames = Math.max(1, Math.round((clip.duration - hold) * fps));
      const push = kick ? `(1+0.04*max(0,1-on/${n(fps * 0.2)}))*` : "";
      const move = spec.camera
        ? cameraMove(spec.camera, fps).replace("z='", `z='${push}`)
        : `z='${push}(${n(from)}+${n(to - from)}*on/${frames})':x='(iw-iw/zoom)*${n(spec.focus[0])}':y='(ih-ih/zoom)*${n(spec.focus[1])}'`;
      // Doubled first: zoompan moves in whole pixels, which shakes visibly at the final size
      video += `,scale=${W * 2}:${H * 2},zoompan=${move}:d=1:s=${W}x${H}:fps=${fps}`;
    }
    if ([spec.brightness, spec.contrast, spec.saturation].some((v) => v !== undefined)) {
      video += `,eq=brightness=${n(spec.brightness ?? 0)}:contrast=${n(spec.contrast ?? 1)}:saturation=${n(spec.saturation ?? 1)}`;
    }
    if (spec.grade) {
      video += `,${GRADES[spec.grade]}`;
    }
    spec.fx.forEach((fx, f) => {
      video += `,${EFFECTS[fx](W, H, `x${i}_${f}`)}`;
    });
    graph.push(
      `${video},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=${n(2 + hold)},trim=duration=${D},setpts=PTS-STARTPTS${spec.hold ? endCard(clip.duration - hold, spec.hold.color, W) : ""},settb=AVTB[v${i}]`,
    );
    // 10 ms fades remove the click a hard cut can make
    graph.push(
      `${audio ?? "anullsrc=r=48000:cl=stereo,aformat=sample_fmts=fltp"},atrim=duration=${D},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st=${n(Math.max(0, clip.duration - 0.01))}:d=0.01[a${i}]`,
    );
  });

  // Join runs of hard cuts first, then cross-fade between the runs
  const runs: number[][] = [];
  timeline.clips.forEach((clip, i) => {
    if (i === 0 || clip.overlap > 0) {
      runs.push([]);
    }
    runs.at(-1)!.push(i);
  });
  let v = "";
  let a = "";
  runs.forEach((run, r) => {
    let rv = `v${run[0]}`;
    let ra = `a${run[0]}`;
    if (run.length > 1) {
      graph.push(
        `${run.map((i) => `[v${i}][a${i}]`).join("")}concat=n=${run.length}:v=1:a=1[rj${r}][ra${r}]`,
        `[rj${r}]fps=${fps},settb=AVTB[rv${r}]`,
      );
      rv = `rv${r}`;
      ra = `ra${r}`;
    }
    if (r === 0) {
      v = rv;
      a = ra;
      return;
    }
    const first = timeline.clips[run[0]];
    const type = project.clips[run[0]].transition!.type;
    graph.push(
      `[${v}][${rv}]xfade=transition=${type}:duration=${n(first.overlap)}:offset=${n(first.start)}[xj${r}]`,
      `[xj${r}]fps=${fps},settb=AVTB[xv${r}]`,
      `[${a}][${ra}]acrossfade=d=${n(first.overlap)}[xa${r}]`,
    );
    v = `xv${r}`;
    a = `xa${r}`;
  });

  project.overlays.forEach((o, i) => {
    if (o.src === undefined) {
      return;
    }
    const hex = o.key?.color.slice(1);
    const key = o.key ? `,chromakey=0x${hex}:${n(o.key.similarity)}:${n(o.key.blend)}` : "";
    const [red, green, blue] = [0, 2, 4].map((c) => parseInt(hex?.slice(c, c + 2) ?? "0", 16));
    const spill =
      green > red && green > blue
        ? ",despill=type=green"
        : blue > red && blue > green
          ? ",despill=type=blue"
          : "";
    const input = addInput(sourcePath(project, o.src), ["-ss", n(o.in), "-t", n(o.for)]);
    const [, fx, fy] = POSITIONS[o.pos];
    const full = o.width === 1;
    const place = full
      ? "(W-w)/2:(H-h)/2"
      : `(W-w)*${fx === 0.5 ? 0.5 : fx < 0.5 ? 0.04 : 0.96}:(H-h)*${fy === 0.5 ? 0.5 : fy < 0.5 ? 0.05 : 0.95}`;
    const fade =
      o.anim === "none"
        ? ""
        : `,fade=t=in:d=0.2:alpha=1,fade=t=out:st=${n(Math.max(0, o.for - 0.2))}:d=0.2:alpha=1`;
    graph.push(
      `[${input}:v:0]setpts=PTS-STARTPTS,fps=${fps},scale=${even(W * o.width)}:-2${key},format=rgba${spill}${fade},setpts=PTS+${n(o.at)}/TB[o${i}]`,
      `[${v}][o${i}]overlay=${place}:eof_action=pass:enable='between(t,${n(o.at)},${n(o.at + o.for)})'[ov${i}]`,
    );
    v = `ov${i}`;
  });
  graph.push(`[${v}]${options.subtitles ? `ass=${options.subtitles},` : ""}format=yuv420p[vout]`);

  const { music, musicDb, duck, tracks, lufs } = project.audio;
  const voices = [`[${a}]`];
  tracks.forEach((track, i) => {
    const input = addInput(sourcePath(project, track.src), [
      ...["-ss", n(track.in)],
      ...(track.for ? ["-t", n(track.for)] : []),
    ]);
    graph.push(
      `[${input}:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${n(track.db)}dB,adelay=${Math.round(track.at * 1000)}:all=1[t${i}]`,
    );
    voices.push(`[t${i}]`);
  });
  if (voices.length > 1) {
    graph.push(`${voices.join("")}amix=inputs=${voices.length}:duration=first:normalize=0[voice]`);
    a = "voice";
  }
  if (music) {
    const input = addInput(sourcePath(project, music), ["-stream_loop", "-1"]);
    const bed = `[${input}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${n(musicDb)}dB,atrim=duration=${n(total)},afade=t=in:d=0.3,afade=t=out:st=${n(Math.max(0, total - 1.5))}:d=1.5`;
    if (duck) {
      graph.push(
        `[${a}]asplit[main][key]`,
        `${bed}[bed]`,
        `[bed][key]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=400[low]`,
        "[main][low]amix=inputs=2:duration=first:normalize=0[mix]",
      );
    } else {
      graph.push(`${bed}[bed]`, `[${a}][bed]amix=inputs=2:duration=first:normalize=0[mix]`);
    }
    a = "mix";
  }
  const audible =
    Boolean(music) ||
    tracks.length > 0 ||
    timeline.clips.some((c, i) => c.src && !project.clips[i].mute && media.get(c.src)?.hasAudio);
  graph.push(
    `[${a}]${audible ? `loudnorm=I=${n(lufs)}:TP=-1.5:LRA=11,` : ""}aresample=48000[aout]`,
  );

  const quality =
    options.mode === "draft"
      ? ["-preset", "veryfast", "-crf", "28", "-c:a", "libmp3lame", "-b:a", "128k"]
      : ["-preset", "medium", "-crf", "18", "-c:a", "aac", "-b:a", "192k"];
  return {
    inputs,
    filter: graph.join(";\n"),
    output: [
      ...["-map", "[vout]", "-map", "[aout]", "-map_metadata", "-1", "-t", n(total)],
      ...["-c:v", "libx264", "-pix_fmt", "yuv420p", ...quality, "-movflags", "+faststart"],
    ],
    duration: total,
  };
}
