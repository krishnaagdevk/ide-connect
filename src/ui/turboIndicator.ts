/** The chat apps own these prompts; IDEConnect can only make them rarer. */
export const CHAT_PROMPT_HELP = [
  "These buttons belong to the chat app, so Turbo Mode cannot press or hide them.",
  "Claude: choose Always allow in the prompt, once per tool.",
  "ChatGPT: choose to remember the approval in the prompt. It lasts for that conversation, so stay in one chat and do not refresh it.",
  "Gemini: choose Always allow if it is offered. Google requires a confirmation for changes, so it may ask again.",
  "While Turbo is on, IDEConnect also tells each chat to group its changes into fewer calls. Start a new chat to pick that up.",
].join("\n\n");

export interface TurboIndicator {
  text: string;
  tooltip: string;
}

/** Status bar text for Turbo. `remainingMs` is set only when an auto-off timer is running. */
export function turboIndicator(on: boolean, remainingMs?: number): TurboIndicator | undefined {
  if (!on) {
    return undefined;
  }
  if (remainingMs !== undefined && remainingMs > 0) {
    const mins = Math.max(1, Math.ceil(remainingMs / 60_000));
    return {
      text: `$(zap) Turbo ON · ${mins}m`,
      tooltip: `IDEConnect Turbo Mode: no approval prompts. Turns off automatically in ~${mins} min. Click to turn it off.`,
    };
  }
  return {
    text: "$(zap) Turbo ON",
    tooltip: "IDEConnect Turbo Mode: AI chats run without approval prompts. Click to turn it off.",
  };
}

/** Level to restore when Turbo goes off: the user's old `ask`, otherwise the default. */
export function turboOffLevel(saved: string | undefined): "ask" | "workspace-auto" {
  return saved === "ask" ? "ask" : "workspace-auto";
}

/** One-time notice for users who set up IDEConnect back when the default was "no prompts". */
export function shouldShowAutonomyNotice(s: {
  explicitlySet: boolean;
  legacyTurbo: boolean;
  completedSetup: boolean;
  alreadyHandled: boolean;
}): boolean {
  return s.completedSetup && !s.explicitlySet && !s.legacyTurbo && !s.alreadyHandled;
}
