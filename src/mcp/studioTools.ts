// Tools that do the slow, exact part of making a video, so a chat only has to decide things.
import { randomBytes } from "node:crypto";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { IDEConnectError } from "../core/errors.js";
import { contentSha256 } from "../filesystem/contentHash.js";
import {
  contactSheet,
  findSilences,
  measureLoudness,
  probe,
  run,
  type FfmpegTools,
} from "../video/ffmpeg.js";
import { renderMotion, type MotionJob } from "../video/motionRender.js";
import {
  buildTimeline,
  parseProject,
  PROJECT_FILE,
  type MediaInfo,
  type Word,
} from "../video/project.js";
import { roughCut } from "../video/roughCut.js";
import { makeEffect, makeMusic, parseTune, SFX, STYLE_NAMES, wav } from "../video/sound.js";
import { SPEAK_PY, type SpokenLine } from "../video/speak.js";
import { animatic, placeScenes, type Voice } from "../video/storyboard.js";
import { findPythonWith, parseWords, wordsFile } from "../video/transcribe.js";
import {
  claimMedia,
  nameArg,
  openPage,
  pageLibraries,
  speechRate,
  type NewFile,
} from "./mediaTools.js";
import type { ToolHandlersContext } from "./tools.js";
import { okJson, recordFileChange, runTool } from "./tools.js";
import { getToolAnnotations } from "./toolDefinitions.js";
import {
  approveRun,
  dirArg,
  ffmpegTools,
  inProject,
  mediaPath,
  outputFolder,
} from "./videoTools.js";

/** Below the 60 s after which chat apps give up on a call. */
const CALL_MS = 50_000;
const BOARD_FILE = "storyboard.js";
// Without a default: a scene that names no voice must get the voice of the video
const voiceArg = z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]+)+$/);
const colourArg = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const secs = (t: number) => Math.round(t * 100) / 100;

/** Writes a text file so that undo_edit works, asking like any other edit. */
async function saveText(
  ctx: ToolHandlersContext,
  rel: string,
  content: string,
  tool: string,
): Promise<void> {
  const { security } = ctx.services;
  security.assertWriteSize(content);
  const file = await security.resolvePath(rel);
  const before = await file.fs.readFileIfExists(file.relativePath);
  if (before === content) {
    return;
  }
  const answer =
    before === undefined
      ? await ctx.permissions.requestCreatePermission(file.displayPath)
      : await ctx.permissions.requestWritePermission(file.displayPath, before, content);
  if (answer === "deny") {
    throw new IDEConnectError("USER_PERMISSION_DENIED", "Denied by the user.");
  }
  if (before === undefined) {
    await file.fs.createFileWithParentsAtomic(file.relativePath, content, []);
  } else {
    await file.fs.writeFileAtomic(file.relativePath, content, {
      expectedContentHash: contentSha256(before),
    });
  }
  recordFileChange(ctx, {
    path: file.displayPath,
    before: before ?? null,
    after: content,
    tool,
    existed: before !== undefined,
    expectedHashAfter: contentSha256(content),
  });
}

async function exists(ctx: ToolHandlersContext, rel: string): Promise<boolean> {
  const file = await ctx.services.security.resolvePath(rel);
  return (await file.fs.readFileIfExists(file.relativePath)) !== undefined;
}

const KEPT_EDIT = `${PROJECT_FILE} already exists and was left alone. Call again with replace: true to start it over (undo_edit brings it back).`;

