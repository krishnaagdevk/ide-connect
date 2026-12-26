// "IDEConnect: Add Skill". Only the user can start this; chats have no tool for it.
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import * as vscode from "vscode";
import { buildChildEnv } from "../execution/env.js";
import { skillDescription, userSkillsFolder } from "../mcp/skillTools.js";
import { findOnPath } from "../video/ffmpeg.js";

const MAX_BYTES = 100 * 1024 * 1024;
const MAX_FILES = 5_000;
const SKIPPED = new Set([".git", "node_modules", "__pycache__"]);

export interface FoundSkill {
  name: string;
  description: string;
  folder: string;
}

/** https://github.com/owner/repo, or a link to a branch or folder in it. */
export function parseGithubUrl(
  input: string,
): { url: string; branch?: string; folder: string } | undefined {
  const m =
    /^(?:https:\/\/)?(?:www\.)?github\.com\/([\w-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([\w.-]+)((?:\/[\w. -]+)*))?\/?$/.exec(
      input.trim(),
    );
  if (!m || m[1].startsWith("-") || m[3]?.startsWith("-") || m[4]?.split("/").includes("..")) {
    return undefined;
  }
  return {
    url: `https://github.com/${m[1]}/${m[2]}.git`,
    ...(m[3] && { branch: m[3] }),
    folder: (m[4] ?? "").slice(1),
  };
}

/** Every folder with a SKILL.md, not looking inside a skill for more. */
export async function findSkills(root: string, fallbackName: string): Promise<FoundSkill[]> {
  const found: FoundSkill[] = [];
  const names = new Set<string>();
  const walk = async (folder: string, depth: number): Promise<void> => {
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    if (entries.some((e) => e.name === "SKILL.md" && e.isFile())) {
      const text = await fs.readFile(path.join(folder, "SKILL.md"), "utf8");
      const base = (folder === root ? fallbackName : path.basename(folder))
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const name = base || "skill";
      if (!names.has(name)) {
        names.add(name);
        found.push({ name, description: skillDescription(text), folder });
      }
      return;
    }
    for (const e of entries) {
      if (e.isDirectory() && !SKIPPED.has(e.name) && depth < 5) {
        await walk(path.join(folder, e.name), depth + 1);
      }
    }
  };
  await walk(root, 0);
  return found;
}

/** Copies plain files only: a link could make a chat read something outside the skill. */
export async function copySkill(from: string, to: string): Promise<void> {
  const files: string[] = [];
  let bytes = 0;
  const walk = async (rel: string): Promise<void> => {
    for (const e of await fs.readdir(path.join(from, rel), { withFileTypes: true })) {
      const at = path.join(rel, e.name);
      if (e.isDirectory() && !SKIPPED.has(e.name)) {
        await walk(at);
      } else if (e.isFile()) {
        bytes += (await fs.stat(path.join(from, at))).size;
        files.push(at);
        if (files.length > MAX_FILES || bytes > MAX_BYTES) {
          throw new Error("This skill is too large (limit: 5,000 files or 100 MB).");
        }
      }
    }
  };
  await walk("");
  // Copied aside first, so a failed copy never damages the version that is already there
  await fs.mkdir(path.dirname(to), { recursive: true });
  const fresh = await fs.mkdtemp(path.join(path.dirname(to), ".new-"));
  try {
    for (const file of files) {
      await fs.mkdir(path.dirname(path.join(fresh, file)), { recursive: true });
      await fs.copyFile(path.join(from, file), path.join(fresh, file));
    }
    await fs.rm(to, { recursive: true, force: true });
    await fs.rename(fresh, to);
  } finally {
    await fs.rm(fresh, { recursive: true, force: true });
  }
}

async function clone(source: { url: string; branch?: string }, to: string): Promise<void> {
  const git = findOnPath("git");
  if (!git) {
    throw new Error("Git is not installed. Install it, or download the skill and add its folder.");
  }
  await promisify(execFile)(
    git,
    [
      ...["-c", "core.symlinks=false", "clone", "--depth", "1", "--no-tags"],
      ...(source.branch ? ["--branch", source.branch] : []),
      ...["--", source.url, to],
    ],
    {
      cwd: path.dirname(to),
      env: { ...buildChildEnv(), GIT_TERMINAL_PROMPT: "0" },
      timeout: 5 * 60_000,
      windowsHide: true,
    },
  ).catch((err: { stderr?: string; message: string }) => {
    throw new Error(`Git could not get it: ${(err.stderr || err.message).trim().slice(-300)}`);
  });
}

async function install(root: string, fallbackName: string): Promise<void> {
  const found = await findSkills(root, fallbackName);
  if (found.length === 0) {
    throw new Error("No SKILL.md found there.");
  }
  const picked =
    found.length === 1
      ? found
      : (
          await vscode.window.showQuickPick(
            found.map((skill) => ({ label: skill.name, detail: skill.description, skill })),
            { title: "Which skills do you want to add?", canPickMany: true },
          )
        )?.map((p) => p.skill);
  if (!picked?.length) {
    return;
  }
  const folder = userSkillsFolder();
  const existing = new Set(await fs.readdir(folder).catch(() => []));
  const replaced = picked.filter((s) => existing.has(s.name)).map((s) => s.name);
  const answer = await vscode.window.showWarningMessage(
    `Add ${picked.map((s) => s.name).join(", ")} for all projects?`,
    {
      modal: true,
      detail:
        "Your chats will read and follow these instructions. Only add skills from people you trust." +
        (replaced.length > 0 ? `\n\nThis replaces your current ${replaced.join(", ")}.` : ""),
    },
    "Add",
  );
  if (answer !== "Add") {
    return;
  }
  for (const skill of picked) {
    await copySkill(skill.folder, path.join(folder, skill.name));
  }
  void vscode.window.showInformationMessage(
    `Added ${picked.map((s) => s.name).join(", ")}. Chats find it with use_skill.`,
  );
}

async function writeNew(): Promise<void> {
  const name = await vscode.window.showInputBox({
    title: "Name of the new skill",
    placeHolder: "code-review-rules",
    validateInput: (v) =>
      /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v) ? undefined : "Use small letters, numbers and dashes.",
  });
  if (!name) {
    return;
  }
  const file = path.join(userSkillsFolder(), name, "SKILL.md");
  await fs.mkdir(path.dirname(file), { recursive: true });
  // "wx": an existing skill is opened, never replaced
  await fs
    .writeFile(
      file,
      `---\nname: ${name}\ndescription: When a chat should use this, in one sentence.\n---\n\n# ${name}\n\nWrite the steps and rules the chat should follow.\n`,
      { flag: "wx" },
    )
    .catch((err: NodeJS.ErrnoException) => {
      if (err.code !== "EEXIST") {
        throw err;
      }
    });
  await vscode.window.showTextDocument(vscode.Uri.file(file));
}

