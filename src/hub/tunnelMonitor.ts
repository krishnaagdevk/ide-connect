import { nodeFetch } from "../net/nodeFetch.js";

export type TunnelState = "connected" | "reconnecting" | "error" | "stopped";

export interface TunnelProbe {
  ok: boolean;
  /** Why it failed, in words the user can act on. */
  detail?: string;
  /** The tunnel account is used up: restarting cannot help. */
  quota?: boolean;
}

export const MONITOR_TICK_MS = 30_000;

/**
 * How often to test a tunnel that looks healthy. Every probe is a billable request, and ngrok's
 * free plan stops serving after 20,000 a month, so ngrok is polled rarely (it also reports lost
 * sessions itself, see `poke`). Cloudflare has no such quota.
 */
export function healthyProbeIntervalMs(provider: "ngrok" | "cloudflare"): number {
  return provider === "ngrok" ? 10 * 60_000 : MONITOR_TICK_MS;
}

const QUOTA_ERRORS = /ERR_NGROK_(?:725|727)\b/;

/** One request through the public URL. Only our own reply counts, not a login or error page. */
export async function probeTunnel(publicBaseUrl: string, timeoutMs = 12_000): Promise<TunnelProbe> {
  try {
    const res = await nodeFetch(`${publicBaseUrl}/healthz`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await res.text();
    const code =
      res.headers.get("ngrok-error-code") ?? body.match(/ERR_NGROK_\d+/)?.[0] ?? undefined;
    if (code && QUOTA_ERRORS.test(code)) {
      return {
        ok: false,
        quota: true,
        detail: `ngrok's monthly free-plan limit is used up (${code}), so no chat can connect until the 1st of next month. Switch ideconnect.public.provider to cloudflare, or upgrade the ngrok plan.`,
      };
    }
    if (res.ok && /"ok"\s*:\s*true/.test(body)) {
      return { ok: true };
    }
    return { ok: false, detail: code ?? `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : String(err) };
  }
}

export interface TunnelMonitorOptions {
  probe: () => Promise<TunnelProbe>;
  /** Replace the tunnel. Resolving means "started", not "reachable"; the next probe decides that. */
  restart: () => Promise<unknown>;
  publish: (state: TunnelState, detail?: string) => unknown;
  healthyIntervalMs: number;
  restartTimeoutMs?: number;
  log?: { warn(msg: string): void; info(msg: string): void };
  now?: () => number;
}

/** Watches one public tunnel: reports what a probe really saw and keeps repairing it, without giving up. */
export class TunnelMonitor {
  private state: TunnelState = "connected";
  private failures = 0;
  private restarts = 0;
  private nextProbeAt: number;
  private nextRestartAt = 0;
  private lastTickAt: number;
  private busy = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly now: () => number;

  constructor(private readonly opts: TunnelMonitorOptions) {
    this.now = opts.now ?? Date.now;
    this.lastTickAt = this.now();
    this.nextProbeAt = this.lastTickAt + opts.healthyIntervalMs;
  }

  start(): void {
    this.timer ??= setInterval(() => void this.tick(), MONITOR_TICK_MS);
    this.timer.unref?.();
    this.poke(); // "started" is not "reachable": check right away
    void this.tick();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Something suggests the tunnel changed: test it on the next tick instead of waiting. */
  poke(): void {
    this.nextProbeAt = 0;
  }

  async tick(): Promise<void> {
    if (this.busy) {
      return;
    }
    const now = this.now();
    const slept = now - this.lastTickAt > 3 * MONITOR_TICK_MS;
    this.lastTickAt = now;
    if (now < this.nextProbeAt && !slept) {
      return;
    }
    this.busy = true;
    try {
      this.nextProbeAt = now + this.opts.healthyIntervalMs;
      const result = await this.opts.probe();
      if (result.ok) {
        this.failures = 0;
        this.restarts = 0;
        this.nextRestartAt = 0;
        await this.setState("connected");
      } else if (result.quota) {
        this.nextProbeAt = now + 10 * 60_000;
        await this.setState("error", result.detail);
      } else {
        this.nextProbeAt = 0;
        await this.onFailure(now, result.detail);
      }
    } catch (err) {
      this.opts.log?.warn(`Tunnel monitor: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      this.busy = false;
    }
  }

  private async onFailure(now: number, detail?: string): Promise<void> {
    this.failures++;
    if (this.failures < 2) {
      return; // one slow reply is normal on a weak connection
    }
    await this.setState("reconnecting", detail);
    if (this.failures < 3 || now < this.nextRestartAt) {
      return; // ngrok usually heals a short drop by itself
    }
    this.restarts++;
    this.nextRestartAt = now + Math.min(120_000, MONITOR_TICK_MS * 2 ** (this.restarts - 1));
    this.opts.log?.warn(
      `Public tunnel unreachable (${detail ?? "no reply"}); restart ${this.restarts}`,
    );
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        this.opts.restart(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("timed out")),
            this.opts.restartTimeoutMs ?? 90_000,
          );
        }),
      ]);
      this.failures = 1; // give the new tunnel two probes before replacing it again
    } catch (err) {
      this.opts.log?.warn(
        `Tunnel restart ${this.restarts} failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  private async setState(state: TunnelState, detail?: string): Promise<void> {
    if (state === this.state) {
      return;
    }
    this.state = state;
    this.opts.log?.info(`Public tunnel: ${state}${detail ? ` (${detail})` : ""}`);
    await this.opts.publish(state, detail);
  }
}
