export type AgentTemplateClient = "claude" | "gemini" | "chatgpt" | "grok" | "kimi";

export interface AgentTemplate {
  id: AgentTemplateClient;
  label: string;
  pasteWhere: string;
  instructions: string;
}

// ChatGPT takes 1,500 characters at most.
const CORE_LOOP = [
  "The IDEConnect connector gives you my computer: project files, code, terminal, git and video editing.",
  "Use it on your own in every message about my code, project, files or videos, even if I do not name it. If you do not see its tools, search your tools for IDEConnect. Never say you cannot reach my files, run code or edit video before you tried a call. Make changes yourself instead of giving me code to paste.",
  "Video, captions, voice-over, music, pictures: call `video_open` first.",
  "Code:",
  "1. Call `start_session` first.",
  "2. Save a short plan with `update_project_context` (currentObjective, activeTask, todos); send todos_done as items finish.",
  "3. `create_checkpoint` before multi-file edits.",
  "4. Read before editing, in batches (`read_files`). Small diffs with `edit_file` or `apply_patch`.",
  "5. `run_checks` after edits. Fix failures (at most 3 attempts, then ask).",
  "6. If you get a `job_id`, poll with `wait_for_process_output` instead of rerunning.",
  "7. Never retry a denied approval; explain and ask how to proceed.",
  "8. Before finishing or running out of quota, save what is done and what is next with `update_project_context`.",
  "9. Report only verified changes and note anything unverified.",
].join("\n");

const HANDOFF_NOTE =
  "When splitting work across clients (e.g., planning/review here, mechanical edits elsewhere), save decisions and next steps via `update_project_context` so the next chat resumes cleanly.";

export const AGENT_TEMPLATES: Record<AgentTemplateClient, AgentTemplate> = {
  claude: {
    id: "claude",
    label: "Claude Project",
    pasteWhere: "your Claude Project's custom instructions",
    instructions: `${CORE_LOOP}\n\n${HANDOFF_NOTE}`,
  },
  gemini: {
    id: "gemini",
    label: "Gemini Gem",
    pasteWhere: "your Gemini Gem instructions",
    instructions: `${CORE_LOOP}\nKeep tool calls minimal and batched to preserve free-tier quota.\n${HANDOFF_NOTE}`,
  },
  chatgpt: {
    id: "chatgpt",
    label: "ChatGPT",
    pasteWhere: "ChatGPT custom instructions",
    instructions: `${CORE_LOOP}\n\n${HANDOFF_NOTE}`,
  },
  grok: {
    id: "grok",
    label: "Grok",
    pasteWhere: "Grok custom instructions",
    instructions: `${CORE_LOOP}\nKeep responses concise and batch file reads.\n${HANDOFF_NOTE}`,
  },
  kimi: {
    id: "kimi",
    label: "Kimi",
    pasteWhere: "Kimi system prompt / instructions",
    instructions: `${CORE_LOOP}\nBatch reads and poll jobs rather than rerunning.\n${HANDOFF_NOTE}`,
  },
};

export function listAgentTemplates(): AgentTemplate[] {
  return Object.values(AGENT_TEMPLATES);
}
