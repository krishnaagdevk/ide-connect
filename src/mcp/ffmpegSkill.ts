// Runs the bundled ffmpeg-skill (MIT, bundled-skills/ffmpeg-skill) inside one video project.
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { IDEConnectError } from "../core/errors.js";
import { findPythonWith, parseWords } from "../video/transcribe.js";
import { BUNDLED_SKILLS } from "./skillTools.js";
import type { ToolHandlersContext } from "./tools.js";
import { okJson, runTool } from "./tools.js";
import { getToolAnnotations } from "./toolDefinitions.js";
import {
  approveRun,
  dirArg,
  ffmpegTools,
  inProject,
  outputFolder,
  syncBudgetMs,
} from "./videoTools.js";

const LIFETIME_MS = 2 * 60 * 60_000;
/** Only measure, so they run without asking. */
const MEASURING = new Set(["probe", "check", "cropdetect"]);
// Left out: batch (a recipe file runs any tool with any flags) and verify (a test kit)
const TOOLS = [
  ...["probe", "check", "cropdetect", "look", "scenes", "report", "waveform", "metadata"],
  ...["cut", "join", "silence", "insert", "broll", "sequence", "multicam", "sync"],
  ...["fit", "crop", "pad", "straighten", "stabilize", "deinterlace", "sphere"],
  ...["speedramp", "freeze", "reverse", "loop", "color", "denoise", "redact", "background"],
  ...["caption", "overlay", "graphics", "grid", "audio", "loudness", "export", "proxy", "render"],
];

const refuse = (message: string) => new IDEConnectError("INVALID_ARGUMENT", message);

/** Refuses what would replace files, load unknown model files, or hide paths from checkFiles. */
export function checkSkillArgs(tool: string, args: string[]): void {
  for (const arg of args) {
    // argparse also accepts shortened names: --over is --overwrite
    const flag = arg.split("=")[0];
    if (flag.length > 2 && "--overwrite".startsWith(flag)) {
      throw refuse("--overwrite is not available here: choose a new output name.");
    }
    // caption and redact have a --mode of their own; for silence it is short for --model
    const ownMode = flag === "--mode" && tool !== "silence";
    if (flag.length > 2 && "--model".startsWith(flag) && !ownMode) {
      throw refuse("--model is not available here: leave it out to use the default model.");
    }
  }
  if (tool === "render") {
    const at = args.findIndex((a) => a === "--template" || a.startsWith("--template="));
    const name = args[at]?.split("=")[1] ?? args[at + 1];
    if (at < 0 || !/^[a-z-]+$/.test(name ?? "")) {
      throw refuse(
        "render needs --template with a built-in name such as reels. For your own timeline use project.video.json and video_render.",
      );
    }
    if (args.some((a, i) => /\.json$/i.test(a) && !/^--(brand|words)$/.test(args[i - 1] ?? ""))) {
      throw refuse("Project files are not available here: use project.video.json.");
    }
  }
}

/** The skill itself refuses files outside the project. This adds the project's own secrets. */
async function checkFiles(ctx: ToolHandlersContext, dir: string, root: string, args: string[]) {
  const { security } = ctx.services;
  const candidates = new Set(
    args.flatMap((arg) =>
      [arg, ...arg.split(/[=,;|]/)].flatMap((p) => [p.trim(), p.trim().replace(/:[^:\\/]*$/, "")]),
    ),
  );
  for (const candidate of candidates) {
    const file = candidate && path.resolve(root, candidate);
    const inside = file ? path.relative(root, file) : "..";
    if (!file || inside.startsWith("..") || path.isAbsolute(inside)) {
      continue;
    }
    if (!(await fs.stat(file).catch(() => undefined))?.isFile()) {
      continue;
    }
    const { displayPath } = await security.resolvePath(inProject(dir, inside));
    const real = await security.resolveRealRelativePath(displayPath);
    if (security.assertNotHardDenied(displayPath, real).requiresReadPrompt) {
      if (
        (await ctx.permissions.requestReadPermission(displayPath, "video_skill", real)) === "deny"
      ) {
        throw new IDEConnectError("USER_PERMISSION_DENIED", "Reading this file was denied.");
      }
    }
  }
}

