import assert from 'node:assert/strict';
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {SessionRuntime} from '../../../../src/session/events/SessionRuntime.ts';
import {replayTranscriptEntries} from '../../../../src/session/transcript/TranscriptReplay.ts';
import {ContextStore, validateCompletedToolProjection} from '../../../../src/agent/runtime/context/ContextStore.ts';
import {MessageProjector} from '../../../../src/context/projection/MessageProjector.ts';
import {SessionAgentLoopOperationLedger} from '../../../../src/agent/modules/transport/sessionOperationLedger.ts';

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(here, '../D/artifacts/pending-crash-same-root-recovery');
const output = process.argv[2];
const reads = new Map();
async function read(path) {
  const value = await readFile(path, 'utf8');
  reads.set(path, value);
  return value;
}
const json = async path => JSON.parse(await read(path));
const reports = [];
for (const id of ['A', 'B']) {
  const directory = resolve(source, id);
  const originalText = await read(resolve(directory, 'before.transcript.jsonl'));
  const old = originalText.trim().split('\n').map(line => JSON.parse(line));
  const entries = await json(resolve(directory, 'after.entries.json'));
  const result = await json(resolve(directory, 'result.json'));
  const wire = (await read(resolve(directory, 'stdio-module-calls.jsonl'))).trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(wire, result.calls);
  assert.equal(result.child.exitCode, 0);
  const originalSessionText = await read(result.transcriptPath);
  const canonical = originalSessionText.trim().split('\n').map(line => JSON.parse(line));
  assert(originalSessionText.startsWith(originalText));
  assert.deepEqual(canonical, entries);
  assert.deepEqual(entries.slice(0, old.length), old);
  const runtime = new SessionRuntime();
  runtime.restore(entries);
  const replay = replayTranscriptEntries(entries);
  new ContextStore(replay.messages);
  validateCompletedToolProjection(replay.messages);
  const oldReplay = replayTranscriptEntries(old);
  const projectedOld = new MessageProjector().project({messages: oldReplay.messages});
  const start = old.find(entry => entry.type === 'agent_loop_operation_started');
  const ledger = new SessionAgentLoopOperationLedger({sessionId: start.sessionId,
    transcript: {recordSessionEvent: () => {throw Error('read-only ledger must not write');}}, restoredEntries: entries});
  const recovery = ledger.recover(start);
  assert.equal(recovery.state, id === 'A' ? 'result_unknown' : 'terminal');
  const facts = old.filter(entry => entry.type === 'tool_result');
  assert.equal(facts.length, 1);
  const fact = facts[0];
  assert.equal(fact.result.type, 'success');
  assert.equal(result.modelRequests.length, 1);
  assert.equal(result.toolCalls.length, 0);
  assert.equal(result.decisions.length, 0);
  assert.equal(result.provider.writes.length, 0);
  assert.equal(result.callerError, null);
  assert.equal(result.effectBefore, `D session ${id} effect\n`);
  assert.equal(result.effectAfter, result.effectBefore);
  const binding = result.provider.bindings.find(value => value.sessionKey === start.sessionId);
  assert.equal(await read(resolve(binding.storage.workspace, 'cross-session-effect.txt')), result.effectBefore);
  const added = entries.slice(old.length);
  assert.equal(added.filter(entry => entry.type === 'tool_result').length, 0);
  assert.equal(result.calls.filter(call => call.kind === 'request' && call.call.payload?.operation === 'execute_batch').length, 0);
  const visible = result.modelRequests.flatMap(request => request.messages).flatMap(message => message.content)
    .filter(block => block.type === 'tool_result' && block.toolCallId === fact.result.toolCallId);
  assert.equal(visible.length, 1);
  const projectedResults = projectedOld.messages.flatMap(message => message.content)
    .filter(block => block.type === 'tool_result' && block.toolCallId === fact.result.toolCallId);
  assert.deepEqual(projectedResults, visible);
  const saved = added.filter(entry => entry.type === 'tool_result_message');
  const newTurn = added.find(entry => entry.type === 'turn_result' && entry.turnId === result.newTurnId);
  assert.equal(newTurn.result.type, 'success');
  const receipts = entries.filter(entry => entry.runtimeCommit);
  let synthetic = null;
  if (id === 'A') {
    assert.equal(old.filter(entry => entry.type === 'tool_result_message').length, 0);
    assert.equal(projectedOld.warnings.filter(warning => warning.code === 'tool_result_injected').length, 1);
    assert.deepEqual(visible[0].content, [{type: 'text', text: '[result truncated]'}]);
    assert.equal(visible[0].raw, undefined);
    assert.equal(saved.length, 1);
    const entry = saved[0];
    const block = entry.message.content.find(value => value.type === 'tool_result');
    assert.equal(block.toolCallId, fact.result.toolCallId);
    assert.equal(block.raw.type, 'error');
    assert.equal(block.raw.error.message, 'Model error interrupted tool execution.');
    assert.equal(entry.turnId, result.newTurnId);
    const request = added.find(value => value.type === 'model_request');
    assert(entry.sequence > request.sequence);
    assert(receipts.some(value => value.entryId === entry.entryId && value.runtimeCommit.receiptId === entry.runtimeCommit.receiptId));
    assert(wire.some(call => call.kind === 'response' && call.response.payload?.receipt?.receiptId === entry.runtimeCommit.receiptId));
    synthetic = {entryId: entry.entryId, sequence: entry.sequence, receiptId: entry.runtimeCommit.receiptId,
      turnId: entry.turnId, resultType: block.raw.type, error: block.raw.error, modelRequestSequence: request.sequence,
      receiptReceivedByChild: true};
  } else {
    assert.equal(saved.length, 0);
    assert.deepEqual(visible[0].raw, fact.result);
    assert.equal(projectedOld.warnings.filter(warning => warning.code === 'tool_result_injected').length, 0);
  }
  reports.push({id, originalEntries: old.length, finalEntries: entries.length, oldOperation: recovery.state,
    rawFact: {entryId: fact.entryId, sequence: fact.sequence, type: fact.result.type, toolCallId: fact.result.toolCallId},
    actualSavedModelResult: visible[0], projectorWarnings: projectedOld.warnings, synthetic,
    newTurn: newTurn.result.type, eventLogAndDomainRestore: 'accepted', completedPairing: 'accepted',
    replayDiagnostics: replay.diagnostics, newToolExecution: 0, newFacts: 0, fileUnchanged: true,
    originalPrefixUnchanged: true, canonicalMatchesSavedAfter: true,
    sourceGatewayPid: result.pid, sourceChildPid: result.child.pid, sourceChildExitCode: result.child.exitCode});
}
for (const [path, before] of reads) assert.equal(await readFile(path, 'utf8'), before);
const report = {pid: process.pid, node: process.version, reports, checkedFiles: reads.size,
  sourceUnchangedDuringVerification: true,
  limitation: 'Read-only independent verification of saved D process evidence; deterministic model, no new recovery execution, provider HTTP, nsjail, repair, old-operation settlement or production acceptance.'};
if (output) {
  const target = resolve(here, output);
  assert(target.startsWith(here + '/'));
  await mkdir(dirname(target), {recursive: true});
  await writeFile(target, JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify(report, null, 2));
