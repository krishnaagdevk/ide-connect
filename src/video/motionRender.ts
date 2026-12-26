// Runs as its own process: plays an HTML page in a headless browser one frame at a time and pipes
// the pictures to ffmpeg. The page's clock is ours, so slow frames never drop or stutter.
import { spawn, type ChildProcess } from "node:child_process";
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import type { Readable, Writable } from "node:stream";
import { isSensitivePath } from "../security/sensitivePathDetector.js";

export interface MotionJob {
  browser: string;
  ffmpeg: string;
  /** The only folder the page can load files from. */
  root: string;
  /** Bundled animation libraries, for files the project itself does not have. */
  libraries?: string[];
  html: string;
  output: string;
  width: number;
  height: number;
  fps: number;
  seconds: number;
  /** Only the frames at these seconds. A .png output takes the first one. */
  times?: number[];
  transparent: boolean;
}

const ORIGIN = "https://project.local/";
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

/** Replaces the page's clock. __seek(ms) moves timers, animation frames, CSS and SVG to that time. */
const CLOCK = `(() => {
  let now = 0, id = 1;
  const RealDate = Date, start = RealDate.now(), frames = new Map(), timers = new Map(), seen = new WeakMap();
  performance.now = () => now;
  globalThis.Date = class extends RealDate {
    constructor(...a) { a.length ? super(...a) : super(start + now); }
    static now() { return start + now; }
  };
  globalThis.requestAnimationFrame = (f) => (frames.set(id, f), id++);
  globalThis.cancelAnimationFrame = (i) => frames.delete(i);
  const timer = (every) => (f, ms, ...a) => {
    ms = Math.max(every ? 1 : 0, Number(ms) || 0);
    timers.set(id, { at: now + ms, every: every && ms, f: () => typeof f === "function" && f(...a) });
    return id++;
  };
  globalThis.setTimeout = timer(false);
  globalThis.setInterval = timer(true);
  globalThis.clearTimeout = globalThis.clearInterval = (i) => timers.delete(i);
  const told = new Set();
  const broken = (from) => {
    if (!told.has(from)) reportError(new Error("Picture cannot be shown: " + from.slice(0, 200)));
    told.add(from);
  };
  const safely = (f) => { try { f(); } catch (e) { reportError(e); } };
  globalThis.__seek = async (to) => {
    for (let n = 0; n < 10000; n++) {
      let next;
      for (const [i, t] of timers) if (t.at <= to && (!next || t.at < next[1].at)) next = [i, t];
      if (!next) break;
      now = Math.max(now, next[1].at);
      next[1].every ? (next[1].at += next[1].every) : timers.delete(next[0]);
      safely(next[1].f);
    }
    now = to;
    const due = [...frames.values()];
    frames.clear();
    due.forEach((f) => safely(() => f(now)));
    // Pages built on the bundled explainer stage are drawn for an exact time
    if (globalThis.STAGE?.seekTo) safely(() => STAGE.seekTo(now / 1000));
    await null;
    for (const a of document.getAnimations()) {
      if (a.playState === "finished") continue;
      if (!seen.has(a)) { seen.set(a, now); a.pause(); }
      const at = (now - seen.get(a)) * a.playbackRate;
      a.currentTime = at;
      if (at >= a.effect.getComputedTiming().endTime) a.finish();
    }
    // Pictures that a page inserts for this frame must be ready before it is captured
    await Promise.all([...document.querySelectorAll("img, image")].map(async (picture) => {
      const from = picture.currentSrc ?? picture.href?.baseVal;
      if (from) await picture.decode?.().catch(() => broken(from));
    }));
    for (const s of document.querySelectorAll("svg")) { s.pauseAnimations(); s.setCurrentTime(now / 1000); }
  };
})();`;

/** Reads a file for the page: known web types inside the project folder, never hidden or secret ones. */
export async function readPageFile(
  root: string,
  url: string,
): Promise<{ body: Buffer; type: string } | undefined> {
  if (!url.startsWith(ORIGIN)) {
    return undefined;
  }
  try {
    const rel = decodeURIComponent(new URL(url).pathname).slice(1);
    const realRoot = await fs.realpath(root);
    const file = await fs.realpath(path.join(realRoot, rel));
    const inside = path.relative(realRoot, file).replace(/\\/g, "/");
    const type = TYPES[path.extname(file).toLowerCase()];
    if (
      !type ||
      path.isAbsolute(inside) ||
      inside.split("/").some((part) => part.startsWith(".")) ||
      isSensitivePath(inside)
    ) {
      return undefined;
    }
    let body = await fs.readFile(file);
    if (type === "image/svg+xml" && !/<svg[^>]*\sxmlns=/.test(body.toString("utf8"))) {
      // SVG copied out of a web page; as a file it is a broken picture without this
      body = Buffer.from(
        body.toString("utf8").replace(/<svg/, '<svg xmlns="http://www.w3.org/2000/svg"'),
      );
    }
    return { body, type };
  } catch {
    return undefined;
  }
}

