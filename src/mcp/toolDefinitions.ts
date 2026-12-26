export type ToolProfile = "lite" | "core" | "full";

export interface McpToolAnnotations {
  title?: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
}

export interface McpToolDefinition {
  name: string;
  title: string;
  category: string;
  description: string;
  annotations: McpToolAnnotations;
}

const READ_ONLY_CLOSED: McpToolAnnotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

/** Canonical MCP tool list — keep in sync with registerMcpTools / registerExecutionTools / registerLspTools. */
export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: "web_fetch",
    title: "Read a web page",
    category: "Agent",
    description: "Read a public web page or text file as Markdown.",
    annotations: {
      title: "Read a web page",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "web_search",
    title: "Search the web",
    category: "Agent",
    description: "Search the web through Exa. No key needed.",
    annotations: {
      title: "Search the web",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "use_mcp_server",
    title: "Use another MCP server",
    category: "Agent",
    description: "List and call the tools of MCP servers you added in settings.",
    annotations: {
      title: "Use another MCP server",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "delegate_task",
    title: "Give a task to a helper",
    category: "Agent",
    description: "Hand a task to a helper agent that works on its own and reports back.",
    annotations: {
      title: "Give a task to a helper",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "start_session",
    title: "Start session",
    category: "Context",
    description: "One-call session bootstrap: project, git, context, checks, checkpoint, rules.",
    annotations: READ_ONLY_CLOSED,
  },
  {
    name: "read_file",
    title: "Read file",
    category: "Workspace",
    description: "Read workspace files (sensitive paths prompt when approval is required).",
    annotations: { ...READ_ONLY_CLOSED, title: "Read file" },
  },
  {
    name: "read_files",
    title: "Read multiple files",
    category: "Workspace",
    description: "Batch-read multiple workspace files in one round-trip within a token budget.",
    annotations: { ...READ_ONLY_CLOSED, title: "Read multiple files" },
  },
  {
    name: "search_file",
    title: "Search files",
    category: "Workspace",
    description: "Search the workspace (sensitive scoped search may prompt).",
    annotations: { ...READ_ONLY_CLOSED, title: "Search files" },
  },
  {
    name: "write_file",
    title: "Write file",
    category: "Workspace",
    description: "Modify existing files (full overwrite).",
    annotations: {
      title: "Write file",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "edit_file",
    title: "Edit file (surgical)",
    category: "Workspace",
    description: "Replace exact text blocks in an existing file.",
    annotations: {
      title: "Edit file (surgical)",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "apply_patch",
    title: "Apply multi-file patch",
    category: "Workspace",
    description: "Apply a structured Begin/End Patch across one or more files (including moves).",
    annotations: {
      title: "Apply multi-file patch",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "undo_edit",
    title: "Undo last edit",
    category: "Workspace",
    description: "Revert the most recent file or directory modification made by IDEConnect.",
    annotations: {
      title: "Undo last edit",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "redo_edit",
    title: "Redo last undone edit",
    category: "Workspace",
    description: "Re-apply the most recently undone IDEConnect edit.",
    annotations: {
      title: "Redo last undone edit",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "glob_files",
    title: "Find files (glob)",
    category: "Workspace",
    description: "Discover workspace files matching a glob pattern.",
    annotations: { ...READ_ONLY_CLOSED, title: "Find files (glob)" },
  },
  {
    name: "list_directory",
    title: "List directory",
    category: "Workspace",
    description: "List files and subdirectories in a workspace folder.",
    annotations: { ...READ_ONLY_CLOSED, title: "List directory" },
  },
  {
    name: "move_file",
    title: "Move or rename file",
    category: "Workspace",
    description: "Move or rename a file (supports binary files).",
    annotations: {
      title: "Move or rename file",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "copy_file",
    title: "Copy file",
    category: "Workspace",
    description: "Copy a file to a new path (supports binary files).",
    annotations: {
      title: "Copy file",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "create_file",
    title: "Create file",
    category: "Workspace",
    description: "Create new files.",
    annotations: {
      title: "Create file",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "delete_file",
    title: "Delete file",
    category: "Workspace",
    description: "Delete files.",
    annotations: {
      title: "Delete file",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "create_directory",
    title: "Create directory",
    category: "Workspace",
    description: "Create folders.",
    annotations: {
      title: "Create directory",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "delete_directory",
    title: "Delete directory",
    category: "Workspace",
    description: "Delete folders and contents.",
    annotations: {
      title: "Delete directory",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "git_status",
    title: "Git status",
    category: "Git",
    description: "Read git status.",
    annotations: { ...READ_ONLY_CLOSED, title: "Git status" },
  },
  {
    name: "git_branch",
    title: "Git branch",
    category: "Git",
    description: "List or describe branches.",
    annotations: { ...READ_ONLY_CLOSED, title: "Git branch" },
  },
  {
    name: "git_diff",
    title: "Git diff",
    category: "Git",
    description: "Read git diffs (sensitive paths may prompt).",
    annotations: { ...READ_ONLY_CLOSED, title: "Git diff" },
  },
  {
    name: "git_log",
    title: "Git log",
    category: "Git",
    description: "Read commit history.",
    annotations: { ...READ_ONLY_CLOSED, title: "Git log" },
  },
  {
    name: "git_show",
    title: "Git show",
    category: "Git",
    description: "Show a commit.",
    annotations: { ...READ_ONLY_CLOSED, title: "Git show" },
  },
  {
    name: "git_staged_diff",
    title: "Git staged diff",
    category: "Git",
    description: "Diff staged changes (sensitive paths may prompt).",
    annotations: { ...READ_ONLY_CLOSED, title: "Git staged diff" },
  },
  {
    name: "git_blame",
    title: "Git blame",
    category: "Git",
    description: "Show line-by-line commit and author blame for a workspace file.",
    annotations: { ...READ_ONLY_CLOSED, title: "Git blame" },
  },
  {
    name: "run_command",
    title: "Run command",
    category: "Execution",
    description: "Run a shell command in the workspace.",
    annotations: {
      title: "Run command",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "start_process",
    title: "Start process",
    category: "Execution",
    description: "Start a long-running process.",
    annotations: {
      title: "Start process",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "read_process_output",
    title: "Read process output",
    category: "Execution",
    description: "Read output from a managed process.",
    annotations: { ...READ_ONLY_CLOSED, title: "Read process output" },
  },
  {
    name: "wait_for_process_output",
    title: "Wait for process output",
    category: "Execution",
    description: "Wait until a managed process outputs a matching pattern or exits.",
    annotations: { ...READ_ONLY_CLOSED, title: "Wait for process output" },
  },
  {
    name: "wait_for_local_server",
    title: "Wait for local server",
    category: "Execution",
    description: "Poll a localhost URL until it responds or times out.",
    annotations: { ...READ_ONLY_CLOSED, title: "Wait for local server" },
  },
  {
    name: "send_process_input",
    title: "Send process input",
    category: "Execution",
    description: "Send stdin to a managed process.",
    annotations: {
      title: "Send process input",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "stop_process",
    title: "Stop process",
    category: "Execution",
    description: "Stop a managed process.",
    annotations: {
      title: "Stop process",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "list_processes",
    title: "List processes",
    category: "Execution",
    description: "List managed processes.",
    annotations: { ...READ_ONLY_CLOSED, title: "List processes" },
  },
  {
    name: "read_terminal",
    title: "Read terminal",
    category: "Execution",
    description: "Read integrated terminal output.",
    annotations: { ...READ_ONLY_CLOSED, title: "Read terminal" },
  },
  {
    name: "get_diagnostics",
    title: "Get diagnostics",
    category: "Execution",
    description: "Read VS Code problems/diagnostics.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get diagnostics" },
  },
  {
    name: "lsp_document_symbols",
    title: "LSP document symbols",
    category: "Workspace",
    description: "List functions, classes, and symbols in a file.",
    annotations: { ...READ_ONLY_CLOSED, title: "LSP document symbols" },
  },
  {
    name: "lsp_go_to_definition",
    title: "LSP go to definition",
    category: "Workspace",
    description: "Find symbol definitions via VS Code language servers.",
    annotations: { ...READ_ONLY_CLOSED, title: "LSP go to definition" },
  },
  {
    name: "lsp_find_references",
    title: "LSP find references",
    category: "Workspace",
    description: "Find symbol references via VS Code language servers.",
    annotations: { ...READ_ONLY_CLOSED, title: "LSP find references" },
  },
  {
    name: "lsp_hover",
    title: "LSP hover info",
    category: "Workspace",
    description: "Get symbol type signature and docs via VS Code language servers.",
    annotations: { ...READ_ONLY_CLOSED, title: "LSP hover info" },
  },
  {
    name: "lsp_workspace_symbols",
    title: "LSP workspace symbols",
    category: "Workspace",
    description: "Search symbols across the workspace via VS Code language servers.",
    annotations: { ...READ_ONLY_CLOSED, title: "LSP workspace symbols" },
  },
  {
    name: "lsp_rename",
    title: "LSP rename symbol",
    category: "Workspace",
    description: "Semantically rename a symbol across the workspace via VS Code language servers.",
    annotations: {
      title: "LSP rename symbol",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "format_file",
    title: "Format file",
    category: "Workspace",
    description: "Format a workspace file using VS Code's configured formatter.",
    annotations: {
      title: "Format file",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "get_repo_map",
    title: "Get repository symbol map",
    category: "Workspace",
    description: "Return a compact, budgeted symbol map across key workspace files.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get repository symbol map" },
  },
  {
    name: "run_tests",
    title: "Run tests",
    category: "Execution",
    description: "Run project tests via detected test command.",
    annotations: {
      title: "Run tests",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "list_local_servers",
    title: "List local servers",
    category: "Execution",
    description: "Detect local dev servers.",
    annotations: { ...READ_ONLY_CLOSED, title: "List local servers" },
  },
  {
    name: "http_request",
    title: "HTTP request (localhost)",
    category: "Execution",
    description: "HTTP requests to localhost only.",
    annotations: {
      title: "HTTP request (localhost)",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "get_environment",
    title: "Get environment",
    category: "Execution",
    description: "Environment and tooling info.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get environment" },
  },
  {
    name: "get_project_context",
    title: "Get project context",
    category: "Context",
    description: "Read shared project context.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get project context" },
  },
  {
    name: "update_project_context",
    title: "Update project context",
    category: "Context",
    description:
      "Update project context: currentObjective = goal, activeTask = current step, todos, todos_done = finished items (exact text).",
    annotations: {
      title: "Update project context",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "add_project_decision",
    title: "Add project decision",
    category: "Context",
    description: "Record an architectural or implementation decision in shared project context.",
    annotations: {
      title: "Add project decision",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "get_workspace_info",
    title: "Get workspace info",
    category: "Workspace",
    description: "Workspace roots and layout.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get workspace info" },
  },
  {
    name: "list_projects",
    title: "List open projects",
    category: "Workspace",
    description: "List open VS Code / Antigravity projects registered with the IDEConnect Hub.",
    annotations: { ...READ_ONLY_CLOSED, title: "List open projects" },
  },
  {
    name: "get_active_editor",
    title: "Get active editor",
    category: "Workspace",
    description: "Active editor file and selection.",
    annotations: { ...READ_ONLY_CLOSED, title: "Get active editor" },
  },
  {
    name: "get_file_history",
    title: "Get file AI edit history",
    category: "History",
    description: "Read per-file AI edit history metadata (revisions, stats, timestamps).",
    annotations: { ...READ_ONLY_CLOSED, title: "Get file AI edit history" },
  },
  {
    name: "restore_file_version",
    title: "Restore file version",
    category: "History",
    description: "Restore a file to a previous AI history revision.",
    annotations: {
      title: "Restore file version",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "insert_lines",
    title: "Insert lines",
    category: "Files",
    description: "Insert lines after a 0-based line number in an existing file.",
    annotations: {
      title: "Insert lines",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "replace_range",
    title: "Replace line range",
    category: "Files",
    description: "Replace an inclusive 1-based line range in an existing file.",
    annotations: {
      title: "Replace line range",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "replace_symbol",
    title: "Replace symbol",
    category: "LSP",
    description: "Replace a named symbol in a file using VS Code document symbols.",
    annotations: {
      title: "Replace symbol",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "run_checks",
    title: "Run project checks",
    category: "Execution",
    description: "Run detected typecheck, lint, build, and test checks with structured failures.",
    annotations: {
      title: "Run project checks",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "apply_and_verify",
    title: "Apply edits and verify",
    category: "Files",
    description: "Apply surgical edits to a file and immediately run selected project checks.",
    annotations: {
      title: "Apply edits and verify",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "create_checkpoint",
    title: "Create git checkpoint",
    category: "Git",
    description: "Create a non-destructive git checkpoint before making changes.",
    annotations: {
      title: "Create git checkpoint",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "list_checkpoints",
    title: "List git checkpoints",
    category: "Git",
    description: "List recent saved git checkpoints.",
    annotations: {
      title: "List git checkpoints",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "restore_checkpoint",
    title: "Restore git checkpoint",
    category: "Git",
    description: "Restore working tree and index to a saved git checkpoint.",
    annotations: {
      title: "Restore git checkpoint",
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "use_skill",
    title: "Use a skill",
    category: "Context",
    description:
      "List and load skills (built-in, the user's own, the project's) and custom commands.",
    annotations: { ...READ_ONLY_CLOSED, title: "Use a skill" },
  },
  {
    name: "view_image",
    title: "View image",
    category: "Workspace",
    description: "Show an image file to the chat (large images are reduced).",
    annotations: { ...READ_ONLY_CLOSED, title: "View image" },
  },
  {
    name: "video_open",
    title: "Open video project",
    category: "Video",
    description: "Video editing guide, current edit, media files and renders.",
    annotations: { ...READ_ONLY_CLOSED, title: "Open video project" },
  },
  {
    name: "video_inspect",
    title: "Inspect media",
    category: "Video",
    description: "Length, cut times, silences, loudness or frames of a media file.",
    annotations: { ...READ_ONLY_CLOSED, title: "Inspect media" },
  },
  {
    name: "video_transcribe",
    title: "Transcribe speech",
    category: "Video",
    description: "Local speech recognition with word times for captions.",
    annotations: {
      title: "Transcribe speech",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "video_run",
    title: "Run a video, picture or sound step",
    category: "Video",
    description:
      "Runs the video, picture, voice-over and music tools below. Always offered; the others are explained by `video_open`.",
    annotations: {
      title: "Run a video, picture or sound step",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "video_render",
    title: "Render video",
    category: "Video",
    description: "Render project.video.json to a new MP4 with FFmpeg.",
    annotations: {
      title: "Render video",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "video_validate",
    title: "Check video project",
    category: "Video",
    description: "Check project.video.json without rendering.",
    annotations: {
      title: "Check video project",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "media_add",
    title: "Add media file",
    category: "Video",
    description:
      "Save an image, video or sound from a public URL, base64 data or chat-made pictures in Downloads.",
    annotations: {
      title: "Add media file",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "media_watch_downloads",
    title: "Wait for downloaded pictures or clips",
    category: "Video",
    description:
      "Wait for chat-made pictures or video clips in Downloads and copy them into media/.",
    annotations: {
      title: "Wait for downloaded pictures or clips",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "image_generate",
    title: "Generate picture",
    category: "Video",
    description: "Generate a picture into media/ with a free service, without a key.",
    annotations: {
      title: "Generate picture",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "media_search",
    title: "Find free media",
    category: "Video",
    description: "Search Openverse for free sound effects, music and images.",
    annotations: {
      title: "Find free media",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "media_transform",
    title: "Crop, split or resize",
    category: "Video",
    description: "Save a cropped, split or resized copy of an image or video.",
    annotations: {
      title: "Crop, split or resize",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "tts_generate",
    title: "Generate voice-over",
    category: "Video",
    description: "Text to speech with word times for captions.",
    annotations: {
      title: "Generate voice-over",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "motion_render",
    title: "Record HTML animation",
    category: "Video",
    description: "Record an animated HTML page as a video clip, optionally transparent.",
    annotations: {
      title: "Record HTML animation",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "remotion_render",
    title: "Render with Remotion",
    category: "Video",
    description: "List, preview or render the compositions of a Remotion (React) project.",
    annotations: {
      title: "Render with Remotion",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "video_storyboard",
    title: "Storyboard a video",
    category: "Video",
    description: "Speak and time a list of scenes, and write an animatic edit.",
    annotations: {
      title: "Storyboard a video",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
  {
    name: "video_rough_cut",
    title: "Rough cut speech",
    category: "Video",
    description: "Cut pauses, fillers and retakes from talking footage into an edit.",
    annotations: {
      title: "Rough cut speech",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "sound_generate",
    title: "Compose music and effects",
    category: "Video",
    description: "Compose original music and sound effects into media/.",
    annotations: {
      title: "Compose music and effects",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "motion_still",
    title: "Preview HTML animation",
    category: "Video",
    description: "Pictures of an animated page at chosen seconds.",
    annotations: {
      title: "Preview HTML animation",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "video_skill",
    title: "Run ffmpeg-skill",
    category: "Video",
    description:
      "One finishing step from ffmpeg-skill: stabilise, denoise, colour, sync, platform export, checks.",
    annotations: {
      title: "Run ffmpeg-skill",
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
];

const TOOL_ANNOTATIONS_BY_NAME = new Map<string, McpToolAnnotations>(
  MCP_TOOL_DEFINITIONS.map((tool) => [tool.name, tool.annotations]),
);

export function getToolAnnotations(toolName: string): McpToolAnnotations {
  const found = TOOL_ANNOTATIONS_BY_NAME.get(toolName);
  if (!found) {
    throw new Error(`Missing tool definition for "${toolName}" in MCP_TOOL_DEFINITIONS.`);
  }
  return found;
}

const LITE_PROFILE_TOOLS = new Set([
  "start_session",
  "read_files",
  "search_file",
  "glob_files",
  "edit_file",
  "apply_patch",
  "create_file",
  "run_command",
  "run_checks",
  "apply_and_verify",
  "get_repo_map",
  "lsp_document_symbols",
  "git_status",
  "git_diff",
  "create_checkpoint",
  "restore_checkpoint",
  "wait_for_process_output",
  "update_project_context",
  "use_skill",
  "view_image",
  "video_open",
  "video_run",
  "video_inspect",
  "video_transcribe",
  "video_render",
  "video_validate",
  "media_add",
  "media_watch_downloads",
  "image_generate",
  "media_search",
  "media_transform",
  "tts_generate",
  "motion_render",
  "remotion_render",
  "video_storyboard",
  "video_rough_cut",
  "sound_generate",
  "motion_still",
  "video_skill",
  "write_file",
]);

const CORE_PROFILE_TOOLS = new Set([
  ...LITE_PROFILE_TOOLS,
  "list_projects",
  "get_project_context",
  "read_file",
  "list_directory",
  "write_file",
  "delete_file",
  "move_file",
  "undo_edit",
  "run_tests",
  "start_process",
  "stop_process",
  "get_diagnostics",
  "add_project_decision",
  "get_workspace_info",
  "list_checkpoints",
  "web_fetch",
  "web_search",
  "use_mcp_server",
  "delegate_task",
]);

export function getLiteProfileToolNames(): string[] {
  return [...LITE_PROFILE_TOOLS];
}

const VIDEO_LISTED = ["video_open", "video_inspect", "video_run"];

/**
 * Video tools a chat reaches through video_run. They are half of all tools, and every chat pays
 * for the list, so only the three above are in it. video_open explains the others.
 */
export const VIDEO_STEPS: ReadonlySet<string> = new Set(
  MCP_TOOL_DEFINITIONS.filter((t) => t.category === "Video" && !VIDEO_LISTED.includes(t.name)).map(
    (t) => t.name,
  ),
);

export const VIDEO_RUN_HINT =
  'call video_run with tool = the name and args = its arguments as JSON, e.g. {"tool": "video_render", "args": "{\\"dir\\": \\"promo\\"}"}.';

export function isToolInProfile(toolName: string, profile: ToolProfile): boolean {
  if (profile === "full") {
    return true;
  }
  if (profile === "core") {
    return CORE_PROFILE_TOOLS.has(toolName);
  }
  return LITE_PROFILE_TOOLS.has(toolName);
}

/**
 * The toolProfile the user actually set, ignoring the package.json default, so that
 * an unset value can fall through to selectDefaultProfileForClient.
 */
export function explicitToolProfile(cfg: {
  inspect<T>(
    key: string,
  ): { globalValue?: T; workspaceValue?: T; workspaceFolderValue?: T } | undefined;
}): ToolProfile | undefined {
  const set = cfg.inspect<ToolProfile>("toolProfile");
  return set?.workspaceFolderValue ?? set?.workspaceValue ?? set?.globalValue;
}

/**
 * Selects a default tool profile from the MCP client name (lite for Gemini/Grok/Kimi,
 * core for Claude/ChatGPT/others) unless explicitly overridden.
 */
export function selectDefaultProfileForClient(
  clientName?: string,
  configuredProfile?: ToolProfile,
): ToolProfile {
  if (configuredProfile) {
    return configuredProfile;
  }
  const lower = (clientName ?? "").toLowerCase();
  if (
    lower.includes("gemini") ||
    lower.includes("kimi") ||
    lower.includes("moonshot") ||
    lower.includes("grok") ||
    lower.includes("xai")
  ) {
    return "lite";
  }
  return "core";
}
