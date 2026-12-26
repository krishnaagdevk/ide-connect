// Finds and runs the user's ffmpeg. No shell is involved and every input is limited to media files.
import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { getCurrentDeadlineSignal } from "../core/deadline.js";
import { IDEConnectError } from "../core/errors.js";
import { buildChildEnv } from "../execution/env.js";
import { IMAGE_EXT, SAFE_INPUT, type MediaInfo } from "./project.js";

/** Full path from PATH. Spawning a bare name on Windows would try the project folder first. */
export function findOnPath(name: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const file = process.platform === "win32" ? `${name}.exe` : name;
  for (const dir of (env.PATH ?? env.Path ?? "").split(path.delimiter)) {
    const candidate = path.join(dir.replace(/^"|"$/g, ""), file);
    // 0-byte entries are the Microsoft Store's "install me" stubs
    try {
      if (path.isAbsolute(candidate) && fs.statSync(candidate, { throwIfNoEntry: false })?.size) {
        return candidate;
      }
    } catch {
      // some of those stubs cannot even be looked at
    }
  }
  return undefined;
}

/** Chrome, Edge or Chromium, whichever is installed. */
export function findBrowser(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const installed =
    process.platform === "win32"
      ? ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"].flatMap(
          (app) =>
            [env.ProgramFiles, env["ProgramFiles(x86)"], env.LOCALAPPDATA].flatMap((dir) =>
              dir ? [path.join(dir, app)] : [],
            ),
        )
      : process.platform === "darwin"
        ? ["Google Chrome", "Microsoft Edge", "Chromium"].map(
            (app) => `/Applications/${app}.app/Contents/MacOS/${app}`,
          )
        : [];
  return (
    installed.find((file) => fs.existsSync(file)) ??
    ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"]
      .map((name) => findOnPath(name, env))
      .find(Boolean)
  );
}

/** File extension from the first bytes, for the formats the renderer accepts. */
export async function sniffMedia(file: string): Promise<string | undefined> {
  const handle = await fs.promises.open(file, "r");
  const head = Buffer.alloc(16);
  await handle.read(head, 0, 16, 0).finally(() => handle.close());
  const text = head.toString("latin1");
  if (text.startsWith("\x89PNG\r\n")) return "png";
  if (text.startsWith("\xff\xd8\xff")) return "jpg";
  if (text.startsWith("GIF8")) return "gif";
  if (text.startsWith("RIFF")) {
    return ({ WEBP: "webp", WAVE: "wav", "AVI ": "avi" } as Record<string, string>)[
      text.slice(8, 12)
    ];
  }
  if (text.slice(4, 8) === "ftyp") {
    return text.startsWith("M4A", 8) ? "m4a" : text.startsWith("qt", 8) ? "mov" : "mp4";
  }
  if (text.startsWith("\x1a\x45\xdf\xa3")) return "webm";
  if (text.startsWith("OggS")) return "ogg";
  if (text.startsWith("fLaC")) return "flac";
  if (text.startsWith("ID3") || (head[0] === 0xff && (head[1] & 0xe6) === 0xe2)) return "mp3";
  return undefined;
}

export interface FfmpegTools {
  ffmpeg: string;
  ffprobe: string;
}

/** `configured` is the user's ideconnect.video.ffmpegPath: the program or its folder. */
export function findFfmpeg(configured = ""): FfmpegTools | undefined {
  const at = configured.trim();
  const dir = at && (/ffmpeg(\.exe)?$/i.test(at) ? path.dirname(at) : at);
  const env = dir ? { PATH: dir } : process.env;
  const ffmpeg = findOnPath("ffmpeg", env);
  const ffprobe = findOnPath("ffprobe", env);
  return ffmpeg && ffprobe ? { ffmpeg, ffprobe } : undefined;
}