/** Speaks all lines, each into its own file. */
async function speakLines(
  ctx: ToolHandlersContext,
  dir: string,
  tools: FfmpegTools,
  lines: Array<{ id: string; say: string; voice: string; rate: string }>,
): Promise<Map<string, Voice>> {
  const voices = new Map<string, Voice>();
  if (lines.length === 0) {
    return voices;
  }
  const python = await findPythonWith("edge_tts");
  if (!python) {
    throw new IDEConnectError(
      "OPERATION_NOT_SUPPORTED",
      'Voice-over needs Python with edge-tts. Ask the user to run: pip install edge-tts. Or leave out "say".',
    );
  }
  const characters = lines.reduce((sum, l) => sum + l.say.length, 0);
  await approveRun(
    ctx,
    "video_storyboard",
    `voice-over for ${lines.length} scenes (${characters} characters)`,
    "Sends the spoken text to Microsoft's online voice service and saves the speech in media/.",
  );
  await outputFolder(ctx, dir, "words");
  const files: Array<NewFile & { words: string }> = [];
  const discard = () =>
    Promise.all(files.flatMap((f) => [f.absolute, f.words]).map((f) => fs.rm(f, { force: true })));
  try {
    const jobs: SpokenLine[] = [];
    for (const { id, say, voice, rate } of lines) {
      const file = await claimMedia(ctx, dir, `vo-${id}`, "mp3");
      const { absolutePath: words } = await ctx.workspace.resolveAbsolute(
        inProject(dir, wordsFile(file.src)),
      );
      files.push({ ...file, words });
      jobs.push([say, file.absolute, words, voice, rate]);
    }
    await run(python, ["-X", "utf8", "-c", SPEAK_PY, JSON.stringify(jobs)], CALL_MS);
    for (const [i, { id }] of lines.entries()) {
      const words = parseWords(await fs.readFile(files[i].words, "utf8"));
      if (words.length === 0) {
        const { duration } = await probe(tools, files[i].absolute);
        words.push({ w: lines[i].say, s: 0, e: duration }); // no word times in this language
      }
      voices.set(id, { src: files[i].src, words });
    }
    return voices;
  } catch (err) {
    await discard().catch(() => undefined);
    throw err;
  }
}

const personArg = z
  .record(z.string().max(20), z.union([z.string().max(40), z.number(), z.boolean()]))
  .describe(
    'As for Person, e.g. {"skin": 4, "hair": "curly", "woman": true, "outfit": "kurta", "top": "#C2410C"}',
  );
const lookArg = z
  .strictObject({
    place: z
      .enum([
        ...["room", "office", "classroom", "city", "village", "nature", "sea", "desert"],
        ...["night", "space", "stage", "gradient", "dots", "grid", "waves", "blobs", "burst"],
      ] as [string, ...string[]])
      .optional(),
    who: z.array(z.string()).max(3).optional().describe("Names from cast; the first one speaks"),
    mood: z.number().min(-1).max(1).optional(),
    title: z.string().max(40).optional().describe("1 to 4 words on the picture"),
    small: z.string().max(60).optional(),
    emoji: z.string().max(12).optional().describe("The thing it is about"),
    picture: z.string().max(200).optional().describe("Or a file, e.g. media/hero.svg"),
    pill: z.string().max(40).optional().describe("Makes it an end card with this button"),
  })
  .describe("Draws the scene by itself: place, people, title, thing");

const PAGE_FILE = "index.html";
const STARTER_PAGE = `<!DOCTYPE html>
<meta charset="utf-8">
<body>
<script type="module">
import board from "./storyboard.js";
import * as studio from "/studio/index.js";
const { play, Backdrop, Person, Scene, Title, Text, put, pop, lerp, ease } = studio;

play(board, {
  theme: {}, // { accent, bright, ink }: the colours of this video
  scenes: {
    // Scenes that are not here draw themselves from "look" in storyboard.js.
    // Draw the important ones: id: (t, s) => Backdrop("nature", { t }) + Person({ ...board.cast.name, x: 540, y: 900, s: 1.4, t, talk: s.talk }),
  },
});
</script>
`;

