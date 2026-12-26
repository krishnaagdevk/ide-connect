import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterEach, describe, it } from "node:test";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";

const textOf = (r: McpToolCallResult) => (r.content ?? []).map((c) => c.text ?? "").join("\n");

describe("file tool robustness", () => {
  let h: McpTestHarness;
  afterEach(() => h.dispose());
  const start = async (config: Record<string, unknown> = {}) => {
    h = await McpTestHarness.create({
      toolProfile: "full",
      config: { autonomy: "unrestricted", ...config },
    });
  };
  const file = (rel: string) => path.join(h.workspaceDir, rel);
  const run = async (name: string, args: Record<string, unknown>) => {
    const res = await h.callTool(name, args);
    assert.ok(!res.isError, `${name}: ${textOf(res)}`);
    return textOf(res);
  };

  it("really repeats a move, copy or directory change instead of replaying the old answer", async () => {
    await start();
    const move = { source_path: "a.txt", destination_path: "b.txt", overwrite: true };
    fs.writeFileSync(file("a.txt"), "one");
    await run("move_file", move);
    fs.writeFileSync(file("a.txt"), "two");
    await run("move_file", move);
    assert.equal(fs.readFileSync(file("b.txt"), "utf8"), "two");

    const copy = { source_path: "b.txt", destination_path: "c.txt", overwrite: true };
    await run("copy_file", copy);
    fs.writeFileSync(file("b.txt"), "three");
    await run("copy_file", copy);
    assert.equal(fs.readFileSync(file("c.txt"), "utf8"), "three");

    await run("create_directory", { path: "d" });
    fs.rmdirSync(file("d"));
    await run("create_directory", { path: "d" });
    assert.ok(fs.existsSync(file("d")));
    // An immediate retry of the same finished call is still answered from memory.
    assert.match(await run("create_directory", { path: "d" }), /replayed/);
  });

  it("restores a deleted file's version, and undo removes it again", async () => {
    await start();
    await run("create_file", { path: "sub/x.txt", content: "v1\n" });
    const history = await run("get_file_history", { path: "sub/x.txt" });
    const id = /"(?:id|revision_id|revisionId)":\s*"([^"]+)"/.exec(history)?.[1];
    assert.ok(id, history);
    fs.rmSync(file("sub"), { recursive: true });
    await run("restore_file_version", { path: "sub/x.txt", revision_id: id });
    assert.equal(fs.readFileSync(file("sub/x.txt"), "utf8"), "v1\n");
    await run("undo_edit", {});
    assert.ok(!fs.existsSync(file("sub/x.txt")));
  });

  it("applies deny rules to every tool that reads a file, also behind a link", async () => {
    await start({ "sensitive.denyPatterns": ["private/**"] });
    fs.mkdirSync(file("private"));
    fs.writeFileSync(file("private/notes.md"), "TOP-SECRET");
    fs.symlinkSync(file("private"), file("public"), "junction");
    for (const p of ["private/notes.md", "public/notes.md"]) {
      assert.doesNotMatch(textOf(await h.callTool("read_file", { path: p })), /TOP-SECRET/);
      assert.doesNotMatch(
        textOf(await h.callTool("read_files", { paths: [{ path: p }] })),
        /TOP-SECRET/,
      );
      await h.callTool("copy_file", { source_path: p, destination_path: "copy.md" });
      assert.ok(!fs.existsSync(file("copy.md")));
    }
    const git = (...args: string[]) =>
      execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
        cwd: h.workspaceDir,
      });
    fs.mkdirSync(file("my dir"));
    fs.writeFileSync(file("my dir/.env"), "a");
    git("init", "-q");
    git("add", "-f", "private/notes.md", "my dir/.env");
    git("commit", "-qm", "x");
    fs.writeFileSync(file("private/notes.md"), "TOP-SECRET 2");
    fs.writeFileSync(file("my dir/.env"), "TOP-SECRET 3");
    for (const args of [{}, { path: "private/notes.md" }, { path: "private" }]) {
      assert.doesNotMatch(textOf(await h.callTool("git_diff", args)), /TOP-SECRET/);
    }
    assert.doesNotMatch(textOf(await h.callTool("git_show", {})), /TOP-SECRET/);
  });
});
