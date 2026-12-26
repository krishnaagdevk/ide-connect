/** A line to speak: text, sound file, word file, voice and rate such as "+10%". */
export type SpokenLine = [text: string, out: string, words: string, voice: string, rate: string];

/** Speaks lines (JSON) with edge-tts and saves word times, with the punctuation of the text. */
export const SPEAK_PY = `
import asyncio, json, os, sys
import edge_tts
jobs = json.loads(sys.argv[1])

async def say(text, out, words_out, voice, rate):
    try:
        speech = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    except TypeError:  # before 7.2, words were the only choice
        speech = edge_tts.Communicate(text, voice, rate=rate)
    words, at = [], 0
    with open(out, "wb") as f:
        async for part in speech.stream():
            if part["type"] == "audio":
                f.write(part["data"])
            elif part["type"] == "WordBoundary":
                w, start = part["text"], part["offset"] / 1e7
                i = text.find(w, at)
                if i >= 0:
                    at = i + len(w)
                    while at < len(text) and not text[at].isspace() and not text[at].isalnum():
                        at += 1
                    w = text[i:at]
                words.append({"w": w, "s": round(start, 2), "e": round(start + part["duration"] / 1e7, 2)})
    with open(words_out, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False)
    print("spoken: %d words" % len(words))

async def main():
    turn = asyncio.Semaphore(4)
    async def one(job):
        async with turn:
            await say(*job)
    await asyncio.gather(*map(one, jobs))

async def voices(voice):
    found = [v["ShortName"] for v in await edge_tts.list_voices()]
    return [v for v in found if v.split("-")[0] == voice.split("-")[0]] or sorted({v.split("-")[0] for v in found})

try:
    asyncio.run(main())
except Exception as err:
    for voice in sorted({job[3] for job in jobs}):
        try:
            known = asyncio.run(voices(voice))
        except Exception:
            sys.exit("The voice service cannot be reached: %s" % err)
        if voice not in known:
            sys.exit("Unknown voice %s. Available: %s" % (voice, ", ".join(known)))
    sys.exit("Speech failed: %s" % err)
`;
