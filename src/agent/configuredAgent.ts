import * as vscode from "vscode";
import type { AgentRunLimits } from "./agentLoop.js";
import { AGENT_SECRET_KEYS, createAgentProvider, type AgentProviderId } from "./createProvider.js";
import { contextWindowFor, DEFAULT_MODELS, explicitSetting } from "./modelInfo.js";
import type { LlmProvider } from "./types.js";

/** The model and limits chosen in the ideconnect.agent settings. Throws when its key is missing. */
export async function loadConfiguredAgent(
  secrets: vscode.SecretStorage,
): Promise<{ provider: LlmProvider; providerId: AgentProviderId; limits: AgentRunLimits }> {
  const cfg = vscode.workspace.getConfiguration("ideconnect");
  const providerId = cfg.get<AgentProviderId>("agent.provider", "gemini");
  const model = cfg.get<string>("agent.model", "") || undefined;
  const baseUrl = cfg.get<string>("agent.baseUrl", "") || undefined;
  const maxOutputTokens = cfg.get<number>("agent.maxOutputTokens", 0) || undefined;
  const apiKey = (await secrets.get(AGENT_SECRET_KEYS[providerId])) ?? "";
  if (!apiKey && providerId !== "openai-compatible") {
    throw new Error(`No API key set for ${providerId}. Run "IDEConnect: Set Agent API Key".`);
  }
  return {
    provider: createAgentProvider({
      provider: providerId,
      apiKey,
      model,
      baseUrl,
      maxOutputTokens,
    }),
    providerId,
    limits: {
      maxIterations: cfg.get<number>("agent.maxIterations", 40),
      tokenBudget: cfg.get<number>("agent.tokenBudget", 500_000),
      maxOutputTokens,
      // A size you set wins; otherwise it follows the model (Kimi's default is much smaller).
      contextWindowTokens: contextWindowFor({
        model: model ?? DEFAULT_MODELS[providerId],
        baseUrl,
        explicit: explicitSetting<number>(cfg, "agent.contextWindow"),
      }),
    },
  };
}
