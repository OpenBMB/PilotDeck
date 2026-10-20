import { cp, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function saveNativeTranscriptEvidence(input: {
  chatDir: string;
  artifactDir: string;
  stage: string;
  temporaryRoot: string;
}): Promise<void> {
  const destination = join(input.artifactDir, "native-transcript", input.stage);
  await mkdir(destination, { recursive: true });
  const startedAt = new Date().toISOString();
  // Copy original bytes without opening a second persistence writer or repairing JSONL.
  await cp(input.chatDir, join(destination, "chat"), { recursive: true, errorOnExist: true, force: false });
  const paths = await readdir(join(destination, "chat"), { recursive: true });
  await writeFile(join(destination, "snapshot.json"), JSON.stringify({
    stage: input.stage, source: input.chatDir, temporaryRoot: input.temporaryRoot,
    startedAt, finishedAt: new Date().toISOString(), paths,
    consistency: "Read-only file copy; live pre-abort snapshot is not an atomic writer checkpoint. Original bytes retained, including partial JSONL tails.",
  }, null, 2));
}
