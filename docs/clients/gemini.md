# Connecting Gemini Web / Gems to IDEConnect

1. Start IDEConnect in VS Code with a public HTTPS tunnel.
2. In Gemini, connect your MCP integration using the `/mcp/lite` endpoint (31 tools, compact schemas) and OAuth (PKCE S256).
3. Run **IDEConnect: Copy agent instructions** -> **Gemini Gem** and paste into your Gem instructions.
4. Call `start_session` at the start of every chat.
5. Gemini's free tier allows only a few tool calls per reply. Ask for one small task per message and start a new chat for each task. If Gemini says it "cannot access" your files, its call budget ran out; send a smaller request.
6. Write with `edit_file`, `apply_patch`, `create_file` or `write_file`.
7. Gemini shows its own "Let Gemini use …?" question for tools that change files or run commands. It is separate from Turbo Mode, and IDEConnect cannot turn it off. Choose **Always allow** if Gemini offers it; some users report that Gemini does not save that choice.
