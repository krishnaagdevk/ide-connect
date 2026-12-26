import type { Listener } from "@ngrok/ngrok";
import { formatNgrokLoadError } from "./ngrokErrors.js";

interface NgrokSdk {
  forward(config: {
    addr: number;
    authtoken: string;
    domain?: string;
    force_new_session?: boolean;
    onStatusChange?: (status: string) => void;
  }): Promise<Listener>;
  kill(): Promise<void>;
}

let loadPromise: Promise<NgrokSdk> | undefined;

export function getNgrok(): Promise<NgrokSdk> {
  loadPromise ??= loadNgrokModule();
  return loadPromise;
}

export function setNgrokForTests(sdk: NgrokSdk | undefined): void {
  loadPromise = sdk && Promise.resolve(sdk);
}

async function loadNgrokModule(): Promise<NgrokSdk> {
  try {
    const ngrok = await import("@ngrok/ngrok");
    if (typeof ngrok.forward !== "function") {
      throw new Error(
        "ngrok module loaded but forward() is unavailable (native binding missing for this platform).",
      );
    }
    return ngrok as unknown as NgrokSdk;
  } catch (err: unknown) {
    throw new Error(formatNgrokLoadError(err));
  }
}
