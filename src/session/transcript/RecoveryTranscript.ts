import { readFile, writeFile } from "node:fs/promises";
import type { AgentTranscriptEntry } from "./TranscriptEntry.js";
import { activeTranscriptEntries } from "./CompactSnapshot.js";

/** Preserve physical line numbers while exposing only the active branch. */
export async function writeRecoveryTranscript(transcriptPath: string): Promise<string> {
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
  const recoveryPath = `${transcriptPath}.active.jsonl`;
  await writeFile(recoveryPath, entries.map(entry => entry && active.has(entry)
    ? JSON.stringify(entry) : "").join("\n"), { encoding: "utf8", mode: 0o600 });
  return recoveryPath;
}
