import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.D_PERMISSION_SOURCE_ROOT ? resolve(process.env.D_PERMISSION_SOURCE_ROOT) : resolve(here, "../../../../..");
if (process.env.D_PERMISSION_SOURCE_ROOT) assert(root.startsWith(resolve(here, "../artifacts") + "/"));
const runName = process.env.D_PERMISSION_RUN ?? "gateway-permission-abort-recovery";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const {rows: [previous]} = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const fresh = JSON.parse(await readFile(resolve(output, "fresh-process-recovery.json"), "utf8"));
const {replayTranscriptEntries} = await import(pathToFileURL(resolve(root, "src/session/transcript/TranscriptReplay.ts")));
const {ContextStore, validateToolProjection} = await import(pathToFileURL(resolve(root, "src/agent/runtime/context/ContextStore.ts")));
const rows = [];
for (const path of [resolve(previous.root, "before-close.entries.json"), resolve(previous.root, "after-close-recovery.entries.json"), resolve(output, "fresh-process.entries.json")]) {
  const entries = JSON.parse(await readFile(path, "utf8"));
  const messages = replayTranscriptEntries(entries).messages;
  const results = entries.filter(entry => entry.message?.content?.some(block => block.type === "tool_result" && block.toolCallId === "host-probe-call"));
  assert.equal(results.length, 2);
  assert.throws(() => validateToolProjection(messages), /Unpaired tool result: host-probe-call/);
  assert.throws(() => new ContextStore(messages), /Unpaired tool result: host-probe-call/);
  const diagnosticCandidates = results.map(removed => {
    const candidate = replayTranscriptEntries(entries.filter(entry => entry.entryId !== removed.entryId)).messages;
    assert.doesNotThrow(() => validateToolProjection(candidate));
    assert.doesNotThrow(() => new ContextStore(candidate));
    return {removedEntryId: removed.entryId, removedSequence: removed.sequence, validator: "no error", contextConstructor: "no error"};
  });
  rows.push({path, resultEntries: results.map(entry => ({entryId: entry.entryId, sequence: entry.sequence, operationId: entry.runtimeCommit.operationId})),
    turns: entries.filter(entry => entry.type === "turn_result").map(entry => ({turnId: entry.turnId, type: entry.result.type})),
    contextConstructorError: "Unpaired tool result: host-probe-call", diagnosticCandidates});
}
assert.deepEqual(rows[0].resultEntries, rows[1].resultEntries);
assert.deepEqual(rows[0].resultEntries, rows[2].resultEntries);
assert.equal(previous.recovery.requestsBefore, previous.recovery.requestsAfter);
assert.equal(previous.recovery.toolExecutions, previous.mode === "effect abort" ? 1 : 0);
if (previous.mode === "effect abort") {
  assert.equal(previous.effectCounter, "1");
  assert.equal(previous.recovery.effectCounter, "1");
  assert.equal(fresh.effectCounter, "1");
}
assert.equal(fresh.modelRequests, 0);
assert.equal(fresh.toolExecutions, 0);
assert.equal(fresh.factoryCalls, 1);
for (const attempt of [previous.recovery, fresh]) {
  assert.equal(attempt.callerError, null);
  assert.equal(attempt.events.filter(event => event.type === "turn_completed").length, 1);
  assert(attempt.events.some(event => event.type === "error" && event.code === "agent_invalid_state" && event.message.includes("Unpaired tool result: host-probe-call")));
}
const result = {node: process.version, pid: process.pid, rows, sameProcessRecovery: previous.recovery, freshProcessRecovery: {
  pid: fresh.pid, factoryCalls: fresh.factoryCalls, modelRequests: fresh.modelRequests, toolExecutions: fresh.toolExecutions, moduleCalls: fresh.moduleCalls, events: fresh.events,
}, fileEffect: previous.mode === "effect abort" ? {originalExecutions: previous.toolExecutions, original: previous.effectCounter, afterReopen: previous.recovery.effectCounter, afterFreshProcess: fresh.effectCounter} : undefined,
method: "Read-only comparison of three preserved native history snapshots; production replay, validator and ContextStore constructor. Additional in-memory candidates omit either duplicate entry solely to isolate validation; persisted histories unchanged, no Gateway retry with candidates"};
await writeFile(resolve(output, "recovery-history-query.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({snapshots: rows.length, duplicateEntriesUnchanged: true, sameProcessModelRequestDelta: 0, freshProcessModelRequests: fresh.modelRequests, freshProcessFactoryCalls: fresh.factoryCalls, toolExecutions: fresh.toolExecutions, contextConstructorError: rows[0].contextConstructorError}, null, 2));