export function run(
  file: string,
  args: string[],
  timeoutMs = 100_000,
): Promise<{ stdout: Buffer; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      file,
      args,
      {
        cwd: path.dirname(file),
        env: buildChildEnv(),
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 32 * 1024 * 1024,
        encoding: "buffer",
        signal: getCurrentDeadlineSignal(),
      },
      (err, stdout, stderr) => {
        const log = stderr.toString("utf8");
        if (!err) {
          resolve({ stdout, stderr: log });
        } else if (err.killed) {
          reject(
            new IDEConnectError("TIMEOUT", "This took too long. Use from/to for a shorter range."),
          );
        } else {
          const why = log.trim().split(/\r?\n/).slice(-3).join(" ").slice(0, 400);
          reject(new IDEConnectError("OPERATION_NOT_SUPPORTED", `Cannot read media: ${why}`));
        }
      },
    );
  });
}

export async function probe(tools: FfmpegTools, file: string): Promise<MediaInfo> {
  const { stdout } = await run(tools.ffprobe, [
    ...["-v", "error", "-of", "json", "-show_entries"],
    "format=duration:stream=codec_type,codec_name,width,height,duration,avg_frame_rate,color_transfer:stream_disposition=attached_pic:stream_side_data=rotation",
    ...SAFE_INPUT,
    ...(IMAGE_EXT.test(file) ? ["-f", "image2", "-pattern_type", "none"] : []),
    file,
  ]);
  const info = JSON.parse(stdout.toString("utf8")) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      avg_frame_rate?: string;
      color_transfer?: string;
      width?: number;
      height?: number;
      duration?: string;
      disposition?: { attached_pic?: number };
      side_data_list?: Array<{ rotation?: number }>;
    }>;
  };
  const streams = info.streams ?? [];
  // Cover art in an audio file is stored as a video stream
  const video = streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  const rotation = video?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0;
  const turned = Math.abs(rotation) % 180 === 90;
  const [frames, per] = (video?.avg_frame_rate ?? "").split("/").map(Number);
  return {
    duration: Number(video?.duration ?? info.format?.duration ?? 0) || 0,
    ...(video && {
      width: turned ? video.height : video.width,
      height: turned ? video.width : video.height,
      codec: video.codec_name,
      ...(frames > 0 && per > 0 && { fps: round(frames / per) }),
      ...(/^(arib-std-b67|smpte2084)$/.test(video.color_transfer ?? "") && { hdr: true }),
    }),
    hasVideo: Boolean(video),
    hasAudio: streams.some((s) => s.codec_type === "audio"),
  };
}

export interface Range {
  from: number;
  to: number;
}

/** Decodes a range through a measuring filter and returns ffmpeg's log. */
async function measure(
  tools: FfmpegTools,
  file: string,
  range: Range,
  filter: ["-vf" | "-af", string],
): Promise<string> {
  const { stderr } = await run(tools.ffmpeg, [
    ...["-hide_banner", "-nostdin", "-nostats", ...SAFE_INPUT],
    ...["-ss", String(range.from), "-t", String(range.to - range.from), "-i", file],
    ...[filter[0] === "-vf" ? "-an" : "-vn", ...filter, "-f", "null", "-"],
  ]);
  return stderr;
}

const round = (t: number) => Math.round(t * 100) / 100;

export async function findCuts(tools: FfmpegTools, file: string, range: Range): Promise<number[]> {
  const log = await measure(tools, file, range, [
    "-vf",
    "scale=320:-2,select='gt(scene,0.3)',showinfo",
  ]);
  return [...log.matchAll(/pts_time:([\d.]+)/g)].map((m) => round(range.from + Number(m[1])));
}

/** Silent stretches, and what is left when they are cut out: ready to use as clips. */
export async function findSilences(
  tools: FfmpegTools,
  file: string,
  range: Range,
  shortest = 0.5,
  below = -35,
): Promise<{ silences: Range[]; keep: Range[] }> {
  const log = await measure(tools, file, range, [
    "-af",
    `silencedetect=noise=${below}dB:d=${shortest}`,
  ]);
  const silences: Range[] = [];
  for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    const at = round(Math.min(range.to, range.from + Math.max(0, Number(m[2]))));
    if (m[1] === "start") {
      silences.push({ from: at, to: round(range.to) });
    } else if (silences.length > 0) {
      silences.at(-1)!.to = at;
    }
  }
  const keep: Range[] = [];
  let at = range.from;
  const pad = 0.1; // breathing room, so the first and last sounds are not clipped
  for (const s of [...silences, { from: range.to, to: range.to }]) {
    const from = round(at === range.from ? at : at - pad);
    const to = round(Math.min(range.to, s.from + pad));
    if (s.from - at > 0.15) {
      keep.push({ from, to });
    }
    at = s.to;
  }
  return { silences, keep };
}

