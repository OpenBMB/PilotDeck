import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const runName = process.env.D_PERMISSION_RUN ?? "gateway-permission-observation";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const { createAgentProjectSessionStorage } = await import(pathToFileURL(resolve(root, "src/session/storage/ProjectSessionStorage.ts")));
const summary = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const rows = [];
for (const row of summary.rows) {
  const storage = createAgentProjectSessionStorage({projectRoot: row.root, pilotHome: row.root, sessionId: "tcp-deployment-session"});
  try {
    const restored = await storage.restore();
    const entries = restored.entries;
    const facts = entries.filter(e => e.type === "tool_call" || e.type === "tool_result");
    const messageWrites = row.moduleCalls.filter(c => c.payload?.operation === "persist_message" && c.payload.message?.content?.some(b => b.type === "tool_result" && b.toolCallId === "host-probe-call"));
    const messageQueries = [];
    for (const call of messageWrites) {
      const receipt = call.response.payload.receipt;
      const queried = await storage.transcript.queryCommitEntries(receipt.operationId);
      assert.deepEqual(queried.map(e => e.entryId), receipt.entries.map(e => e.entryId));
      messageQueries.push({operationId: receipt.operationId, receiptId: receipt.receiptId, types: queried.map(e => e.type), sequences: queried.map(e => e.sequence), toolCallIds: queried.flatMap(e => e.message?.content?.filter(b => b.type === "tool_result").map(b => b.toolCallId) ?? [])});
    }
    const prepares = row.moduleCalls.filter(c => c.payload?.operation === "prepare");
    const laterRequestHasToolResult = prepares.slice(1).some(c => c.payload.request?.messages?.some(m => m.content?.some(b => b.type === "tool_result" && b.toolCallId === "host-probe-call")));
    rows.push({
      mode: row.mode,
      decisionCalls: row.permissionDecisions.length,
      durableFinalDecisions: entries.filter(e => e.type === "permission_completed").map(e => e.decision),
      effectCount: row.toolExecutions,
      gatewayRequests: row.events.filter(e => e.type === "permission_request").length,
      completedCapabilityBatches: row.moduleCalls.filter(c => c.payload?.operation === "execute_batch").length,
      facts: facts.map(e => ({type: e.type, sequence: e.sequence, toolCallId: e.call?.id ?? e.result?.toolCallId, runtimeCommit: e.runtimeCommit ?? null})),
      directToolReceiptTypes: (await storage.transcript.queryCommitEntries("host-probe-call")).map(e => e.type),
      messageQueries, laterRequestHasToolResult,
      turnReceiptTypes: (await storage.transcript.queryCommitEntries("tcp-deployment-run:result")).map(e => e.type),
      modelRequestSequences: entries.filter(e => e.type === "model_request").map(e => e.sequence),
    });
  } finally { await storage.dispose(); }
}
const result = {node: process.version, pid: process.pid, method: "Fresh process, production storage restore and queryCommitEntries against retained real Gateway/TCP run histories", rows};
await writeFile(resolve(output, "receipt-query.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
