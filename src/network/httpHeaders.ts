import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

let packageVersion: string | undefined;

function validVersion(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9.+_-]{0,79}$/.test(value);
}

export function requestAppVersion(env: NodeJS.ProcessEnv = process.env): string {
  if (validVersion(env.PILOTDECK_VERSION)) return env.PILOTDECK_VERSION;
  if (packageVersion) return packageVersion;
  // Works from both src/network and dist/src/network, without using the user's cwd.
  let directory = dirname(fileURLToPath(import.meta.url));
  for (let depth = 0; depth < 5; depth++, directory = dirname(directory)) {
    try {
      const pkg = JSON.parse(readFileSync(join(directory, "package.json"), "utf8"));
      if (pkg.name === "pilotdeck" && validVersion(pkg.version)) return packageVersion = pkg.version;
    } catch { /* continue towards the application root */ }
  }
  return packageVersion = "0.0.0";
}

/** Respect configured headers, including a custom User-Agent, regardless of casing. */
export function providerHeaders(overrides?: HeadersInit, defaults?: HeadersInit): Record<string, string> {
  const headers = new Headers(defaults);
  headers.set("user-agent", `PilotDeck/${requestAppVersion()}`);
  new Headers(overrides).forEach((value, name) => headers.set(name, value));
  return Object.fromEntries(headers);
}

// Keep routing consistent within this process without storing or transmitting local session IDs.
const goRoutingKey = randomBytes(32);

export function openCodeGoSession(baseUrl: string, sessionId?: unknown): string | undefined {
  const url = URL.parse(baseUrl);
  if (url?.origin !== "https://opencode.ai" || !/^\/inference\/go(?:\/|$)/.test(url.pathname)) return;
  return typeof sessionId === "string" && sessionId.length > 0
    ? createHmac("sha256", goRoutingKey).update(sessionId).digest("base64url")
    : randomUUID();
}
