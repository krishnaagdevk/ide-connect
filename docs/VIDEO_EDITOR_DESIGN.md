# Chat-driven video editor: architecture and MVP plan

Status: **proposal, nothing built yet** · 17 December 2026

## 1. Recommendation in short

| Question | Answer |
| --- | --- |
| How do online chats reach the laptop? | The existing IDEConnect bridge, unchanged: MCP server, tunnel, OAuth, approvals, audit, jobs. |
| Where does the video code live? | A `src/video/` module inside this extension, with its own `/mcp/video` tool profile and sidebar view. |
| What does the agent edit? | One text file, `project.video.json`. It never edits video bytes directly. |
| What renders? | **FFmpeg** for all cutting, transitions, mixing and encoding. Skills add effects and captions as extra passes. Remotion is optional (`remotion_render`, using the copy installed in the user's project), not the core. |
| How do skills plug in? | Standard `SKILL.md` folders, left untouched, plus a small **adapter** file that tells the editor how to run them. |
| How many new tools? | Four: `video_open`, `video_inspect`, `video_render`, `video_skill`. |

The main idea: because the edit is a text file, the bridge's existing `edit_file`, undo, per-file history, diff previews and approvals already work as the video editor's edit, undo, versions and review.

Two things need your attention before building:

1. **The two attached skills cannot ship inside the extension.** Their licence is non-commercial and says not to put them inside "a product, course, template pack, plugin or app". Each user has to import their own copy (section 7.5).
2. **Chat apps may not show returned images to the model.** Users have reported ChatGPT returning empty results for image tool output. Phase 0 tests this first, because it decides how well the agent can check its own work.

## 2. What exists today

### 2.1 Reused as is

| Need | Existing part |
| --- | --- |
| Online chat to laptop | `src/mcp/server.ts`, `src/hub/`, `src/cloudflare/`, `src/ngrok/`, `src/auth/oauthServer.ts` |
| Chat panel inside VS Code, using an API key | `src/agent/` (Gemini, Claude, OpenAI-compatible) |
| Folder boundaries, traversal and symlink checks | `src/security/workspaceManager.ts`, `securityEngine.ts` |
| Reference videos in another folder | VS Code's own **Add Folder to Workspace**; `WorkspaceManager` already handles several roots |
| Approval prompts, Pause and Stop per chat | `src/security/permissionManager.ts`, `src/mcp/clientIdentity.ts` |
| Trust a script until its contents change | `src/security/scriptApprovals.ts` |
| Long work with polling | `src/execution/jobManager.ts`, `wait_for_process_output`, `stop_process` |
| Edit, undo, history | `edit_file`, `apply_patch`, `undo_edit`, `src/history/` |
| Goal and to-do view | `update_project_context` |

### 2.2 Must change first

These were found by reading the code. Each one would break video work.

| Problem | Where | Fix |
| --- | --- | --- |
| Tool results are text only | `runTool`, `prependProjectHeader` and the usage meter in `src/mcp/tools.ts` | Accept `{type:"image", data, mimeType}`; count only text characters |
| The in-editor agent drops images | `callTool` in `src/agent/toolBridge.ts`; `LlmMessage.content` is a string | Carry images through to the three provider adapters |
| Commands are stopped after 120 s by default | `defaultCommandTimeoutMs` | Renders pass their own lifetime (default 2 h) |
| Processes start from one shell string | `ProcessManager.startProcess` | Add a `{file, args, env}` form, so no render argument is ever parsed by a shell |
| Checkpoints run `git add -A` | `src/git/checkpoint.ts` | New video projects get a `.gitignore` covering media, renders and cache. Without it the first edit copies raw footage into `.git` |
| The "edit" token scope allows any tool not listed as executing code | `EXECUTION_OR_NET_TOOLS` in `src/mcp/server.ts` | Add `video_render` and `video_skill` |
| Profiles are fixed to lite, core and full | `ToolProfile`, the `/mcp/…` path match in `server.ts` and the hub, token types | Add `video` |
| Finished jobs are forgotten after 10 to 30 minutes | `jobManager.ts`, `processManager.ts` | Save each render's result to disk |

## 3. Approaches considered

### 3.1 Where the code lives

| Option | For | Against |
| --- | --- | --- |
| **A. Module in IDEConnect (recommended)** | One connector, tunnel and approval system. Smallest change. | Coders also receive the video module; it stays hidden until enabled |
| B. Separate extension that plugs into IDEConnect | Own name and listing | Needs a public plug-in API, and two extensions kept in step |
| C. Fork into a new product | Full independence | Two copies of a large security-sensitive codebase, and both compete for the same tunnel |

A does not block B. The module touches the rest of the code through one call, `registerVideoTools(server, ctx)`, so it can be split out later.

### 3.2 Rendering engine

| Engine | Verdict | Why |
| --- | --- | --- |
| **FFmpeg** | **Core** | Does trims, transitions, overlays, text, loudness, scene detection and encoding in one tool. Takes declarative input. Both attached skills already need it. |
| HTML in headless Chrome | Through skills | Best for animated text. The caption skill already works this way, using the installed Chrome. |
| Python with OpenCV and MediaPipe | Through skills | Needed for face tracking and placing things behind a person. |
| **Remotion** | Optional, added | Strong for designed motion graphics. But it renders every frame in a browser, has the agent write executable React code, and needs a paid licence above 3 people. |
| MLT, GStreamer, Blender | No | More setup, no MVP benefit. |

**Measured on this laptop** (12 threads, FFmpeg 8.1.2, synthetic 1080×1920 footage, so expect real phone footage to be slower):

| Task | Time |
| --- | --- |
| Find scene cuts in 60 s of video | 2.4 s, both cuts found at the right time |
| 12-frame contact sheet | 1.6 s, 150 KB |
| 44 s draft at 540p: 3 clips, 2 transitions, caption, loudness | 4.7 s |
| The same edit at full 1080p | 14.5 s |

Processor encoding (`libx264`) is the default. The graphics-card encoders are listed by FFmpeg here, but `h264_nvenc`, `h264_qsv` and `h264_amf` all failed when run; for NVIDIA, the driver is older than this FFmpeg build needs. The editor must therefore test an encoder before using it, not trust the list.

The extension does not bundle FFmpeg. It finds it on PATH or through a setting. Many builds, including the one installed here, are GPL-licensed, which would bring redistribution duties.

## 4. System architecture

```
 Claude / ChatGPT / Gemini (web)            In-editor chat panel (API key)
            │ HTTPS + OAuth or token                   │ in-process
            ▼                                          │
   Tunnel ─► Hub ─► MCP server  /mcp/video ◄───────────┘
                        │
                        │  scope, pause, approval and audit (existing)
                        ▼
   ┌───────────────── src/video ──────────────────────────────────┐
   │ video_open     state, media, skills, rules                    │
   │ video_inspect  facts and frames ──► ffprobe / ffmpeg / whisper│
   │ video_skill    list, read, import, set up                     │
   │ video_render   validate ─► start one job                      │
   └──────────────────────────┬────────────────────────────────────┘
                              ▼
              videoWorker.js (one managed process, cancellable)
       cut ─► effects skills ─► caption skills ─► audio mix and mux
                              │  cached between stages
                              ▼
              renders/*.mp4 ─► preview view, check frames ─► chat
```

**Why one worker process:** a render has several stages. Running them all inside one managed process means existing polling, Stop, process-tree kill and per-chat ownership work without a new job system.

**What leaves the laptop:** file names, measurements, transcripts and small frames go to the chosen AI provider. Full video files do not. The extension must say this before the first inspection.

## 5. The edit file and project folder

```
my-video/
├── media/                  raw footage, never modified
├── reference/              videos whose style to match
├── skills/                 skills for this project only
├── words/                  transcripts: [{"w","s","e","k?","br?"}]
├── renders/                drafts, finals, check frames, result records
├── .video/                 cache and work files, safe to delete
├── project.video.json      the edit
├── style.json              optional measured reference style
└── .gitignore              media/ reference/ renders/ .video/
```

Media can also stay in any other folder added to the workspace.

```jsonc
{
  "version": 1,
  "canvas": { "w": 1080, "h": 1920, "fps": 30, "fit": "cover" },
  "sources": { "a": "media/take1.mp4", "b": "media/desk.mp4" },
  "clips": [
    { "id": "hook",  "src": "a", "in": 2.0,  "out": 6.4 },
    { "id": "point", "src": "a", "in": 9.1,  "out": 15.0, "zoom": 1.15,
      "transition": { "type": "fade", "d": 0.3 } },
    { "id": "desk",  "src": "b", "in": 0.0,  "out": 3.0, "speed": 1.5 }
  ],
  "overlays": [
    { "id": "title", "text": "3 mistakes", "at": 0.4, "for": 2.0, "pos": "top" },
    { "id": "logo",  "src": "media/logo.png", "at": 0, "for": 4, "pos": "top-right" }
  ],
  "audio": { "music": "media/bed.mp3", "musicDb": -22, "duck": true, "lufs": -14 },
  "passes": [
    { "id": "fx1", "skill": "effects", "with": { "effects": [
      { "fx": "backdrop-word", "start": 1.0, "end": 3.0, "text": "STOP" } ] } },
    { "id": "cap", "skill": "captions", "with": { "style": "pop-sticker", "y": 64 } }
  ]
}
```

Rules:

- `in` and `out` are seconds in the source. All other times are seconds in the finished edit.
- A transition overlaps its clip with the previous one, so it shortens the total by `d`.
- Each source is transcribed once. The editor then moves word times onto the edited timeline using each clip's in point, speed and overlap. Trimming a clip never requires transcribing again.
- `k` (key word) and `br` (line break) match the format the caption skill already reads.
- Validation errors name the item and the fix: `clips[1] "point": out 15.0 is past the end of take1.mp4 (12.8 s)`.

There is no separate `video_edit` tool. The agent uses `edit_file`, and `video_render` validates before starting. Add a dedicated tool only if testing shows models often break the JSON.

## 6. The editing workflow

### 6.1 Tools

| Tool | What it does | Permission |
| --- | --- | --- |
| `video_open` | Returns the project, media list, installed skills (name and description), last render and editing rules. Creates a project if asked. | Read; asks before creating |
| `video_inspect` | `probe`, `scenes`, `words`, `silences`, `loudness`, `frames` or `style` for one file and optional time range | Read; asks once per media folder because results go to the AI provider |
| `video_render` | `still` (chosen seconds), `draft` (540p) or `final`. Returns a job id. | Executes; skill trust in section 7.4 |
| `video_skill` | `list`, `read`, `import`, `setup` | `import` and `setup` always ask |

The `/mcp/video` profile holds these four plus the file, undo, job and context tools they need. Code tools such as LSP and git are left out to save context.

### 6.2 The loop

1. `video_open`, then `video_inspect` on the footage.
2. The agent writes or edits `project.video.json`.
3. `video_render still` at the risky moments. The agent checks the frames.
4. `video_render draft`. The sidebar player refreshes for the user.
5. The user replies in chat ("tighter, and cut the second pause"). Repeat from step 2.
6. `video_render final` when the user approves.

**Every inspection must be useful without images.** Text facts come first: cut times, transcript, loudness, shot lengths. The contact sheet is extra. If a client cannot pass images, the agent says so and asks the user to check the sidebar preview.

### 6.3 Matching a reference video

`video_inspect style` measures the reference and writes `style.json`:

| Measured | Applied as |
| --- | --- |
| Shot lengths, cuts per minute, opening pace | Clip lengths and pause removal |
| Hard cuts (reliable); fades (approximate) | Transition choice |
| Brightness, contrast, saturation | One colour adjustment |
| Loudness, speech rate, share of silence | Audio target and trimming |
| Contact sheet, judged by the agent | Caption position, framing, overlay use |

It copies pace, colour and layout habits. It will not reproduce exact fonts, custom motion graphics or the reference's footage, and the agent should say so.

### 6.4 Render stages

| Stage | Work |
| --- | --- |
| 1. Cut | Clips, speed, framing, transitions, overlays, titles. Near-lossless intermediate file. |
| 2. Effects | Each `effects` pass, in listed order |
| 3. Captions | Each `captions` pass, always last so effects never cover text |
| 4. Finish | Mixes audio from the original sources, applies loudness, encodes |

- The audio is mixed once at the end, so repeated passes never degrade it.
- Each stage's output is cached by a hash of its input, skill contents and settings. Changing a caption colour reruns only captions.
- Drafts use MP3 audio, because VS Code's media viewer is documented as not supporting AAC in MP4. Finals use AAC.
- Output names are new each time (`draft-003.mp4`). A render never overwrites media or an earlier render.

Known limit: each skill pass re-encodes the whole video. The quality loss is small at the settings used, but it costs time. If it matters, render only the affected time range.

## 7. Skill system

### 7.1 Three kinds of skill

| Kind | Contains | Example |
| --- | --- | --- |
| **Recipe** | `SKILL.md` with guidance, and optional preset passes. No code. | "My brand look", "Podcast clip pacing" |
| **Pass** | `SKILL.md`, scripts and an adapter. Takes a video, returns a video. | Both attached skills |
| **Plain** | Any standard `SKILL.md` with no adapter | Agent can read it. Scripts run only through `run_command`, with its normal approval. |

`SKILL.md` follows the open Agent Skills format (`name` and `description` required), so existing skills import unchanged.

### 7.2 Where skills live

1. `<project>/skills/<name>/` for one project. Wins if names clash.
2. `~/.ideconnect/video-skills/<name>/` for all of the user's projects.

Only names and descriptions load at the start. `video_skill read` loads a full `SKILL.md` when needed.

### 7.3 Adapter spec

The adapter is data, not code. It sits next to the skill as `<name>.adapter.json`, never inside a third-party folder, so updating the skill cannot break it. The extension ships adapters for the two attached skills. They describe command-line options and contain none of the author's code.

```jsonc
// captions.adapter.json
{
  "adapter": 1,
  "skill": "captions",
  "stage": "captions",
  "runtime": "node",
  "requires": ["ffmpeg", "ffprobe", "chrome"],
  "network": ["fonts.googleapis.com", "fonts.gstatic.com"],
  "setup": ["npm-install"],
  "needs": ["words"],
  "params": {
    "style": { "enum": ["editorial-highlight", "pop-sticker", "paper-plane", "smoke-exit",
                        "explosive-breakup", "rolodex-flip", "retro-typer"], "default": "pop-sticker" },
    "hl":    { "type": "color", "flag": "--hl" },
    "y":     { "type": "number", "min": 0, "max": 100, "flag": "--y" },
    "size":  { "type": "number", "min": 0.5, "max": 2, "flag": "--size" },
    "box":   { "type": "boolean", "flag": "--box" }
  },
  "render": ["scripts/render.js", "{input}", "{words}", "{style}", "--out", "{output}", "{flags}"],
  "still":  ["scripts/render.js", "{input}", "{words}", "{style}", "--still", "{t}", "{flags}"],
  "stillOutput": "*_still_*.png"
}
```

```jsonc
// effects.adapter.json
{
  "adapter": 1,
  "skill": "effects",
  "stage": "effects",
  "runtime": "python",
  "requires": ["ffmpeg", "ffprobe", "python>=3.10"],
  "setup": ["venv", "pip-requirements"],
  "params": {
    "effects": { "type": "list", "item": {
      "fx": { "type": "string" }, "start": { "type": "number" }, "end": { "type": "number" },
      "images": { "type": "workspace-path" }, "*": { "type": "scalar" } } }
  },
  "planFile": { "effects": "{effects}" },
  "render": ["scripts/fx.py", "--plan", "{plan}", "{input}", "{output}", "--width", "{shortSide}"],
  "still":  ["scripts/fx.py", "--plan", "{plan}", "{input}", "{output}", "--still", "{t}"]
}
```

How the editor runs a pass:

- Every array item becomes one process argument. No shell is involved.
- Unknown settings, wrong types and out-of-range values fail before anything runs.
- `workspace-path` values go through the same folder checks as every other file.
- `setup` accepts only the named steps shown, not free-form commands.
- Each pass gets its own work folder in `.video/` and must produce a playable file of the expected length. Otherwise the render stops with the skill's last output lines.

### 7.4 Import, trust and custom skills

**Import** from a folder, a zip or a GitHub URL:

1. Unpack to a temporary folder. Reject paths that escape it, links, and oversized archives.
2. Require a valid `SKILL.md`. Show name, author, licence, scripts, requirements and network hosts.
3. The user approves in VS Code. The editor records a fingerprint of the folder.
4. `setup` installs dependencies into the skill's own folder, after a second approval.

**Trust rules:**

- Skill scripts run with the user's full permissions. They are **not sandboxed**, and the prompt says so.
- Any change to a skill's files asks again. This stops an online chat from editing a trusted skill and running it unnoticed.
- This check applies in every autonomy mode, including Turbo.
- `SKILL.md` text is guidance from a third party. It cannot grant permission or override the user, the same rule the bridge already applies to project instructions.

**Make a custom skill:**

- *Save this look* turns the current `passes`, colour and audio settings into a recipe skill.
- *New skill* creates a `SKILL.md`, adapter and minimal script to fill in. The agent can write it from chat; the user approves it before it runs.

**Combine skills:** passes stack in `passes`, and recipes can include passes from several skills. Stage order is fixed, so captions stay on top whatever order they were added in.

### 7.5 The two attached skills

| | `captions` | `effects` |
| --- | --- | --- |
| Does | 7 animated caption styles | 56 effects with face tracking; objects can sit behind the speaker |
| Built with | Node, `puppeteer-core`, installed Chrome, FFmpeg | Python, OpenCV, MediaPipe, FFmpeg |
| Fit | Good: transparent captions over untouched video and audio | Good: takes a JSON plan and supports check frames |
| Internet | Google Fonts at every render | Setup only |

Problems found, and how the editor handles them without changing the skills:

| Problem | Handling |
| --- | --- |
| `effects/scripts/setup.sh` cannot finish on Windows: it calls `.venv/bin/python`, but Windows creates `.venv\Scripts\python.exe` | The editor does setup itself; `setup.sh` is never run |
| Non-English words break on Windows: the caption transcriber fails writing Hindi, and `fx.py` fails reading an unescaped plan (both reproduced at the Python level) | Run Python with `PYTHONUTF8=1`, and write plans as escaped JSON |
| Both skills install the same transcriber separately | The editor supplies transcripts; neither skill's `words.py` is used |
| `effects` emoji use an Apple font, so the flame in `fire-word` is missing on Windows | Adapter note tells the agent |
| `fx.py` runs `scripts/fx_private.py` if that file exists (it is not in the zip) | The folder fingerprint catches a file added later |

**Licence.** The `LICENSE` file in both says PolyForm Noncommercial 1.0.0 and adds that they may not be used commercially or put inside a product, plugin or app. The caption skill contradicts itself: `package.json` says PolyForm Shield and `captions.js` says MIT. Treat the strictest as binding:

- Do not commit, bundle or auto-download either skill.
- Show the non-commercial notice at import and before a final render that uses them.
- For commercial use, ask the author for permission or write replacement skills. Basic captions are built in through FFmpeg, so the editor works without either skill.

This is a reading of the files, not legal advice.

## 8. Security additions

| Risk | Control |
| --- | --- |
| A crafted reference file (playlist or concat script) makes FFmpeg read other files or the network | Pass both `-format_whitelist` (known media formats only) and `-protocol_whitelist file,pipe` on every input. Tested: the protocol list alone still opened a concat script renamed to `.mp4`; the format list blocked it. Do not rely on file extensions. |
| The agent supplies raw FFmpeg filters | Not accepted. Filters come only from validated fields; text goes into a subtitle file, escaped. |
| Text in a video or transcript tries to instruct the agent | Returned as labelled data. Permissions do not depend on the agent's judgement. |
| A render fills the disk | Check free space first; cap cache size and remove the oldest entries |
| Source footage is damaged | Outputs go only to `renders/` and `.video/` |

## 9. Code structure

```
src/video/
├── tools.ts        the four tools and registerVideoTools()
├── project.ts      schema, validation, timeline and word-time maths
├── compile.ts      project → FFmpeg arguments and subtitle file
├── inspect.ts      probe, scenes, silences, loudness, frames, style
├── skills.ts       find, import, fingerprint, adapter → arguments
├── worker.ts       runs the stages; built to dist/videoWorker.js
├── view.ts         sidebar: player, renders, skills
├── words.py        transcript through faster-whisper
└── adapters/
    ├── captions.adapter.json
    └── effects.adapter.json
```

Changes to existing files: the items in section 2.2, one build entry in `esbuild.config.mjs`, and the view, commands and settings in `package.json`. No new npm packages are needed.

New commands: *New Video Project*, *Import Skill*, *New Skill*, *Save This Look as a Skill*, *Check Video Setup*.

## 10. Roadmap

Each phase ends in something usable and a test that proves it.

### Phase 0: test the risky assumptions

1. Return a small test image from a throwaway tool to Claude, ChatGPT and Gemini. Ask each to describe it. Record results in `docs/clients/compat.md`, where every cell is still blank.
2. Run both skills by hand on this laptop with one real phone clip. Record time and quality. They have been read for this plan, but not run.
3. Time a real 60-second 1080p edit.

**Decide:** if a client cannot pass images, it gets the text-only workflow. If `effects` is too slow, limit passes to the affected time range.

### Phase 1: the agent can see footage

1. Image support in tool results and the in-editor agent.
2. `video` profile and scope rules.
3. `video_open` and `video_inspect`, with the media protections from section 8.
4. *New Video Project* with its `.gitignore`.

**Done when:** from an online chat, "what's in this clip, and where are the long pauses?" gets a correct answer. An automated test finds known cuts in a generated clip.

### Phase 2: edit and render

1. Project schema, validation and timeline maths.
2. FFmpeg compile step: trims, speed, framing, transitions, overlays, titles, basic captions, audio.
3. Shell-free process start, worker, `video_render`, caching, saved results.
4. Sidebar player.

**Done when:** "remove the pauses, add a title and music" produces a correct draft and final, undo restores the previous edit, and Stop ends every FFmpeg process. Tests cover timeline maths, word-time mapping and output length.

### Phase 3: skills

1. Discovery, adapters, fingerprints, import and setup.
2. Both attached skills running through adapters, imported by the user.
3. *New Skill* and *Save This Look*.

**Done when:** on a clean Windows machine, a user imports both zips, then makes one video with an effect and captions from chat. Editing a trusted script triggers a new prompt. Tests cover unsafe zips, bad settings and path escapes.

### Phase 4: match a reference

1. `style` inspection and `style.json`.
2. Agent rules for applying it and reporting what it could not match.

**Done when:** for three reference videos, the result's cuts per minute and loudness land within 15% and 1 LU of the measured style.

### Phase 5: release the MVP

1. *Check Video Setup* for FFmpeg, Chrome, Python and a tested encoder.
2. Privacy notice, user guide and skill-author guide.
3. Four or five editing tasks in the existing `evals/` suite.
4. Windows and macOS checks.

**The MVP is phases 1 to 3.** Phase 4 is the main selling point but needs a solid phase 2 beneath it.

### Left out on purpose

| Skipped | Add when |
| --- | --- |
| Drag-and-drop timeline | Users ask to nudge clips by hand |
| Online skill marketplace | Enough third-party skills exist to browse |
| Graphics-card encoding by default | Real footage proves too slow |
| Cloud rendering | Local renders become the bottleneck |

## 11. Sources

- [Remotion licence and pricing](https://www.remotion.dev/docs/license/pricing)
- [Agent Skills specification](https://agentskills.io/specification)
- [Report of ChatGPT returning empty image results](https://community.openai.com/t/chatgpt-connector-returns-empty-for-mcp-tool-results-with-type-image-while-same-tool-works-in-mcp-inspector/1375446) (user report, not confirmed by OpenAI)
- [Claude connector FAQ on result size limits](https://claude.com/docs/connectors/faq)
- [VS Code media preview notes](https://cdn04132025.gitlink.org.cn/louis_lifu/vscode/src/branch/main/extensions/media-preview) (third-party mirror; confirm in phase 2)
