// Makes one picture with Pollinations' free service: no key, no account, nothing to pay.
// Runs as its own process, like motionRender.ts, because it may wait for its turn.
import { execFileSync } from "node:child_process";

const ENDPOINT = "https://image.pollinations.ai/prompt/";
/** The free service scales to about this area, so ask for shapes it keeps. */
export const IMAGE_SIZES = {
  "16:9": [1024, 576],
  "9:16": [576, 1024],
  "1:1": [768, 768],
  "4:3": [880, 660],
} as const;
const GIVE_UP_MS = 10 * 60_000;

export interface ImageJob {
  ffmpeg: string;
  prompt: string;
  aspectRatio: keyof typeof IMAGE_SIZES;
  seed: number;
  output: string;
}

export async function generateImage(job: ImageJob, endpoint = ENDPOINT): Promise<void> {
  const [width, height] = IMAGE_SIZES[job.aspectRatio];
  const url = new URL(endpoint + encodeURIComponent(job.prompt));
  url.search = `width=${width}&height=${height}&seed=${job.seed}`;
  const until = Date.now() + GIVE_UP_MS;
  let picture: Buffer;
  for (;;) {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(180_000) });
    if (res.ok) {
      picture = Buffer.from(await res.arrayBuffer());
      break;
    }
    const body = await res.text();
    // One free picture per 45 s: it answers 402 and says how long to wait. Never pay, just wait.
    const wait = Number(res.headers.get("retry-after")) * 1_000;
    const busy =
      res.status === 429 ||
      res.status === 503 ||
      (res.status === 402 && body.includes("FREE_LIMIT"));
    if (!busy || !(wait > 0) || Date.now() + wait > until) {
      let message = body;
      try {
        message = (JSON.parse(body) as { error: { message: string } }).error.message;
      } catch {
        // not the usual error shape: show it as it is
      }
      throw new Error(`The picture service answered HTTP ${res.status}: ${message.slice(0, 500)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, wait + Math.random() * 1_000));
  }
  // It answers with JPEG: store a real PNG, and fail here if it is not a picture
  execFileSync(
    job.ffmpeg,
    [
      ...["-hide_banner", "-y", "-loglevel", "error", "-protocol_whitelist", "file,pipe"],
      ...["-f", "image2pipe", "-i", "pipe:0", "-frames:v", "1", "-update", "1", job.output],
    ],
    { input: picture, stdio: ["pipe", "ignore", "pipe"] },
  );
}

if (process.env.IDECONNECT_IMAGE_JOB) {
  generateImage(JSON.parse(process.env.IDECONNECT_IMAGE_JOB) as ImageJob).catch((err: Error) => {
    const cause = err.cause instanceof Error ? ` (${err.cause.message})` : "";
    console.error(err.message + cause);
    process.exitCode = 1;
  });
}
