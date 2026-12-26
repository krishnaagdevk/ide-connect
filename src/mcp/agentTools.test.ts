import { afterEach, it } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as http from "node:http";
import type { AddressInfo } from "node:net";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { McpTestHarness, type McpToolCallResult } from "../testing/mcpHarness.js";
import { closeExternalClients } from "./externalMcp.js";

let h: McpTestHarness;
let model: http.Server | undefined;
afterEach(async () => {
  await closeExternalClients();
  model?.closeAllConnections();
  model?.close();
  model = undefined;
  await h.dispose();
});

const text = (r: McpToolCallResult) => (r.content ?? []).map((c) => c.text ?? "").join("\n");

/** A model that answers each request with the next scripted message. */
async function fakeModel(replies: object[]) {
  const requests: Array<{ tools?: Array<{ function: { name: string } }>; messages: unknown[] }> =
    [];
  model = http.createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      requests.push(JSON.parse(body));
      const delta = replies[requests.length - 1] ?? { content: "nothing left" };
      const finish_reason = "tool_calls" in delta ? "tool_calls" : "stop";
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\ndata: [DONE]\n\n`,
      );
    });
  });
  await new Promise<void>((done) => model!.listen(0, "127.0.0.1", done));
  return {
    requests,
    config: {
      "agent.provider": "openai-compatible",
      "agent.baseUrl": `http://127.0.0.1:${(model.address() as AddressInfo).port}/v1`,
    },
  };
}
const call = (name: string, args: object) => ({
  tool_calls: [
    { index: 0, id: "c1", type: "function", function: { name, arguments: JSON.stringify(args) } },
  ],
});

it("lists and calls the tools of a server the user added", async () => {
  const sdk = (file: string) =>
    pathToFileURL(path.resolve("node_modules/@modelcontextprotocol/sdk/dist/esm", file)).href;
  const script = `
    import { McpServer } from "${sdk("server/mcp.js")}";
    import { StdioServerTransport } from "${sdk("server/stdio.js")}";
    const s = new McpServer({ name: "demo", version: "1" });
    s.registerTool("where", { description: "Folder", inputSchema: {} }, async () => ({
      content: [{ type: "text", text: "cwd=" + process.cwd() + " mark=" + process.env.MARK + " secret=" + process.env.IDE_TEST_SECRET }],
    }));
    s.registerTool("fail", { inputSchema: {} }, async () => ({ isError: true, content: [{ type: "text", text: "broke" }] }));
    await s.connect(new StdioServerTransport());`;
  process.env.IDE_TEST_SECRET = "leaked";
  h = await McpTestHarness.create({
    config: {
      mcpServers: {
        demo: {
          command: process.execPath,
          args: ["--input-type=module", "-e", script],
          env: { MARK: "yes" },
        },
        broken: { command: "ideconnect-no-such-program" },
      },
    },
  });
  assert.match(text(await h.callTool("use_mcp_server", {})), /demo/);
  assert.match(text(await h.callTool("use_mcp_server", { server: "demo" })), /"where"/);

  h.scriptPrompts("Deny");
  const denied = await h.callTool("use_mcp_server", {
    server: "demo",
    tool: "where",
    arguments: { denied: true },
  });
  assert.equal(denied.isError, true);
  h.scriptPrompts("Allow");
  const out = text(await h.callTool("use_mcp_server", { server: "demo", tool: "where" }));
  assert.match(out, /mark=yes/);
  assert.match(out, /workspace/);
  assert.match(out, /secret=undefined/, "our own environment is not handed over");

  h.scriptPrompts("Allow");
  const failed = await h.callTool("use_mcp_server", { server: "demo", tool: "fail" });
  assert.equal(failed.isError, true);
  assert.match(text(failed), /broke/);
  assert.match(text(await h.callTool("use_mcp_server", { server: "broken" })), /Could not start/);
  assert.match(text(await h.callTool("use_mcp_server", { server: "constructor" })), /No MCP/);
});

it("runs a helper that reads the project and reports back", async () => {
  const { requests, config } = await fakeModel([
    call("read_file", { path: "a.txt" }),
    { content: "a.txt says hello" },
  ]);
  h = await McpTestHarness.create({ config: { ...config, autonomy: "unrestricted" } });
  fs.writeFileSync(path.join(h.workspaceDir, "a.txt"), "hello from the project\n");
  const out = text(await h.callTool("delegate_task", { task: "What does a.txt say?" }));
  assert.match(out, /"status": ?"done"/);
  assert.match(out, /a\.txt says hello/);
  assert.match(JSON.stringify(requests[1].messages), /hello from the project/);
  const tools = requests[0].tools!.map((t) => t.function.name);
  assert.ok(!tools.includes("write_file"), "research cannot write");
  assert.ok(!tools.includes("delegate_task"), "no helpers of helpers");
});

it("lets an editing helper write, and keeps the user in charge of starting one", async () => {
  const { requests, config } = await fakeModel([
    call("create_file", { path: "b.md", content: "made by the helper\n" }),
    { content: "Created b.md" },
  ]);
  h = await McpTestHarness.create({ config });
  h.scriptPrompts("Deny");
  const denied = await h.callTool("delegate_task", { task: "Create c.md", mode: "edit" });
  assert.equal(denied.isError, true);
  assert.equal(requests.length, 0, "nothing was sent before approval");

  h.scriptPrompts("Allow", "Allow");
  const out = text(await h.callTool("delegate_task", { task: "Create b.md", mode: "edit" }));
  assert.match(out, /Created b\.md/);
  assert.equal(fs.readFileSync(path.join(h.workspaceDir, "b.md"), "utf8"), "made by the helper\n");
  assert.equal((await h.callTool("delegate_task", { id: "nope" })).isError, true);
});

it("keeps web_fetch and http_request away from this machine's own services", async () => {
  h = await McpTestHarness.create({ toolProfile: "full", config: { autonomy: "unrestricted" } });
  const page = await h.callTool("web_fetch", { url: `http://127.0.0.1:${h.port}/health` });
  assert.equal(page.isError, true);
  const own = await h.callTool("http_request", { url: `http://127.0.0.1:${h.port}/health` });
  assert.equal(own.isError, true, text(own));
});
