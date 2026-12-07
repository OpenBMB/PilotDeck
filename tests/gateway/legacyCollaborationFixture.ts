import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { sanitizeSessionIdForPath } from "../../src/session/index.js";
import type { TaskRecord } from "../../src/agent/collaboration/journal.js";

// A session interrupted before the two-field dispatch protocol was introduced.
export async function seedLegacyCollaboration(
  projectRecord: string,
  session: string,
) {
  const chats = join(projectRecord, "chats");
  await mkdir(chats, { recursive: true });
  const prior: TaskRecord = {
    id: randomUUID(),
    key: "prior",
    turn: "prior-turn",
    role: "local",
    state: "queued",
    providerModel: "test/local",
    description: "Pending local work",
    report: "",
    outputs: [],
    depends: [],
    releases: [],
    assignmentDigest: "",
    generated: {},
    materials: {},
    baseline: {},
  };
  await writeFile(
    join(
      chats,
      sanitizeSessionIdForPath(session) + ".jsonl.collaboration.json",
    ),
    JSON.stringify([prior]),
  );
}
