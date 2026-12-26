import type { Listener } from "@ngrok/ngrok";
import { getNgrok } from "./loadNgrok.js";
import type { Logger } from "../logger.js";
import type { PublicTunnelHandle } from "../tunnel/types.js";

export interface NgrokTunnelOptions {
  authtoken: string;
  /** Reserved ngrok domain / static hostname (e.g. my-app.ngrok-free.app) */
  staticDomain?: string;
  /** When false (default), failing to bind `staticDomain` throws instead of falling back to a random URL. */
  allowEphemeralFallback?: boolean;
  /** ngrok lost ("closed") or regained ("connected") its connection. */
  onStatusChange?: (status: string) => void;
}

export type NgrokDomainMode = "static" | "ephemeral";

export interface NgrokTunnelHandle extends PublicTunnelHandle {
  publicBaseUrl: string;
  domainMode: NgrokDomainMode;
}

const STATIC_DOMAIN_BACKOFFS_MS = [2_000, 4_000, 8_000];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** A dead session may never answer; don't let that block a restart. */
async function settleWithin(work: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([work, new Promise((resolve) => (timer = setTimeout(resolve, ms)))]);
  } finally {
    clearTimeout(timer);
  }
}

export async function startNgrokTunnel(
  localPort: number,
  options: NgrokTunnelOptions,
  log: Logger,
): Promise<NgrokTunnelHandle> {
  const authtoken = options.authtoken?.trim();
  if (!authtoken) {
    throw new Error("ngrok authtoken is not configured");
  }

  const staticDomain = options.staticDomain?.trim();

  if (staticDomain) {
    log.info(`ngrok static domain requested: ${staticDomain}`);
    for (let attempt = 0; attempt <= STATIC_DOMAIN_BACKOFFS_MS.length; attempt++) {
      try {
        return await connectNgrok(localPort, options, log, staticDomain, "static");
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        log.error(
          `ngrok static domain attempt ${attempt + 1} failed (${staticDomain}): ${message}`,
        );
        if (attempt < STATIC_DOMAIN_BACKOFFS_MS.length) {
          const delay = STATIC_DOMAIN_BACKOFFS_MS[attempt];
          log.info(`Retrying ngrok static domain in ${delay / 1000}s…`);
          await sleep(delay);
        }
      }
    }
    if (!options.allowEphemeralFallback) {
      throw new Error(
        `Could not bind ngrok static domain "${staticDomain}". ` +
          `Random ephemeral fallback is disabled (enable ideconnect.ngrok.allowEphemeralFallback to allow it).`,
      );
    }
    log.info("Falling back to ephemeral ngrok URL…");
  }

  return connectNgrok(localPort, options, log, undefined, "ephemeral");
}

async function connectNgrok(
  localPort: number,
  options: NgrokTunnelOptions,
  log: Logger,
  domain: string | undefined,
  domainMode: NgrokDomainMode,
): Promise<NgrokTunnelHandle> {
  let listener: Listener;
  try {
    const ngrok = await getNgrok();
    listener = await ngrok.forward({
      addr: localPort,
      authtoken: options.authtoken.trim(),
      // The SDK caches one session per process and keeps handing it out after it died
      // ("failed to open muxado stream"), so every start must ask for a fresh one.
      force_new_session: true,
      ...(options.onStatusChange ? { onStatusChange: options.onStatusChange } : {}),
      ...(domain ? { domain } : {}),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    if (/authtoken|auth token|401|403/i.test(message)) {
      throw new Error(`ngrok authentication failed: ${message}`);
    }
    if (domain) {
      throw new Error(message);
    }
    throw new Error(message.startsWith("ngrok") ? message : `ngrok could not start: ${message}`);
  }

  const publicBaseUrl = listener.url()?.replace(/\/$/, "");
  if (!publicBaseUrl) {
    await listener.close();
    throw new Error("ngrok did not return a public URL");
  }

  const connectorUrl = `${publicBaseUrl}/mcp`;
  log.info("ngrok started");
  log.info(`ngrok domain mode: ${domainMode}`);
  log.info(`Public URL: ${connectorUrl}`);

  return {
    publicBaseUrl,
    connectorUrl,
    provider: "ngrok",
    domainMode,
    async stop() {
      // Closing the listener leaves the session online, still holding the static domain.
      for (const close of [() => listener.close(), async () => (await getNgrok()).kill()]) {
        try {
          await settleWithin(close(), 3_000);
        } catch (err: unknown) {
          log.warn(`ngrok stop: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      log.info("ngrok stopped");
    },
  };
}
