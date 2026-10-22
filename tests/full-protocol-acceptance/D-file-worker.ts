import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { createReadFileTool } from "../../src/tool/builtin/readFile.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { PermissionRuntime } from "../../src/permission/index.js";
import { FileHistoryStore } from "../../src/session/filesystem/FileHistoryStore.js";
import { createAgentProjectSessionStorage } from "../../src/session/storage/ProjectSessionStorage.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createSessionEntitySource } from "../../src/session/events/SessionEntitySource.js";
import { createEntityQuery } from "../../src/composition/entityQuery.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

const [mode, root] = process.argv.slice(2) as [string, string];
const scope = { projectId: "D-file-project", sessionId: "D-file-session", actorId: "D-file-actor" };
const store = new RuntimeEntityStore();
const observation = new RuntimeObservation({ ...scope, turnId: "D-file-turn" }, store);
const storage = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: scope.sessionId, observation });
await storage.restore();
const file = join(root, "edited.txt");
const history = new FileHistoryStore({ sessionId: scope.sessionId, observation, backupDir: storage.fileHistoryDir,
  onSnapshotRecorded: (snapshot, kind) => storage.transcript.recordFileHistorySnapshot(scope.sessionId, "D-file-turn", snapshot, kind) });
try {
  if (mode === "save") {
    await writeFile(file, "original bytes");
    const registry = new ToolRegistry(); registry.register(createReadFileTool()); registry.register(createWriteFileTool());
    const runtime = new ToolRuntime(registry, new PermissionRuntime(), undefined, undefined, observation);
    const context: PilotDeckToolRuntimeContext = { sessionId: scope.sessionId, turnId: "D-file-turn", messageId: "D-file-message",
      cwd: root, permissionMode: "bypassPermissions", fileHistory: history, writeSnapshots: new Map(), readFileState: new Map(),
      permissionContext: { mode: "bypassPermissions", cwd: root, additionalWorkingDirectories: [], canPrompt: false,
        bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } } };
    assert.equal((await runtime.execute({ id: "D-read", name: "read_file", input: { file_path: file } }, context)).type, "success");
    const result = await runtime.execute({ id: "D-write", name: "write_file", input: { file_path: file, content: "confirmed new bytes" } }, context);
    assert.equal(result.type, "success", JSON.stringify(result));
    assert.equal(await readFile(file, "utf8"), "confirmed new bytes");
    const page = store.query({ ...scope, entityType: "tool.execution" });
    assert.equal(page.records.filter(row => row.correlation.logicalCallId === "D-write").length, 2);
    const entries = (await storage.events.read()).entries;
    assert.ok(entries.some(entry => entry.type === "file_snapshot_recorded" && entry.turnId === "D-file-turn"));
  } else {
    const entries = (await storage.events.read()).entries;
    history.replayFromTranscript(entries.filter((entry): entry is Extract<typeof entry, { type: "file_snapshot_recorded" }> => entry.type === "file_snapshot_recorded"));
    const rewind = await history.rewind("D-file-message");
    assert.deepEqual(rewind.filesChanged, [file]);
    assert.equal(await readFile(file, "utf8"), "original bytes");
    const query = createEntityQuery({ authorize: async () => scope,
      resolve: async bound => [createSessionEntitySource({ scope, reader: storage.events, durability: "durable" }), store.source(bound)] });
    const page = await query({ ...scope, entityType: "session.file.rewind" });
    assert.deepEqual(page.records.map(row => (row.data.entityChange as { phase: string }).phase), ["started", "confirmed"]);
  }
  process.stdout.write(`D_FILE_RESULT ${JSON.stringify({ mode, pid: process.pid, bytes: await readFile(file, "utf8") })}\n`);
} finally { await storage.dispose(); }
