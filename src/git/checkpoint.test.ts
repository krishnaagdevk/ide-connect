import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";
import { IDEConnectError } from "../core/errors.js";
import { createCheckpoint, listCheckpoints, restoreCheckpoint } from "./checkpoint.js";

const execFileAsync = promisify(execFile);

async function git(cwd: string, ...args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, { cwd, windowsHide: true });
  return stdout.trim();
}

test("LB-P2-T04: non-git folder throws NOT_A_GIT_REPO", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-nongit-"));
  try {
    await assert.rejects(
      () => createCheckpoint(dir, "test"),
      (err: unknown) => err instanceof IDEConnectError && err.code === "NOT_A_GIT_REPO",
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("LB-P2-T04: checkpoint captures untracked files, preserves staged changes, excludes .env, and restore removes new files", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-ckpt-"));
  try {
    await git(dir, "init");
    await git(dir, "config", "user.email", "test@example.com");
    await git(dir, "config", "user.name", "Test User");

    await fs.writeFile(path.join(dir, "a.txt"), "v1\n");
    await git(dir, "add", "a.txt");
    await git(dir, "commit", "-m", "init");

    // Stage a change to a.txt, create untracked b.txt and sensitive .env
    await fs.writeFile(path.join(dir, "a.txt"), "staged\n");
    await git(dir, "add", "a.txt");
    await fs.writeFile(path.join(dir, "b.txt"), "untracked\n");
    await fs.writeFile(path.join(dir, ".env"), "SECRET=123\n");

    const ckpt = await createCheckpoint(dir, "before-edits");
    assert.ok(ckpt.excludedSensitive?.includes(".env"));

    // User's staged diff must still be intact
    const staged = await git(dir, "diff", "--cached", "--name-only");
    assert.equal(staged, "a.txt");

    // Now edit a.txt, delete b.txt, and create c.txt
    await fs.writeFile(path.join(dir, "a.txt"), "broken\n");
    await fs.unlink(path.join(dir, "b.txt"));
    await fs.writeFile(path.join(dir, "c.txt"), "extra-new-file\n");

    const listed = await listCheckpoints(dir);
    assert.ok(listed.some((c) => c.id === ckpt.id));

    await restoreCheckpoint(dir, ckpt.id);

    assert.equal(
      (await fs.readFile(path.join(dir, "a.txt"), "utf8")).replace(/\r\n/g, "\n"),
      "staged\n",
    );
    assert.equal(
      (await fs.readFile(path.join(dir, "b.txt"), "utf8")).replace(/\r\n/g, "\n"),
      "untracked\n",
    );
    // New file created after checkpoint was removed
    await assert.rejects(() => fs.access(path.join(dir, "c.txt")));
    // Sensitive file was never deleted or overwritten
    assert.equal(await fs.readFile(path.join(dir, ".env"), "utf8"), "SECRET=123\n");
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("checkpoints never copy secrets or large untracked files into .git, and restore keeps them", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "lb-ckpt-big-"));
  try {
    await git(dir, "init");
    await git(dir, "config", "core.autocrlf", "false");
    await git(dir, "config", "user.email", "test@example.com");
    await git(dir, "config", "user.name", "Test User");
    await fs.writeFile(path.join(dir, "a.txt"), "v1\n");
    await fs.writeFile(path.join(dir, ".env"), "SECRET=123\n");
    const video = path.join(dir, "take [1].mp4");
    await fs.writeFile(video, Buffer.alloc(11 * 1024 * 1024, 7));

    const ckpt = await createCheckpoint(dir, "with-media");
    assert.deepEqual(ckpt.skippedLarge, ["take [1].mp4"]);
    assert.equal(await git(dir, "ls-tree", "--name-only", ckpt.commit), "a.txt");
    const secretBlob = await git(dir, "hash-object", ".env");
    await assert.rejects(git(dir, "cat-file", "-e", secretBlob));

    await fs.writeFile(path.join(dir, "a.txt"), "v2\n");
    await restoreCheckpoint(dir, ckpt.id);
    assert.equal(await fs.readFile(path.join(dir, "a.txt"), "utf8"), "v1\n");
    assert.equal((await fs.stat(video)).size, 11 * 1024 * 1024);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});
