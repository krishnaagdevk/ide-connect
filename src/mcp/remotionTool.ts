// Renders React videos with the Remotion that is installed in the user's own project.
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { IDEConnectError } from "../core/errors.js";
import { compactOutput } from "../execution/outputRedaction.js";
import { contactSheet, findBrowser, findOnPath } from "../video/ffmpeg.js";
import { claimMedia, nameArg, produce } from "./mediaTools.js";
import type { ToolHandlersContext } from "./tools.js";
import { okJson, runTool } from "./tools.js";
import { getToolAnnotations } from "./toolDefinitions.js";
import { approveRun, dirArg, ffmpegTools, inProject, outputFolder } from "./videoTools.js";

/** Below the 60 s after which chat apps give up on a call. */
const CALL_MS = 50_000;
const ENTRIES = ["tsx", "ts", "jsx", "js"].map((ext) => `src/index.${ext}`);

export function registerRemotionTool(server: McpServer, ctx: ToolHandlersContext): void {
  server.registerTool(
    "remotion_render",
    {
      annotations: getToolAnnotations("remotion_render"),
      description:
        "Use a Remotion (React) project in dir: list compositions, see frames, render a clip into media/. Load use_skill remotion-video first. May return job_id.",
      inputSchema: {
        dir: dirArg,
        mode: z.enum(["list", "frames", "render"]),
        composition: z
          .string()
          .regex(/^[A-Za-z0-9][A-Za-z0-9-]*$/)
          .optional(),
        frames: z.array(z.number().int().min(0)).min(1).max(12).optional().describe("For frames"),
        props: z.record(z.string(), z.unknown()).optional(),
        name: nameArg.optional(),
        transparent: z.boolean().default(false).describe("For overlays"),
        entry: z
          .string()
          .regex(/^[^-].*\.[jt]sx?$/)
          .optional()
          .describe("Default src/index.tsx"),
      },
    },
    async ({ dir, mode, composition, frames, props, name, transparent, entry }) =>
      runTool(ctx, "remotion_render", inProject(dir, composition ?? mode), async () => {
        const { absolutePath: root } = await ctx.workspace.resolveAbsolute(dir);
        const cli = [root, ctx.workspace.primary.root]
          .map((at) => path.join(at, "node_modules/@remotion/cli/remotion-cli.js"))
          .find((file) => existsSync(file));
        if (!cli) {
          throw new IDEConnectError(
            "OPERATION_NOT_SUPPORTED",
            `Remotion is not installed in ${dir}. use_skill remotion-video says how to set it up.`,
          );
        }
        const node = findOnPath("node");
        const browser = findBrowser();
        if (!node || !browser) {
          throw new IDEConnectError(
            "OPERATION_NOT_SUPPORTED",
            `Remotion needs ${node ? "Google Chrome or Microsoft Edge" : "Node.js on PATH"}. Ask the user to install it.`,
          );
        }
        const source = entry ?? ENTRIES.find((file) => existsSync(path.join(root, file)));
        if (!source) {
          throw new IDEConnectError("INVALID_ARGUMENT", 'No src/index.tsx found: pass "entry".');
        }
        await ctx.services.security.readTextOrBinaryMetadata(inProject(dir, source)); // same checks as any read
        if (mode !== "list" && !composition) {
          throw new IDEConnectError(
            "INVALID_ARGUMENT",
            'Give "composition"; mode list shows them.',
          );
        }
        if (mode === "frames" && !frames) {
          throw new IDEConnectError("INVALID_ARGUMENT", 'Give "frames", such as [0, 45, 90].');
        }

        const label = `remotion ${mode} ${composition ?? ""} in ${dir}`;
        await approveRun(
          ctx,
          "remotion_render",
          label,
          "Runs this project's own Remotion code on this computer, in Node.js and a hidden browser.",
        );
        const program = (command: string, output: string[], ...flags: string[]) => ({
          file: node,
          args: [
            ...[cli, command, source, ...(composition ? [composition] : []), ...output],
            // Uses the installed browser, so nothing is downloaded
            ...[`--browser-executable=${browser}`, "--chrome-mode=chrome-for-testing"],
            ...(props ? [`--props=${JSON.stringify(props)}`] : []),
            // ponytail: Remotion copies this folder for each bundle; add a setting if footage is huge
            ...(existsSync(path.join(root, "public")) ? [] : ["--public-dir=media"]),
            ...flags,
          ],
          env: { NO_COLOR: "1" },
        });
        await outputFolder(ctx, dir, "media");

        if (mode === "render") {
          const file = await claimMedia(
            ctx,
            dir,
            name ?? composition!.toLowerCase(),
            transparent ? "mov" : "mp4",
          );
          const alpha = [
            ...["--codec=prores", "--prores-profile=4444"],
            ...["--pixel-format=yuva444p10le", "--image-format=png"],
          ];
          return produce(
            ctx,
            label,
            [file],
            program(
              "render",
              [file.absolute],
              "--overwrite",
              "--log=error",
              ...(transparent ? alpha : []),
            ),
            root,
          );
        }

        const temp = path.join(
          await outputFolder(ctx, dir, ".video"),
          `remotion-${randomBytes(6).toString("hex")}`,
        );
        const clean = () =>
          fs.rm(temp, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
        const shown = [...new Set(frames)].sort((a, b) => a - b);
        let running = false;
        try {
          const outcome = await ctx.services.jobs.runWithBudget({
            owner: ctx.getChatId?.(),
            key: `remotion::${temp}`,
            command: label,
            program:
              mode === "list"
                ? program("compositions", [])
                : program(
                    "render",
                    [temp],
                    ...["--sequence", `--frames=${shown.join(",")}`],
                    ...["--scale=0.5", "--log=error"],
                  ),
            cwd: root,
            syncBudgetMs: CALL_MS,
            maxLifetimeMs: 10 * 60_000,
            onDone: () => void (running && clean()),
          });
          if (outcome.kind === "running") {
            running = true;
            return okJson({
              status: "running",
              job_id: outcome.job_id,
              next_step: `Wait for the job, then call mode ${mode} again: it is faster once bundled.`,
            });
          }
          if (!outcome.success) {
            const log = compactOutput(`${outcome.stdout}\n${outcome.stderr}`).trim();
            throw new IDEConnectError("OPERATION_NOT_SUPPORTED", `Remotion: ${log.slice(-1_500)}`);
          }
          if (mode === "list") {
            const text = compactOutput(outcome.stdout);
            return okJson({
              compositions: text.slice(text.indexOf("available:") + 10).trim(),
              columns: "id, fps, size, frames",
            });
          }
          const files = (await fs.readdir(temp))
            .filter((f) => /\d+\.(png|jpe?g)$/.test(f))
            .sort()
            .map((f) => path.join(temp, f));
          const sheet = await contactSheet(ffmpegTools(), files, shown.slice(0, files.length));
          return {
            content: [
              ...okJson({ frames: shown, order: "left to right, top to bottom" }).content,
              { type: "image", data: sheet.toString("base64"), mimeType: "image/jpeg" },
            ],
          };
        } finally {
          if (!running) {
            await clean();
          }
        }
      }),
  );
}