export async function addSkill(): Promise<void> {
  const choice = await vscode.window.showQuickPick(
    [
      { label: "$(github) From a GitHub link", id: "github" },
      { label: "$(folder) From a folder on this computer", id: "folder" },
      { label: "$(new-file) Write a new skill", id: "new" },
      {
        label: "$(folder-opened) Open my skills folder",
        id: "open",
        detail: "To change or delete",
      },
    ],
    { title: "Add a skill for your chats" },
  );
  try {
    if (choice?.id === "new") {
      await writeNew();
    } else if (choice?.id === "open") {
      await fs.mkdir(userSkillsFolder(), { recursive: true });
      await vscode.env.openExternal(vscode.Uri.file(userSkillsFolder()));
    } else if (choice?.id === "folder") {
      const picked = await vscode.window.showOpenDialog({
        canSelectFolders: true,
        canSelectFiles: false,
        openLabel: "Add skill",
      });
      if (picked?.[0]) {
        await install(picked[0].fsPath, path.basename(picked[0].fsPath));
      }
    } else if (choice?.id === "github") {
      const link = await vscode.window.showInputBox({
        title: "GitHub link of the skill",
        placeHolder: "https://github.com/owner/repo",
        ignoreFocusOut: true,
        validateInput: (v) => (parseGithubUrl(v) ? undefined : "Paste a github.com link."),
      });
      const source = link && parseGithubUrl(link);
      if (!source) {
        return;
      }
      const temp = await fs.mkdtemp(path.join(os.tmpdir(), "ideconnect-skill-"));
      try {
        const repo = path.join(temp, "repo");
        await vscode.window.withProgress(
          { location: vscode.ProgressLocation.Notification, title: "Getting the skill..." },
          () => clone(source, repo),
        );
        const name = source.folder || source.url.replace(/\.git$/, "");
        await install(path.join(repo, source.folder), path.posix.basename(name));
      } finally {
        await fs.rm(temp, { recursive: true, force: true, maxRetries: 5 }).catch(() => undefined);
      }
    }
  } catch (err) {
    void vscode.window.showErrorMessage(`Skill not added. ${(err as Error).message}`);
  }
}
