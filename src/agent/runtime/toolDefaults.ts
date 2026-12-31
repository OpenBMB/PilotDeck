import { mkdir } from "node:fs/promises";
import path from "node:path";

export function sessionWorkDirectory(projectRoot: string, sessionId: string): string {
  const normalized = sessionId.normalize("NFKC").replace(/[^a-zA-Z0-9._-]+/g, "-");
  const segment = normalized.replace(/^[-.]+|[-.]+$/g, "").slice(0, 96) || "unknown";
  return path.join(path.resolve(projectRoot), ".pilotdeck", "work", segment);
}

export function buildTurnEnvironment(
  baseEnv: NodeJS.ProcessEnv | undefined,
  projectRoot: string,
  sessionId: string,
  turnId: string,
  platform = process.platform,
): NodeJS.ProcessEnv {
  const cwd = sessionWorkDirectory(projectRoot, sessionId);
  const env = { ...(baseEnv ?? process.env) };
  // Windows environment keys are case-insensitive; do not pass stale aliases.
  if (platform === "win32") {
    const ownedKeys = new Set([
      "PILOTDECK_PROJECT_DIR", "PILOTDECK_SESSION_ID", "PILOTDECK_TURN_ID",
      "PILOTDECK_WORK_DIR", "TMPDIR", "TMP", "TEMP",
    ]);
    for (const key of Object.keys(env)) {
      if (ownedKeys.has(key.toUpperCase())) delete env[key];
    }
  }
  return {
    ...env,
    PILOTDECK_PROJECT_DIR: path.resolve(projectRoot),
    PILOTDECK_SESSION_ID: sessionId,
    PILOTDECK_TURN_ID: turnId,
    PILOTDECK_WORK_DIR: cwd,
    TMPDIR: cwd,
    TMP: cwd,
    TEMP: cwd,
  };
}

export async function prepareTurnEnvironment(
  baseEnv: NodeJS.ProcessEnv | undefined,
  projectRoot: string,
  sessionId: string,
  turnId: string,
): Promise<NodeJS.ProcessEnv> {
  const env = buildTurnEnvironment(baseEnv, projectRoot, sessionId, turnId);
  await mkdir(env.PILOTDECK_WORK_DIR!, { recursive: true });
  return env;
}
