# IDEConnect Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| **HTTP 401 / Unauthorized** | Token was rotated, revoked, or missing from connector headers/URL | Re-copy the per-connection URL or complete OAuth sign-in again in the IDEConnect sidebar. |
| **Address changed** | Ephemeral quick tunnel restarted and received a new public URL | Copy the new URL from IDEConnect (`Copy new address`), or reserve a free static ngrok domain (`ideconnect.ngrok.domain`). |
| **Panel says "Reconnecting…" or "Unreachable"** | The public tunnel is down. The status now comes from a real test through the public address | Wait about two minutes: IDEConnect replaces the tunnel by itself. If it stays, the reason is shown under the status. |
| **`ERR_NGROK_727` / `ERR_NGROK_725`** | ngrok's free plan is used up for the month (20,000 requests or 1 GB) | Set `ideconnect.public.provider` to `cloudflare`, or upgrade the ngrok plan. Restarting does not help. |
| **No tools shown / 0 tools** | Wrong endpoint path, expired tunnel, or Hub window closed | Verify IDEConnect is running in VS Code, run **Test Connection**, and check `/mcp/lite`, `/mcp/core`, or `/mcp/full`. |
| **ChatGPT: "Some app settings were rejected"** | The address was entered with the token inside it, or the authentication type does not match | Use **Copy MCP Endpoint** (ends in `/mcp`, no `?access_token=`), Authentication **OAuth**, no icon, no Client ID. Paste the IDEConnect token on the sign-in page. |
| **The chat still asks for permission in Turbo Mode** | Turbo Mode turns off VS Code's prompts. Gemini, ChatGPT and Claude have their own confirmation for tools that change something, and IDEConnect cannot turn it off | **Claude:** choose **Always allow**, once per tool. **ChatGPT:** choose to remember the approval; it lasts for that conversation and is lost on refresh. **Gemini:** choose **Always allow** if offered; it may ask again. With Turbo Mode on, IDEConnect also tells the chat to group its changes into fewer calls: start a new chat to pick that up. |
| **Approval timed out** | Prompt in VS Code was unanswered for > 45 seconds | Keep VS Code visible while the AI works, and click **Allow once** before retrying. For unattended chats: use **Allow for session**, trust the check scripts, raise `ideconnect.approvalTimeoutMs`, or turn on Turbo Mode. |
| **Port busy (`EADDRINUSE`)** | Another process or stale Hub is using the configured port | Leave `ideconnect.mcp.port` at `0` (random) or stop the conflicting process. |
| **Tunnel failure** | `cloudflared` binary missing or ngrok authtoken invalid | Check `ideconnect.cloudflared.path`, run `IDEConnect: Configure ngrok Authtoken`, or switch to Localhost mode. |
| **Project mismatch (`PROJECT_REQUIRED` / `PROJECT_MISMATCH`)** | Multiple VS Code windows are open and the call omitted `project` or used the wrong slug | Call `list_projects` and pass `project: "<slug>"`, or use the project-locked `/p/<slug>/mcp` URL. |

## The chat says it has no tools, or forgets them

The chat app decides which tools the model looks at, and it can miss them. In this order:

1. Run **IDEConnect: Copy agent instructions**, pick your chat app and paste the text into its custom instructions (ChatGPT, Grok), Project (Claude) or Gem (Gemini). The model then reads it in every chat.
2. After updating IDEConnect, refresh or reconnect the connector and start a new chat. Chat apps keep the old tool list.
3. Check that the connector is switched on for this chat, in the tools menu of the message box.
4. Name it once: "Use IDEConnect to …".