/** node_modules cannot be shipped under that name, so three.js lies in three/. */
async function readLibraryFile(job: MotionJob, url: string) {
  for (const library of job.libraries ?? []) {
    const file = await readPageFile(library, url.replace("/node_modules/three/", "/three/"));
    if (file) {
      return file;
    }
  }
  return undefined;
}

type Json = Record<string, unknown>;

class BrowserLost extends Error {}

/** Chrome's debugging protocol over a private pipe: no open port and no extra package. */
class Browser {
  private nextId = 1;
  private readonly waiting = new Map<
    number,
    { resolve: (r: Json) => void; reject: (e: Error) => void }
  >();
  onEvent: (method: string, params: Json) => void = () => undefined;
  session: string | undefined;

  constructor(private readonly child: ChildProcess) {
    let buffered: Buffer[] = [];
    (child.stdio[4] as Readable).on("data", (chunk: Buffer) => {
      let from = 0;
      for (let end; (end = chunk.indexOf(0, from)) >= 0; from = end + 1) {
        this.receive(Buffer.concat([...buffered, chunk.subarray(from, end)]).toString("utf8"));
        buffered = [];
      }
      buffered.push(chunk.subarray(from));
    });
    const lost = () => {
      const code = child.exitCode ?? child.signalCode;
      for (const { reject } of this.waiting.values()) {
        reject(
          new BrowserLost(`The browser closed unexpectedly${code === null ? "" : ` (${code})`}.`),
        );
      }
      this.waiting.clear();
    };
    child.on("exit", lost);
    child.on("error", lost);
    child.stdio[3]?.on("error", lost);
  }

  private receive(text: string): void {
    const msg = JSON.parse(text) as {
      id?: number;
      result?: Json;
      error?: { message: string };
      method?: string;
      params?: Json;
    };
    if (msg.id === undefined) {
      this.onEvent(msg.method ?? "", msg.params ?? {});
      return;
    }
    const call = this.waiting.get(msg.id);
    this.waiting.delete(msg.id);
    if (msg.error) {
      call?.reject(new Error(msg.error.message));
    } else {
      call?.resolve(msg.result ?? {});
    }
  }

  send(method: string, params: Json = {}): Promise<Json> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      (this.child.stdio[3] as Writable).write(
        `${JSON.stringify({ id, method, params, sessionId: this.session })}\0`,
      );
    });
  }
}

/** Chrome rarely quits by itself. Every render starts from nothing, so it can simply run again. */
export async function renderMotion(job: MotionJob): Promise<string[]> {
  try {
    return await renderOnce(job);
  } catch (err) {
    if (!(err instanceof BrowserLost)) {
      throw err;
    }
    console.log(`${err.message} Trying once more.`);
    return renderOnce(job);
  }
}

