import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/gateway-permission-trace-observation");
const { queryRuntimeTrace } = await import(pathToFileURL(resolve(root, "src/agent/runtime/observation/TraceStore.ts")));
const { createAgentProjectSessionStorage } = await import(pathToFileURL(resolve(root, "src/session/storage/ProjectSessionStorage.ts")));
const { replayTranscriptEntries } = await import(pathToFileURL(resolve(root, "src/session/transcript/TranscriptReplay.ts")));
const { validateToolProjection } = await import(pathToFileURL(resolve(root, "src/agent/runtime/context/ContextStore.ts")));
const summary = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const rows = [];
for (const previous of summary.rows) {
  const trace = await queryRuntimeTrace({root: resolve(output, "traces", previous.mode)}, {
    workspaceId: "D-observation-audit", sessionId: "tcp-deployment-session", turnId: "tcp-deployment-run",
  });
  const storage = createAgentProjectSessionStorage({projectRoot: previous.root, pilotHome: previous.root, sessionId: "tcp-deployment-session"});
  try {
    const {entries} = await storage.restore();
    const toolFacts = entries.filter(e => e.type === "tool_call" || e.type === "tool_result");
    const resultMessages = entries.filter(e => e.message?.content?.some(b => b.type === "tool_result" && b.toolCallId === "host-probe-call"));
    const joins = [];
    for (const message of resultMessages) {
      const receipt = message.runtimeCommit;
      assert(receipt);
      const commits = trace.records.filter(r => r.name === "operation.committed" && r.data.receipt?.receiptId === receipt.receiptId);
      const links = trace.records.filter(r => r.name === "context.commit-linked" && r.data.receipt?.receiptId === receipt.receiptId);
      const mutations = trace.records.filter(r => r.name === "operation.applied" && r.data.receipt?.commitReceiptId === receipt.receiptId);
      const queried = await storage.transcript.queryCommitEntries(receipt.operationId);
      assert(queried.some(e => e.entryId === message.entryId));
      assert(commits.every(r => r.data.receipt.entries.some(e => e.entryId === message.entryId)));
      joins.push({
        receiptId: receipt.receiptId, commitOperationId: receipt.operationId, entryId: message.entryId,
        sequence: message.sequence, queryKinds: queried.map(e => e.type),
        toolCallIds: message.message.content.filter(b => b.type === "tool_result").map(b => b.toolCallId),
        resultSummaries: message.message.content.filter(b => b.type === "tool_result").map(b => ({toolCallId: b.toolCallId, isError: b.isError, rawError: b.raw?.error, text: b.content?.filter(c => c.type === "text").map(c => c.text).join("\n")})),
        operationCommittedCount: commits.length, contextCommitLinkedCount: links.length,
        mutations: mutations.map(r => ({eventId: r.eventId, actor: r.data.attribution?.actor, operationId: r.data.receipt.operationId,
          commitReceiptId: r.data.receipt.commitReceiptId, correlation: r.correlation})),
      });
    }
    if (previous.mode !== "ask abort") {
      assert.equal(joins.length, 1);
      assert.equal(joins[0].contextCommitLinkedCount, 1);
      assert.equal(joins[0].mutations.length, 1);
      assert.equal(joins[0].mutations[0].actor, "M16.tool-projection");
    }
    const replay = replayTranscriptEntries(entries);
    let replayProjectionError = null;
    try { validateToolProjection(replay.messages); }
    catch (error) { replayProjectionError = error.message; }
    rows.push({
      mode: previous.mode, completeness: trace.completeness, reconstructable: trace.reconstructable, reasons: trace.reasons,
      traceRecords: trace.records.length, traceIds: [...new Set(trace.records.map(r => r.correlation.traceId))],
      rawFacts: toolFacts.map(e => ({type: e.type, sequence: e.sequence, toolCallId: e.call?.id ?? e.result?.toolCallId, runtimeCommit: e.runtimeCommit ?? null})),
      capturedResultMessages: previous.moduleCalls.filter(c => c.payload?.operation === "persist_message" && c.payload.message?.content?.some(b => b.type === "tool_result")).length,
      finalResultMessages: joins,
      directToolReceiptCount: (await storage.transcript.queryCommitEntries("host-probe-call")).length,
      explicitToolCorrelationRecords: trace.records.filter(r => r.correlation.operationId === "host-probe-call" || r.correlation.logicalCallId === "host-probe-call").length,
      replayProjectionError,
    });
  } finally { await storage.dispose(); }
}
const result = {node: process.version, pid: process.pid, method: "Fresh-process production trace query + transcript restore + commit entry query; joins actual receipt IDs without synthesizing correlation", rows};
await writeFile(resolve(output, "trace-receipt-links.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(rows.map(r => ({mode: r.mode, records: r.traceRecords, completeness: r.completeness, reasons: r.reasons, messages: r.finalResultMessages.length, M16Links: r.finalResultMessages.flatMap(m => m.mutations).length, rawFactReceiptCount: r.rawFacts.filter(f => f.runtimeCommit).length, capturedMessages: r.capturedResultMessages})), null, 2));
