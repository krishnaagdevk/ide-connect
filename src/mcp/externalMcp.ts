// Connections from IDEConnect to other MCP servers.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import {
  getDefaultEnvironment,
  StdioClientTransport,
} from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { z } from "zod";
import { IDEConnectError } from "../core/errors.js";

/** The same shape Claude Desktop, Cursor and VS Code use for "mcpServers". */
const serverSchema = z.union([
  z.object({
    command: z.string().min(1),
    args: z.array(z.string()).optional(),
    env: z.record(z.string(), z.string()).optional(),
  }),
  z.object({ url: z.url(), headers: z.record(z.string(), z.string()).optional() }),
]);
export type ExternalServer = z.infer<typeof serverSchema>;

const open = new Map<string, Promise<Client>>();

async function connect(name: string, config: ExternalServer, cwd: string): Promise<Client> {
  const client = new Client({ name: "IDEConnect", version: "1.0.0" });
  const transport =
    "url" in config
      ? new StreamableHTTPClientTransport(new URL(config.url), {
          requestInit: { headers: config.headers },
        })
      : new StdioClientTransport({
          command: config.command,
          args: config.args,
          env: { ...getDefaultEnvironment(), ...config.env },
          cwd,
          stderr: "ignore",
        });
  try {
    await client.connect(transport, { timeout: 30_000 });
    return client;
  } catch (err) {
    await client.close().catch(() => undefined);
    const why = err instanceof Error ? err.message : String(err);
    throw new IDEConnectError(
      "OPERATION_NOT_SUPPORTED",
      `Could not start MCP server "${name}": ${why}`,
    );
  }
}

/** A connected client, reused between calls until the server goes away or its settings change. */
export function externalClient(name: string, raw: unknown, cwd: string): Promise<Client> {
  const parsed = serverSchema.safeParse(raw);
  if (!parsed.success) {
    throw new IDEConnectError(
      "INVALID_ARGUMENT",
      `The settings of MCP server "${name}" need a "command" or a "url".`,
    );
  }
  const key = JSON.stringify([name, parsed.data, cwd]);
  let client = open.get(key);
  if (!client) {
    client = connect(name, parsed.data, cwd);
    open.set(key, client);
    client.then(
      (c) => (c.onclose = () => open.delete(key)),
      () => open.delete(key),
    );
  }
  return client;
}

export async function closeExternalClients(): Promise<void> {
  const clients = [...open.values()];
  open.clear();
  await Promise.allSettled(clients.map(async (c) => (await c).close()));
}
