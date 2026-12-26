import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { IDEConnectError, toolErrorFromIDEConnect } from "../core/errors.js";
import { describeSchema } from "../video/project.js";
import { VIDEO_STEPS } from "./toolDefinitions.js";

/** Chats also send the listed video tools through video_run. */
const RUNNABLE = new Set([
  ...VIDEO_STEPS,
  "video_open",
  "video_inspect",
  "view_image",
  "use_skill",
]);

type Json = Record<string, unknown>;
type Handler = (request: Json, extra: unknown) => Promise<unknown>;

/** What the named tool gets. Chats send args as JSON text, as an object, or next to "tool". */
export function stepArguments({ tool: _, args, ...rest }: Json): Json {
  let given = args ?? {};
  if (typeof given === "string") {
    try {
      given = JSON.parse(given || "{}");
    } catch (err) {
      const why = err instanceof Error ? err.message : String(err);
      throw new IDEConnectError("INVALID_ARGUMENT", `"args" is not valid JSON: ${why}`);
    }
  }
  if (typeof given !== "object" || given === null || Array.isArray(given)) {
    throw new IDEConnectError("INVALID_ARGUMENT", '"args" must be a JSON object.');
  }
  return { ...rest, ...given };
}

/** Name, purpose and arguments of every tool behind video_run, for the chat that opens a video. */
export function videoStepCatalog(server: McpServer): Record<string, string> {
  const { _registeredTools: registered } = server as unknown as {
    _registeredTools: Record<string, { description?: string; inputSchema?: z.ZodType }>;
  };
  return Object.fromEntries(
    [...VIDEO_STEPS]
      .filter((name) => registered[name])
      .map((name) => {
        const { description, inputSchema } = registered[name];
        const schema: z.core.JSONSchema.BaseSchema = inputSchema
          ? z.toJSONSchema(inputSchema, { io: "input" })
          : {};
        delete schema.properties?.project;
        return [name, `${description} args: ${describeSchema(schema as never)}`];
      }),
  );
}

/**
 * Keeps the tool list short: video steps are left out and run through video_run, and nothing in it
 * repeats a default. The steps stay registered, so permissions, scopes and the log see the real
 * tool, and a chat that knows one by name can call it directly.
 */
export function addVideoGateway(server: McpServer): void {
  // The SDK has no hook for the finished list or for a call before it is checked
  const handlers = (server.server as unknown as { _requestHandlers: Map<string, Handler> })
    ._requestHandlers;
  const list = handlers.get("tools/list");
  const call = handlers.get("tools/call");
  if (!list || !call) {
    return;
  }
  handlers.set("tools/list", async (request, extra) => {
    const result = (await list(request, extra)) as { tools: Tool[] };
    // A read-only token has no video_run, so it sees the few steps it may use
    const gateway = result.tools.some((tool) => tool.name === "video_run");
    return {
      ...result,
      tools: result.tools
        .filter((tool) => !gateway || !VIDEO_STEPS.has(tool.name))
        .map(({ execution, ...tool }) => {
          const { $schema: _, ...inputSchema } = tool.inputSchema;
          return {
            ...tool,
            inputSchema,
            ...(execution?.taskSupport !== "forbidden" && execution && { execution }),
          };
        }),
    };
  });
  handlers.set("tools/call", async (request, extra) => {
    const params = request.params as { name: string; arguments?: Json };
    const step = params.arguments?.tool;
    if (params.name !== "video_run" || typeof step !== "string" || !RUNNABLE.has(step)) {
      return call(request, extra);
    }
    try {
      const args = stepArguments(params.arguments!);
      return await call({ ...request, params: { ...params, name: step, arguments: args } }, extra);
    } catch (err) {
      if (err instanceof IDEConnectError) {
        return toolErrorFromIDEConnect(err);
      }
      throw err;
    }
  });
}
