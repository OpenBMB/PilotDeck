import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/unknown-jsonl-observation");
const { SessionAgentLoopOperationLedger } = await import(pathToFileURL(resolve(root, "src/agent/modules/transport/sessionOperationLedger.ts")));
const { JsonlTranscriptWriter } = await import(pathToFileURL(resolve(root, "src/session/transcript/JsonlTranscriptWriter.ts")));
const summary = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const rows = [];
for (const previous of summary.rows) {
  const entries = (await readFile(previous.jsonl, "utf8")).split("\n").filter(Boolean).map(line => JSON.parse(line));
  const started = entries.find(entry => entry.type === "agent_loop_operation_started");
  const writer = new JsonlTranscriptWriter({path: previous.jsonl});
  const ledger = new SessionAgentLoopOperationLedger({sessionId: started.sessionId, transcript: writer, restoredEntries: entries});
  const recovery = ledger.recover(started);
  const receipts = await writer.queryCommitEntries("D-turn:result");
  assert.equal(recovery.state, previous.recoveryAfterReopen);
  assert.deepEqual(receipts.map(entry => entry.type), previous.reopenedTurnReceiptTypes);
  rows.push({mode: previous.mode, recovered: recovery.state, turnReceiptTypes: receipts.map(entry => entry.type)});
  await writer.close();
}
const result = {node: process.version, pid: process.pid, method: "Separate Node invocation reconstructs ledger from existing JSONL and queries turn receipts; no session.submit, sidecar replay, or external effect", rows};
await writeFile(resolve(output, "fresh-process-restore.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
