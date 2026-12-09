import { readFile, stat, writeFile } from "node:fs/promises";
import type { AgentTranscriptEntry } from "./TranscriptEntry.js";
import { activeTranscriptEntries } from "./CompactSnapshot.js";

const recoveryVersions = new Map<string, string>();

/** Preserve physical line numbers while exposing only the active branch. */
export async function writeRecoveryTranscript(transcriptPath: string): Promise<string> {
  const recoveryPath = `${transcriptPath}.active.jsonl`;
  const sourceStat = await stat(transcriptPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return undefined;
    throw error;
  });
  const version = sourceStat
    ? `${sourceStat.dev}:${sourceStat.ino}:${sourceStat.size}:${sourceStat.mtimeMs}:${sourceStat.ctimeMs}`
    : "missing";
  if (recoveryVersions.get(transcriptPath) === version) {
    const exists = await stat(recoveryPath).then(() => true).catch(() => false);
    if (exists) return recoveryPath;
  }
  const content = await readFile(transcriptPath, "utf8").catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  const lines = content.split(/\r?\n/);
  const entries = lines.map(line => {
    try {
      return JSON.parse(line) as AgentTranscriptEntry;
    } catch {
      return undefined;
    }
  });
  const active = new Set(activeTranscriptEntries(entries.filter(
    (entry): entry is AgentTranscriptEntry => entry !== undefined && typeof entry.sequence === "number",
  )));
  const output = entries.map(entry => entry && active.has(entry)
    ? JSON.stringify(entry) : "").join("\n");
  await writeFile(recoveryPath, output, { encoding: "utf8", mode: 0o600 });
  recoveryVersions.set(transcriptPath, version);
  return recoveryPath;
}