async function renderOnce(job: MotionJob): Promise<string[]> {
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), "ideconnect-motion-"));
  const chrome = spawn(
    job.browser,
    [
      "--headless=new",
      "--remote-debugging-pipe",
      `--user-data-dir=${profile}`,
      ...["--no-first-run", "--no-default-browser-check", "--disable-extensions", "--mute-audio"],
      ...["--hide-scrollbars", "--disable-background-networking", "--force-color-profile=srgb"],
      // The page gets its files from readPageFile. Everything else leads to a closed door.
      ...["--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>"],
      "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true },
  );
  const encoder = spawn(
    job.ffmpeg,
    [
      ...["-hide_banner", "-loglevel", "error", "-y"],
      ...["-f", "image2pipe", "-framerate", String(job.fps), "-c:v", "png", "-i", "-"],
      ...(job.output.endsWith(".png")
        ? ["-frames:v", "1", "-update", "1", "-c:v", "png", "-pix_fmt", "rgba"]
        : job.transparent
          ? ["-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le"]
          : ["-c:v", "libx264", "-crf", "14", "-preset", "veryfast", "-pix_fmt", "yuv420p"]),
      job.output,
    ],
    { stdio: ["pipe", "ignore", "pipe"], windowsHide: true },
  );
  let encoderLog = "";
  encoder.stderr.setEncoding("utf8").on("data", (d: string) => (encoderLog += d));
  encoder.stdin.on("error", () => undefined); // reported through the exit code
  const encoded = new Promise<number | null>((resolve) => {
    encoder.on("close", resolve);
    encoder.on("error", () => resolve(-1));
  });

  const problems = new Set<string>();
  try {
    const page = new Browser(chrome);
    let loaded: () => void;
    const load = new Promise<void>((resolve) => (loaded = resolve));
    page.onEvent = (method, params) => {
      if (method === "Page.loadEventFired") {
        loaded();
      } else if (method === "Runtime.exceptionThrown") {
        const d = params.exceptionDetails as {
          text: string;
          exception?: { description?: string };
        };
        problems.add((d.exception?.description ?? d.text).split("\n")[0].slice(0, 300));
      } else if (method === "Fetch.requestPaused") {
        const { url } = params.request as { url: string };
        void readPageFile(job.root, url)
          .then((file) => file ?? readLibraryFile(job, url))
          .then((file) => {
            if (!file) {
              // Browsers ask for an icon by themselves
              if (!url.endsWith("/favicon.ico")) {
                problems.add(`Not loaded: ${url.replace(ORIGIN, "").slice(0, 200)}`);
              }
              return page.send("Fetch.failRequest", {
                requestId: params.requestId,
                errorReason: "AccessDenied",
              });
            }
            return page.send("Fetch.fulfillRequest", {
              requestId: params.requestId,
              responseCode: 200,
              responseHeaders: [{ name: "Content-Type", value: file.type }],
              body: file.body.toString("base64"),
            });
          })
          .catch(() => undefined);
      }
    };
    const { targetId } = await page.send("Target.createTarget", { url: "about:blank" });
    const attached = await page.send("Target.attachToTarget", { targetId, flatten: true });
    page.session = attached.sessionId as string;
    await Promise.all([
      page.send("Page.enable"),
      page.send("Runtime.enable"),
      page.send("Fetch.enable", { patterns: [{ urlPattern: "*" }] }),
      page.send("Emulation.setDeviceMetricsOverride", {
        width: job.width,
        height: job.height,
        deviceScaleFactor: 1,
        mobile: false,
      }),
      job.transparent
        ? page.send("Emulation.setDefaultBackgroundColorOverride", {
            color: { r: 0, g: 0, b: 0, a: 0 },
          })
        : undefined,
      page.send("Page.addScriptToEvaluateOnNewDocument", { source: CLOCK }),
    ]);
    await page.send("Page.navigate", {
      // The explainer stage reads these: no player controls, and the shape of the picture
      url: `${ORIGIN}${job.html.split("/").map(encodeURIComponent).join("/")}?capture=1&aspect=${job.height > job.width ? "9:16" : "16:9"}`,
    });
    let giveUp: NodeJS.Timeout | undefined;
    await Promise.race([
      load,
      new Promise((_, reject) => {
        giveUp = setTimeout(() => reject(new Error("The page did not finish loading.")), 30_000);
      }),
    ]).finally(() => clearTimeout(giveUp));
    await page.send("Runtime.evaluate", {
      expression: "document.fonts.ready.then(() => 1)",
      awaitPromise: true,
    });

    const total = job.times?.length ?? Math.max(1, Math.round(job.seconds * job.fps));
    for (let i = 0; i < total; i++) {
      await page.send("Runtime.evaluate", {
        expression: `__seek(${(job.times?.[i] ?? i / job.fps) * 1000})`,
        awaitPromise: true,
      });
      const shot = await page.send("Page.captureScreenshot", {
        format: "png",
        optimizeForSpeed: true,
      });
      if (encoder.exitCode !== null) {
        break;
      }
      if (!encoder.stdin.write(Buffer.from(shot.data as string, "base64"))) {
        await Promise.race([
          new Promise((resolve) => encoder.stdin.once("drain", resolve)),
          encoded,
        ]);
      }
      if (i % (job.fps * 2) === 0) {
        console.log(`frame ${i + 1} of ${total}`);
      }
    }
    encoder.stdin.end();
    if ((await encoded) !== 0) {
      throw new Error(`Encoding failed: ${encoderLog.trim().slice(-500)}`);
    }
    return [...problems].slice(0, 10);
  } finally {
    encoder.kill();
    const gone = new Promise((resolve) => chrome.once("exit", resolve));
    if (chrome.exitCode === null && chrome.kill()) {
      await gone;
    }
    await fs
      .rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
      .catch(() => undefined);
  }
}

if (process.env.IDECONNECT_MOTION_JOB) {
  renderMotion(JSON.parse(process.env.IDECONNECT_MOTION_JOB) as MotionJob).then(
    (problems) => problems.forEach((p) => console.log(`page problem: ${p}`)),
    (err: Error) => {
      console.error(err.message);
      process.exitCode = 1;
    },
  );
}
