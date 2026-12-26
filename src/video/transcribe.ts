import * as path from "node:path";
import { run, findOnPath } from "./ffmpeg.js";
import type { Word } from "./project.js";

/** Prints timed sentences for the chat and saves word times for captions. */
export const TRANSCRIBE_PY = `
import json, os, sys
from faster_whisper import WhisperModel
src, out, model, language, hint = sys.argv[1:6]
segments, info = WhisperModel(model, device="cpu", compute_type="int8").transcribe(
    src, word_timestamps=True, vad_filter=True, language=language or None,
    initial_prompt=hint or None, condition_on_previous_text=False)
print("language:", info.language, flush=True)
words = []
for s in segments:
    print("[%.2f-%.2f] %s" % (s.start, s.end, s.text.strip()), flush=True)
    words += [{"w": w.word.strip(), "s": round(w.start, 2), "e": round(w.end, 2), "p": round(w.probability, 2)} for w in s.words or []]
with open(out + ".part", "w", encoding="utf-8") as f:
    json.dump(words, f, ensure_ascii=False)
os.replace(out + ".part", out)
print("saved %d words" % len(words))
`;

const pythons = new Map<string, Promise<string | undefined>>();

/** Python that has the module installed, if any. */
export function findPythonWith(
  module: "faster_whisper" | "edge_tts" | "ffmpeg-skill",
): Promise<string | undefined> {
  const known = pythons.get(module);
  if (known) {
    return known;
  }
  const search = (async () => {
    const check =
      module === "ffmpeg-skill"
        ? "import sys; sys.exit(sys.version_info < (3, 10))"
        : `import importlib.util as u,sys; sys.exit(u.find_spec('${module}') is None)`;
    for (const name of ["python", "python3"]) {
      const file = findOnPath(name);
      if (file && (await run(file, ["-c", check], 20_000).catch(() => undefined))) {
        return file;
      }
    }
    pythons.delete(module); // look again next time, in case it gets installed
    return undefined;
  })();
  pythons.set(module, search);
  return search;
}

/** words/<media name>.json, next to the edit file. */
export function wordsFile(src: string): string {
  return `words/${path.posix.basename(src.replace(/\\/g, "/")).replace(/\.[^.]+$/, "")}.json`;
}

export function parseWords(text: string): Word[] {
  const raw: unknown = JSON.parse(text);
  return Array.isArray(raw)
    ? raw.filter(
        (w): w is Word =>
          typeof w?.w === "string" && Number.isFinite(w.s) && Number.isFinite(w.e) && w.e >= w.s,
      )
    : [];
}