export async function measureLoudness(
  tools: FfmpegTools,
  file: string,
  range: Range,
): Promise<{ lufs: number; truePeakDb: number; loudnessRange: number }> {
  const log = await measure(tools, file, range, ["-af", "loudnorm=print_format=json"]);
  const json = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1)) as Record<
    string,
    string
  >;
  return {
    lufs: Number(json.input_i),
    truePeakDb: Number(json.input_tp),
    loudnessRange: Number(json.input_lra),
  };
}

/** Some FFmpeg builds (Homebrew) cannot convert HDR. */
export async function canConvertHdr(tools: FfmpegTools): Promise<boolean> {
  const { stdout } = await run(tools.ffmpeg, ["-hide_banner", "-filters"]);
  return /\szscale\s/.test(stdout.toString("utf8"));
}

/** What usually goes wrong in a finished video, measured. */
export async function findFaults(
  tools: FfmpegTools,
  file: string,
  info: MediaInfo,
): Promise<{ black: Range[]; frozen: Range[]; cuts: number[] }> {
  const range = { from: 0, to: info.duration };
  const [log, cuts] = await Promise.all([
    measure(tools, file, range, [
      "-vf",
      "scale=320:-2,blackdetect=d=0.2:pix_th=0.05,freezedetect=n=0.0005:d=1.5",
    ]),
    findCuts(tools, file, range),
  ]);
  const black = [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => ({
    from: round(Number(m[1])),
    to: round(Number(m[2])),
  }));
  const ends = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const frozen = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m, i) => ({
    from: round(Number(m[1])),
    to: round(ends[i] ?? info.duration),
  }));
  return { black, frozen, cuts };
}

/** One JPEG holding the frames at `times`, left to right, top to bottom. */
export async function contactSheet(
  tools: FfmpegTools,
  /** A video, or one picture per time. */
  file: string | string[],
  times: number[],
): Promise<Buffer> {
  const columns = Math.min(times.length, times.length <= 4 ? 2 : 4);
  const width = columns <= 2 ? 480 : 300;
  const graph = times.map(
    (_, i) => `[${i}:v:0]scale=${width}:-2,setsar=1,trim=end_frame=1,setpts=PTS-STARTPTS[f${i}]`,
  );
  const all = times.map((_, i) => `[f${i}]`).join("");
  graph.push(
    `${all}concat=n=${times.length},tile=${columns}x${Math.ceil(times.length / columns)}:padding=6[sheet]`,
  );
  const { stdout } = await run(tools.ffmpeg, [
    ...["-hide_banner", "-nostdin", "-loglevel", "error"],
    ...times.flatMap((t, i) =>
      typeof file === "string"
        ? [...SAFE_INPUT, "-ss", String(t), "-i", file]
        : [...SAFE_INPUT, "-f", "image2", "-pattern_type", "none", "-i", file[i]],
    ),
    ...["-filter_complex", graph.join(";"), "-map", "[sheet]", "-frames:v", "1"],
    ...["-q:v", "5", "-c:v", "mjpeg", "-f", "image2pipe", "-"],
  ]);
  if (stdout.length === 0) {
    throw new IDEConnectError("OPERATION_NOT_SUPPORTED", "No frame at the requested time.");
  }
  return stdout;
}

/** A picture small enough to send to a chat. */
export async function shrinkImage(tools: FfmpegTools, file: string): Promise<Buffer> {
  const { stdout } = await run(tools.ffmpeg, [
    ...["-hide_banner", "-nostdin", "-loglevel", "error", ...SAFE_INPUT],
    ...(IMAGE_EXT.test(file) ? ["-f", "image2", "-pattern_type", "none"] : []),
    ...["-i", file, "-vf", "scale='min(1280,iw)':-2", "-frames:v", "1", "-q:v", "5"],
    ...["-c:v", "mjpeg", "-f", "image2pipe", "-"],
  ]);
  return stdout;
}
