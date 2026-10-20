import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = process.env.D_PERMISSION_SOURCE_ROOT ? resolve(process.env.D_PERMISSION_SOURCE_ROOT) : resolve(here, "../../../../..");
if (process.env.D_PERMISSION_SOURCE_ROOT) assert(root.startsWith(resolve(here, "../artifacts") + "/"));
const runName = process.env.D_PERMISSION_RUN ?? "gateway-permission-abort-stacks";
assert(/^[a-z0-9-]+$/.test(runName));
const output = resolve(here, "../artifacts", runName);
const { observations } = JSON.parse(await readFile(resolve(output, "stack-observations.json"), "utf8"));
const productionStackFrames = observations.flatMap(row => [row.stack, row.error].filter(value => typeof value === "string").flatMap(value => value.split("\n"))).filter(line => line.includes("/src/"));
assert(productionStackFrames.every(line => line.includes(root + "/src/")), "Unexpected production source root in observed stacks");
const { rows: [previous] } = JSON.parse(await readFile(resolve(output, "summary.json"), "utf8"));
const { createAgentProjectSessionStorage } = await import(pathToFileURL(resolve(root, "src/session/storage/ProjectSessionStorage.ts")));
const { replayTranscriptEntries } = await import(pathToFileURL(resolve(root, "src/session/transcript/TranscriptReplay.ts")));
const { validateToolProjection } = await import(pathToFileURL(resolve(root, "src/agent/runtime/context/ContextStore.ts")));
const toolResults = message => message?.content?.filter(block => block.type === "tool_result" && block.toolCallId === "host-probe-call") ?? [];
const requests = observations.filter(row => row.kind === "sidecar.module.enter" && row.payload?.operation === "persist_message" && toolResults(row.payload.message).length);
const validations = observations.filter(row => row.kind === "ContextStore.validate.enter" && row.args[0].messages.some(message => toolResults(message).length));
const rejected = observations.filter(row => row.kind === "sidecar.module.rejected" && row.payload?.operation === "persist_message" && toolResults(row.payload.message).length);
const writes = observations.filter(row => row.kind === "JsonlTranscriptWriter.recordDurableMessage.enter" && toolResults(row.args[2]).length);
const completed = observations.find(row => row.kind === "gateway.event" && row.event.type === "turn_completed");
const dispose = observations.find(row => row.kind === "dispose.enter");
assert.equal(requests.length, 2);
assert.equal(validations.length, 2);
assert.equal(rejected.length, 2);
assert.equal(writes.length, 2);
assert(validations[0].stack.includes("applyToolResultMessages.ts:50"));
assert(validations[1].stack.includes("TurnFinalizer.complete"));
assert(rejected[1].stack.includes("commitInterruptedToolResults"));
assert.equal(observations.filter(row => row.kind === "CommitLedger.close.enter").length, 0);
assert.equal(observations.filter(row => row.kind === "ContextStore.validate.threw").length, 0);
assert.equal(new Set(validations.map(row => row.contextId)).size, 1);
assert(validations.every(row => row.revision === 1 && row.messages.every(message => !toolResults(message).length)));
assert.equal(observations.filter(row => row.kind === "ContextStore.apply.enter" && row.args[0].messages.some(message => toolResults(message).length)).length, 0);
assert(rejected.every(row => row.error === "SidecarAbortError: Sidecar module call aborted."));
assert.equal(previous.toolExecutions, previous.mode === "effect abort" ? 1 : 0);
assert.equal(previous.modelRequests, 1);
const fileEffect = observations.find(row => row.kind === "tool.effect.observed");
if (previous.mode === "effect abort") {
  assert(fileEffect);
  assert.equal(fileEffect.value, "1");
  assert.equal(await readFile(fileEffect.effectPath, "utf8"), "1");
  assert(fileEffect.index < rejected[0].index);
  assert(fileEffect.stack.includes("ToolRuntime.execute"));
  assert.equal(previous.permissionDecisions.length, 1);
  assert.equal(previous.permissionDecisions[0].decision.type, "allow");
}

const storage = createAgentProjectSessionStorage({projectRoot: previous.root, pilotHome: previous.root, sessionId: "tcp-deployment-session"});
let result;
try {
  const { entries } = await storage.restore();
  const messages = entries.filter(entry => toolResults(entry.message).length);
  assert.equal(messages.length, 2);
  assert.equal(entries.filter(entry => entry.type === "tool_result").length, 0);
  const joins = [];
  for (let index = 0; index < requests.length; index++) {
    const request = requests[index];
    const entry = messages.find(message => message.runtimeCommit?.operationId === request.payload.commitOperationId);
    assert(entry);
    assert((await storage.transcript.queryCommitEntries(request.payload.commitOperationId)).some(message => message.entryId === entry.entryId));
    const commit = observations.find(row => row.kind === "runtime.record" && row.args[1] === "operation.committed" && row.args[2].receipt.receiptId === entry.runtimeCommit.receiptId);
    assert(commit);
    assert(validations[index].index < request.index && request.index < rejected[index].index);
    assert(rejected[index].index < writes[index].index && writes[index].index < commit.index);
    assert(commit.index < completed.index && completed.index < dispose.index);
    joins.push({
      summary: toolResults(entry.message)[0].raw.error.message, sequence: entry.sequence,
      entryId: entry.entryId, commitOperationId: request.payload.commitOperationId, receiptId: entry.runtimeCommit.receiptId,
      validationIndex: validations[index].index, revision: validations[index].revision,
      requestIndex: request.index, rejectionIndex: rejected[index].index, writeIndex: writes[index].index, commitIndex: commit.index,
      validationStack: validations[index].stack, rejectedStack: rejected[index].stack, hostWriterStack: writes[index].stack,
    });
  }
  assert.equal(joins[0].summary, "Tool execution cancelled.");
  assert.equal(joins[1].summary, "Model error interrupted tool execution.");
  assert(rejected[1].index < writes[0].index);
  let replayProjectionError = null;
  try { validateToolProjection(replayTranscriptEntries(entries).messages); }
  catch (error) { replayProjectionError = error.message; }
  assert.equal(replayProjectionError, "Unpaired tool result: host-probe-call");
  result = {
    node: process.version, sourceRoot: root, productionStackFrameCount: productionStackFrames.length, pid: process.pid, observationCount: observations.length,
    method: "Fresh-process native transcript restore, real commit query and replay validation joined to stack observation indices; prototype wrappers call original methods",
    toolExecutions: previous.toolExecutions, modelRequests: previous.modelRequests,
    rawToolResultCount: entries.filter(entry => entry.type === "tool_result").length,
    fileEffect: fileEffect ? {index: fileEffect.index, path: fileEffect.effectPath, value: fileEffect.value, toolCallId: fileEffect.toolCallId, stack: fileEffect.stack} : undefined,
    operationStates: entries.filter(entry => entry.type === "agent_loop_operation_terminal").map(entry => ({sequence: entry.sequence, operationId: entry.operationId, outcome: entry.outcome})),
    gatewayCompletionIndex: completed.index, disposeStartIndex: dispose.index,
    resultContextApplyCount: 0, runValidationFailureCount: 0, commitLedgerCloseCount: 0,
    results: joins, replayProjectionError,
  };
} finally { await storage.dispose(); }
await writeFile(resolve(output, "stack-receipt-query.json"), JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify({...result, results: result.results.map(({validationStack, rejectedStack, hostWriterStack, ...summary}) => summary)}, null, 2));