export function registerStudioTools(server: McpServer, ctx: ToolHandlersContext): void {
  server.registerTool(
    "video_storyboard",
    {
      annotations: getToolAnnotations("video_storyboard"),
      description:
        "Start a new video: speaks each scene, times it to its voice and the beat (bpm), writes storyboard.js and an animatic. Load use_skill video-studio first.",
      inputSchema: {
        dir: dirArg,
        scenes: z
          .array(
            z.strictObject({
              id: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/, "lower case letters, digits and _"),
              show: z.string().min(1).max(400).describe("What the viewer sees"),
              say: z.string().max(600).optional().describe("Spoken line, about 2.5 words a second"),
              seconds: z.number().min(0.3).max(60).optional(),
              voice: voiceArg.optional(),
              look: lookArg.optional(),
            }),
          )
          .min(1)
          .max(30),
        cast: z
          .record(z.string().max(30), personArg)
          .default({})
          .describe("The people, by the names used in look.who"),
        voice: voiceArg
          .default("en-US-AndrewNeural")
          .describe("e.g. en-IN-NeerjaNeural, hi-IN-SwaraNeural"),
        speed: z.number().min(0.5).max(2).default(1),
        bpm: z.number().min(60).max(180).optional(),
        aspect: z.enum(["9:16", "16:9", "1:1"]).default("9:16"),
        accent: colourArg.default("#E23B2E"),
        replace: z.boolean().default(false),
      },
    },
    async ({ dir, scenes, cast, voice, speed, bpm, aspect, accent, replace }) =>
      runTool(ctx, "video_storyboard", inProject(dir, BOARD_FILE), async () => {
        const tools = ffmpegTools();
        if (new Set(scenes.map((s) => s.id)).size !== scenes.length) {
          throw new IDEConnectError("INVALID_ARGUMENT", "Every scene needs its own id.");
        }
        const strangers = scenes.flatMap((s) => s.look?.who ?? []).filter((name) => !cast[name]);
        if (strangers.length > 0) {
          throw new IDEConnectError("INVALID_ARGUMENT", `Not in cast: ${strangers.join(", ")}.`);
        }
        if (!replace && (await exists(ctx, inProject(dir, BOARD_FILE)))) {
          throw new IDEConnectError(
            "FILE_ALREADY_EXISTS",
            `${BOARD_FILE} already exists. Pass replace: true to start it over (undo_edit brings it back).`,
          );
        }
        await outputFolder(ctx, dir, "media");
        const voices = await speakLines(
          ctx,
          dir,
          tools,
          scenes.flatMap((s) =>
            s.say?.trim()
              ? [{ id: s.id, say: s.say, voice: s.voice ?? voice, rate: speechRate(speed) }]
              : [],
          ),
        );
        const [w, h] = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080] }[aspect];
        const fps = 30;
        const placed = placeScenes(scenes, voices, fps, bpm);
        const seconds = placed.at(-1)!.end;
        const board = {
          ...{ w, h, fps, seconds, ...(bpm && { bpm }), theme: { accent }, cast },
          scenes: placed.map(({ track: _, ...scene }) => scene),
        };
        await saveText(
          ctx,
          inProject(dir, BOARD_FILE),
          `// Written by video_storyboard. Times are seconds in the finished video.\nexport default ${JSON.stringify(board, null, 1)};\n`,
          "video_storyboard",
        );
        const page = inProject(dir, PAGE_FILE);
        const drawn = await exists(ctx, page);
        if (!drawn) {
          await saveText(ctx, page, STARTER_PAGE, "video_storyboard");
        }
        const slow = placed.filter((s) => s.end - s.start > 5).map((s) => s.id);
        const edit = animatic(placed, { w, h, fps, accent, font: "Arial Black" });
        parseProject(JSON.stringify(edit)); // never write an edit that cannot be opened
        const kept = !replace && (await exists(ctx, inProject(dir, PROJECT_FILE)));
        if (!kept) {
          await saveText(
            ctx,
            inProject(dir, PROJECT_FILE),
            `${JSON.stringify(edit, null, 2)}\n`,
            "video_storyboard",
          );
        }
        return okJson({
          seconds,
          scenes: placed.map((s) => ({ id: s.id, start: s.start, end: s.end })),
          ...(slow.length > 0 && {
            warning: `Longer than 5 s, split them: ${slow.join(", ")}. Viewers leave when a picture stays.`,
          }),
          files: [
            inProject(dir, BOARD_FILE),
            ...(drawn ? [] : [page]),
            ...(kept ? [] : [inProject(dir, PROJECT_FILE)]),
          ],
          ...(kept && { note: KEPT_EDIT, voice_tracks: edit.audio.tracks }),
          next_step: `Every scene with a "look" already draws itself in ${PAGE_FILE}. Look at it with motion_still, then draw at least the 3 most important scenes yourself in that page, as in use_skill video-studio file example.html. When all are right, record with motion_render, and in ${PROJECT_FILE} replace "clips" with [{"src": "media/<recording>.mp4"}] and "overlays" with []. Keep "audio" and "captions". Do not write a renderer, voice or mixer of your own.`,
          calls: [
            {
              tool: "motion_still",
              args: {
                dir,
                html: PAGE_FILE,
                times: placed.map((s) => secs((s.start + s.end) / 2)).slice(0, 12),
                width: w,
                height: h,
              },
            },
            { tool: "sound_generate", args: { dir, music: { style: "upbeat", seconds } } },
            {
              tool: "motion_render",
              args: { dir, html: PAGE_FILE, seconds, fps, width: w, height: h },
            },
            { tool: "video_render", args: { dir, mode: "draft" } },
          ],
        });
      }),
  );

  server.registerTool(
    "video_rough_cut",
    {
      annotations: getToolAnnotations("video_rough_cut"),
      description:
        "First edit of footage of someone talking: cuts pauses, fillers and retakes, reframes, adds captions, writes project.video.json. Needs video_transcribe.",
      inputSchema: {
        dir: dirArg,
        sources: z.array(z.string()).min(1).max(10).describe("Relative to dir, in order"),
        max_pause: z.number().min(0.15).max(3).default(0.3),
        remove: z.array(z.string().max(80)).max(40).default([]).describe("Words or phrases to cut"),
        use: z
          .array(z.string().regex(/^c\d+$/))
          .min(1)
          .max(150)
          .optional()
          .describe("Clip ids to keep, in this order"),
        accent: colourArg.default("#E23B2E"),
        keywords: z
          .array(z.string().max(40))
          .max(100)
          .default([])
          .describe("Strong words, larger in the captions"),
        logo: z
          .string()
          .optional()
          .describe("Picture with a transparent background, e.g. media/logo.png"),
        end: z
          .strictObject({ line: z.string().max(80), pill: z.string().max(60).optional() })
          .optional()
          .describe("End card: a short line, and what to do or what is offered"),
        replace: z.boolean().default(false),
      },
    },
    async ({ dir, sources, max_pause, remove, use, accent, keywords, logo, end, replace }) =>
      runTool(ctx, "video_rough_cut", inProject(dir, PROJECT_FILE), async () => {
        const tools = ffmpegTools();
        const media = new Map<string, MediaInfo>();
        const all: Array<{ id: string; src: string } & ReturnType<typeof roughCut>[number]> = [];
        const unsure: string[] = [];
        let total = 0;
        for (const src of sources) {
          const file = await mediaPath(ctx, inProject(dir, src), "video_rough_cut");
          const info = await probe(tools, file);
          if (!info.hasVideo || !info.hasAudio) {
            throw new IDEConnectError("INVALID_ARGUMENT", `${src} needs both picture and sound.`);
          }
          media.set(src, info);
          total += info.duration;
          let words: Word[];
          try {
            const text = await ctx.services.security.readTextOrBinaryMetadata(
              inProject(dir, wordsFile(src)),
            );
            words = text.kind === "text" ? parseWords(text.content) : [];
          } catch {
            throw new IDEConnectError(
              "INVALID_ARGUMENT",
              `${src} has no transcript yet: run video_transcribe on it, then call this again.`,
            );
          }
          const whole = { from: 0, to: info.duration };
          const { lufs } = await measureLoudness(tools, file, whole);
          // Quiet means quiet for this speaker; soft consonants are 15 dB below the vowels
          const below = Math.round(Math.min(-28, Math.max(-55, lufs - 22)));
          let { silences } = await findSilences(tools, file, whole, 0.05, below);
          if (silences.length === 0) {
            ({ silences } = await findSilences(tools, file, whole, 0.05)); // noisy place
          }
          const cut = roughCut(words, silences, info.duration, {
            fps: 30,
            maxPause: max_pause,
            remove,
            zoom: true,
          });
          for (const clip of cut) {
            all.push({ id: `c${String(all.length + 1).padStart(2, "0")}`, src, ...clip });
          }
          unsure.push(
            ...words
              .filter((w) => (w.p ?? 1) < 0.5)
              .map((w) => `${w.w} (${w.s} s in ${path.posix.basename(src)})`),
          );
        }
        const unknown = use?.filter((id) => !all.some((c) => c.id === id)) ?? [];
        if (unknown.length > 0) {
          throw new IDEConnectError("INVALID_ARGUMENT", `No clips ${unknown.join(", ")}.`);
        }
        const clips = use ? use.map((id) => all.find((c) => c.id === id)!) : all;
        if (clips.length === 0 || clips.length > 150) {
          throw new IDEConnectError(
            "INVALID_ARGUMENT",
            clips.length === 0
              ? "No speech is left."
              : `This makes ${clips.length} clips, and an edit holds 150. Choose the best with "use", or raise max_pause.`,
          );
        }
        const first = media.get(sources[0])!;
        const portrait = first.height! > first.width!;
        const names = Object.fromEntries(sources.map((src, i) => [`s${i + 1}`, src]));
        const nameOf = (src: string) => `s${sources.indexOf(src) + 1}`;
        if (logo) {
          await mediaPath(ctx, inProject(dir, logo), "video_rough_cut");
        }
        const spoken = clips.reduce((sum, c) => sum + c.out - c.in, 0);
        const edit = {
          version: 1,
          canvas: portrait ? { w: 1080, h: 1920, fps: 30 } : { w: 1920, h: 1080, fps: 30 },
          sources: names,
          clips: clips.map((c, i) => ({
            id: c.id,
            src: nameOf(c.src),
            in: c.in,
            out: c.out,
            // Holding still near the top of the head keeps faces out from under titles
            ...(c.zoom && { zoom: c.zoom, focus: portrait ? [0.5, 0.27] : [0.5, 0.35] }),
            ...(i > 0 && { fx: ["kick"] }),
            ...(end && i === clips.length - 1 && { hold: { d: 2.4 } }),
          })),
          overlays: [
            ...(logo
              ? [
                  { id: "logo", src: logo, at: 0, for: secs(spoken), pos: "top", width: 0.28 },
                  ...(end
                    ? [
                        {
                          id: "end-logo",
                          src: logo,
                          on: "@end",
                          for: 2.4,
                          pos: "center",
                          width: 0.7,
                        },
                      ]
                    : []),
                ]
              : []),
            ...(end
              ? [
                  {
                    ...{ id: "end-line", text: end.line, on: "@end", for: 2.4, anim: "pop" },
                    ...{ pos: logo ? "low" : "center", font: "Arial Black", size: 110 },
                  },
                  ...(end.pill
                    ? [
                        {
                          ...{ id: "end-pill", text: end.pill, on: "@end", for: 2.4, anim: "pop" },
                          ...{ pos: "bottom", pill: true, box: true, color: accent },
                          ...{ font: "Arial Black", size: 50 },
                        },
                      ]
                    : []),
                ]
              : []),
          ],
          captions: {
            maxWords: 3,
            y: portrait ? 70 : 86,
            size: 100,
            font: "Arial Black",
            style: "box",
            highlight: accent,
            keywords,
            dim: true,
            shade: true,
          },
          audio: { lufs: -14, clean: true },
        };
        const timeline = buildTimeline(parseProject(JSON.stringify(edit)), media);
        const kept = !replace && (await exists(ctx, inProject(dir, PROJECT_FILE)));
        if (!kept) {
          await saveText(
            ctx,
            inProject(dir, PROJECT_FILE),
            `${JSON.stringify(edit, null, 2)}\n`,
            "video_rough_cut",
          );
        }
        return okJson({
          written: !kept,
          ...(kept && { note: KEPT_EDIT }),
          seconds: secs(timeline.duration),
          removed_seconds: secs(total - timeline.duration),
          clips: clips.map((c, i) => `${c.id} at ${secs(timeline.clips[i].start)}: ${c.text}`),
          ...(unsure.length > 0 && { check_these_words: unsure.slice(0, 25) }),
          next_step:
            'Read the clips as a story. To drop or reorder, call again with "use" and replace: true. Fix misheard words, above all names, in words/*.json. Then add graphics to "overlays": they appear on the word in "on", which must be a word of the clips above. Copy these shapes and render a draft.',
          graphics: {
            when_things_are_listed: {
              ...{ pill: true, icon: "\u2713", text: "WEBSITES", on: "websites", for: 2.5 },
              ...{ pos: "top", anim: "pop", font: "Arial Black", color: accent },
            },
            for_the_2_to_4_strongest_words: {
              ...{ small: "YOUR BUSINESS", text: "SORTED", on: "sorted", for: 1.6 },
              ...{ pos: "top", anim: "pop", font: "Arial Black", color: accent },
            },
          },
        });
      }),
  );

  server.registerTool(
    "sound_generate",
    {
      annotations: getToolAnnotations("sound_generate"),
      description:
        "Compose copyright-free music and sound effects into media/. The beat starts at drop; a last chord rings from ending.",
      inputSchema: {
        dir: dirArg,
        music: z
          .strictObject({
            name: nameArg.default("music"),
            style: z.enum(STYLE_NAMES),
            seconds: z.number().min(2).max(180),
            bpm: z.number().min(60).max(180).optional(),
            drop: z.number().min(0).max(170).optional(),
            ending: z.number().min(1).max(180).optional(),
            tune: z.string().max(3_000).optional().describe("e.g. E5:1 F#5:.5 -:1 (note:beats)"),
          })
          .optional(),
        sfx: z.array(z.enum(SFX)).max(SFX.length).default([]),
      },
    },
    async ({ dir, music, sfx }) =>
      runTool(ctx, "sound_generate", inProject(dir, "media"), async () => {
        if (!music && sfx.length === 0) {
          throw new IDEConnectError("INVALID_ARGUMENT", "Give music, sfx or both.");
        }
        if (music?.tune) {
          try {
            parseTune(music.tune);
          } catch (err) {
            throw new IDEConnectError("INVALID_ARGUMENT", (err as Error).message);
          }
        }
        const target = inProject(dir, `media/${music?.name ?? `sfx-${sfx[0]}`}.wav`);
        if ((await ctx.permissions.requestCreatePermission(target)) === "deny") {
          throw new IDEConnectError("USER_PERMISSION_DENIED", "Denied by the user.");
        }
        const save = async (name: string, sound: Float32Array) => {
          const file = await claimMedia(ctx, dir, name, "wav");
          await fs.writeFile(file.absolute, wav(sound));
          return file.src;
        };
        const made: Record<string, unknown> = {};
        if (music) {
          const { name, ...options } = music;
          const { sound, downbeat, bpm } = makeMusic(options);
          made.music = {
            src: await save(name, sound),
            seconds: music.seconds,
            bpm,
            bar_seconds: Math.round((240 / bpm) * 1000) / 1000,
            first_downbeat: Math.round(downbeat * 1000) / 1000,
          };
        }
        if (sfx.length > 0) {
          const files: Record<string, string> = {};
          for (const name of new Set(sfx)) {
            files[name] = await save(`sfx-${name}`, makeEffect(name));
          }
          made.sfx = files;
        }
        return okJson({
          ...made,
          use: 'Music goes in audio.music with musicDb about -14: it ducks under the voice by itself. Effects go in audio.tracks with "at" and db about -12; start a whoosh 0.15 s before its cut, and a riser 1.6 s before the drop.',
        });
      }),
  );

  server.registerTool(
    "motion_still",
    {
      annotations: getToolAnnotations("motion_still"),
      description:
        "See an HTML page at chosen seconds, before motion_render. save keeps the first as a transparent PNG.",
      inputSchema: {
        dir: dirArg,
        html: z.string(),
        times: z.array(z.number().min(0).max(60)).min(1).max(12),
        width: z.number().int().min(16).max(2160).multipleOf(2).default(1080),
        height: z.number().int().min(16).max(2160).multipleOf(2).default(1920),
        save: nameArg.optional(),
      },
    },
    async ({ dir, html, times, width, height, save }) =>
      runTool(ctx, "motion_still", inProject(dir, html), async () => {
        const { browser, page, root } = await openPage(ctx, dir, html);
        const tools = ffmpegTools();
        await approveRun(
          ctx,
          "motion_still",
          `take pictures of ${inProject(dir, page)}`,
          "Opens the page in a hidden browser without internet access.",
        );
        const kept = save ? await claimMedia(ctx, dir, save, "png") : undefined;
        const work = await outputFolder(ctx, dir, ".video");
        const output = kept?.absolute ?? path.join(work, `${randomBytes(6).toString("hex")}.mp4`);
        const job: MotionJob = {
          ...{ browser, ffmpeg: tools.ffmpeg, root, libraries: pageLibraries(), html: page },
          ...{ output, width, height, fps: 10, seconds: 1 },
          times: save ? times.slice(0, 1) : times,
          transparent: Boolean(save),
        };
        let made = false;
        try {
          const problems = await renderMotion(job);
          made = true;
          const sheet = kept
            ? undefined
            : await contactSheet(
                tools,
                output,
                times.map((_, i) => i / 10),
              );
          const facts = {
            ...(kept ? { saved: kept.src } : { times, order: "left to right, top to bottom" }),
            ...(problems.length > 0 && { problems }),
          };
          return {
            content: [
              ...okJson(facts).content,
              ...(sheet
                ? [
                    {
                      type: "image" as const,
                      data: sheet.toString("base64"),
                      mimeType: "image/jpeg",
                    },
                  ]
                : []),
            ],
          };
        } finally {
          if (!kept || !made) {
            await fs.rm(output, { force: true, maxRetries: 5 }).catch(() => undefined);
          }
        }
      }),
  );
}