/** The skill wants {word, start, end}; video_transcribe writes {w, s, e}. */
async function convertWords(root: string, temp: string, args: string[]): Promise<string[]> {
  const at = args.indexOf("--words") + 1;
  if (!at || !args[at]) {
    return args;
  }
  const text = await fs.readFile(path.resolve(root, args[at]), "utf8").catch(() => "[]");
  let words: ReturnType<typeof parseWords> = [];
  try {
    words = parseWords(text);
  } catch {
    // not ours: the skill explains what is wrong with it
  }
  if (words.length === 0) {
    return args;
  }
  const file = path.join(temp, "words.json");
  const converted = words.map(({ w, s, e }) => ({ word: w, start: s, end: e }));
  await fs.writeFile(file, JSON.stringify(converted));
  return args.map((arg, i) => (i === at ? path.relative(root, file) : arg));
}

function parseReport(stdout: string): unknown {
  try {
    return JSON.parse(stdout);
  } catch {
    return stdout.slice(0, 16_000);
  }
}

export function registerFfmpegSkill(server: McpServer, ctx: ToolHandlersContext): void {
  server.registerTool(
    "video_skill",
    {
      annotations: getToolAnnotations("video_skill"),
      description:
        "Stabilize, denoise, color, sync, check, export... First load use_skill ffmpeg-skill. May return job_id.",
      inputSchema: {
        dir: dirArg,
        tool: z.string(),
        args: z
          .array(z.string().max(4_000))
          .max(100)
          .describe('e.g. ["media/a.mp4","-o","media/b.mp4"] or ["--help"]'),
      },
    },
    async ({ dir, tool, args }) =>
      runTool(ctx, "video_skill", `${tool} ${args.join(" ")}`.slice(0, 200), async () => {
        const help = args.includes("--help") || args.includes("-h");
        if (!TOOLS.includes(tool)) {
          throw refuse(`No tool "${tool}". Available: ${TOOLS.join(", ")}`);
        }
        checkSkillArgs(tool, args);
        const python = await findPythonWith("ffmpeg-skill");
        if (!python) {
          throw new IDEConnectError(
            "OPERATION_NOT_SUPPORTED",
            "ffmpeg-skill needs Python 3.10 or newer on PATH. Ask the user to install it from python.org and restart VS Code.",
          );
        }
        const { ffmpeg } = ffmpegTools();
        const { absolutePath: root } = await ctx.workspace.resolveAbsolute(dir);
        const label = `ffmpeg-skill ${tool} ${args.join(" ")}`;
        if (!help) {
          await checkFiles(ctx, dir, root, args);
          if (!MEASURING.has(tool)) {
            await approveRun(
              ctx,
              "video_skill",
              label,
              "Creates new files in media/ or renders/. Originals are not changed.",
            );
          }
        }

        const writable = [
          await outputFolder(ctx, dir, "media"),
          await outputFolder(ctx, dir, "renders"),
        ];
        // The skill always trusts the temp folder, so it gets its own instead of the system's
        const temp = await fs.mkdtemp(path.join(await outputFolder(ctx, dir, ".video"), "skill-"));
        const clean = () =>
          fs.rm(temp, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
        const outcome = await (async () => {
          const passed = help
            ? ["--help"]
            : ["--json-brief", ...(await convertWords(root, temp, args))];
          return ctx.services.jobs.runWithBudget({
            owner: ctx.getChatId?.(),
            key: `video_skill::${temp}`,
            command: label,
            program: {
              file: python,
              args: [path.join(BUNDLED_SKILLS, "ffmpeg-skill", "scripts", `${tool}.py`), ...passed],
              env: {
                PATH: [path.dirname(ffmpeg), process.env.PATH ?? ""].join(path.delimiter),
                FFMPEG_SKILL_ROOTS: root,
                _FFMPEG_SKILL_WRITE_ROOTS: JSON.stringify([writable]),
                ...{ TEMP: temp, TMP: temp, TMPDIR: temp },
                ...{ PYTHONUTF8: "1", PYTHONDONTWRITEBYTECODE: "1" },
              },
            },
            cwd: root,
            syncBudgetMs: syncBudgetMs(),
            maxLifetimeMs: LIFETIME_MS,
            onDone: () => void clean(),
          });
        })().catch(async (err: unknown) => {
          await clean();
          throw err;
        });

        if (outcome.kind === "running") {
          return okJson(outcome);
        }
        await clean();
        // check reports a failed check with exit code 1: that is an answer, not a crash
        const answered = outcome.success || (tool === "check" && outcome.stdout.trim() !== "");
        const report = parseReport(outcome.stdout);
        return okJson({
          status: answered ? "done" : "failed",
          ...(report !== "" && { report }),
          ...(!answered && { error: outcome.stderr.trim().slice(-1_500) }),
          ...(answered &&
            !help &&
            !MEASURING.has(tool) && {
              next_step: "Look at the result with video_inspect frames, or view_image for a sheet.",
            }),
        });
      }),
  );
}
