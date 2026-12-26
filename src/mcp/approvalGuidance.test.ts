import { it } from "node:test";
import assert from "node:assert/strict";
import { buildKimiPluginFiles } from "./kimiPlugin.js";
import { McpTestHarness } from "../testing/mcpHarness.js";

// VS Code decides when to ask (never, in Turbo Mode), so nothing we send may tell a chat to ask too.
const ASKS =
  /(approval is required|requires? [\w -]*approval|must (first )?confirm|(always )?confirm with the user)/i;

it("does not tell chats to ask for approval themselves", async () => {
  const files = buildKimiPluginFiles({ endpointUrl: "https://example.com/mcp" });
  for (const [name, content] of Object.entries(files)) {
    assert.doesNotMatch(content, ASKS, name);
  }
  const h = await McpTestHarness.create({ toolProfile: "full" });
  try {
    for (const tool of await h.listTools()) {
      assert.doesNotMatch(tool.description ?? "", ASKS, tool.name);
    }
  } finally {
    await h.dispose();
  }
});
