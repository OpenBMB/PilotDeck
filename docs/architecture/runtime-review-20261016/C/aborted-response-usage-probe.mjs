import assert from 'node:assert/strict';
import { completeAbortedResponse } from '../../../../src/agent/loop/completeAbortedResponse.ts';
import { TurnFinalizer } from '../../../../src/agent/loop/TurnFinalizer.ts';
import { ContextStore } from '../../../../src/agent/runtime/context/ContextStore.ts';
import { bindLoopContext } from '../../../../src/agent/runtime/context/loopContext.ts';
import { commitTranscript } from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import { AgentSessionEventRecorder } from '../../../../src/agent/session/AgentSessionEventRecorder.ts';
import { InMemoryTranscriptWriter } from '../../../../src/session/transcript/InMemoryTranscriptWriter.ts';
import { applyModelEventToAssembler, assembleAssistantMessage, createModelMessageAssemblerState } from '../../../../src/model/streaming/assembleModelMessage.ts';

const usage = { inputTokens: 21, outputTokens: 6, totalTokens: 27 };
const prior = { inputTokens: 5, outputTokens: 2, totalTokens: 7 };
const cases = [
  { name: 'text', content: [{ type: 'text_delta', text: 'partial visible text' }], saves: 1 },
  { name: 'thinking-only', content: [{ type: 'thinking_delta', text: 'partial reasoning' }], saves: 0 },
  { name: 'text-with-tool', content: [{ type: 'text_delta', text: 'tool introduction' },
    { type: 'tool_call_end', toolCall: { id: 'call', name: 'fixture_tool', input: {} } }], saves: 0 },
];
const results = [];
for (const item of cases) {
  const transcript = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(transcript);
  const sessionId = 'c-aborted-usage', turnId = item.name;
  const owner = new AbortController(); owner.abort('fixture abort after model usage');
  let saves = 0;
  const input = { turn: { sessionId, turnId, messages: [{ role: 'user', content: [{ type: 'text', text: 'fixture input' }] }] },
    execution: { abortSignal: owner.signal }, host: { persistence: {
      async commitMessage(message, operationId) {
        saves++;
        return commitTranscript(transcript, operationId, message, () => transcript.recordDurableMessage(sessionId, turnId, message));
      },
    } } };
  const store = new ContextStore(input.turn.messages); bindLoopContext(input, store);
  await recorder.startTurn(sessionId, turnId);
  await recorder.recordModelRequest(sessionId, turnId, { request: { provider: 'audit', model: 'fixture', messages: input.turn.messages },
    provider: 'audit', model: 'fixture' });
  const assembler = createModelMessageAssemblerState(turnId);
  const modelEvents = [{ type: 'request_started', provider: 'audit', model: 'fixture' }, ...item.content, { type: 'usage', usage }];
  for (const event of modelEvents) {
    applyModelEventToAssembler(assembler, event);
    await recorder.recordModelEvent(sessionId, turnId, event);
  }
  const assembled = assembleAssistantMessage(assembler);
  const state = { get messages() { return store.messages(); }, usage: { ...prior }, permissionDenials: [], turnCount: 1,
    finalMessage: undefined };
  const finalizer = new TurnFinalizer(input, undefined, () => new Date('2026-10-18T00:00:00.000Z'));
  const iterator = completeAbortedResponse(input, assembled, { state, startedAt: '2026-10-18T00:00:00.000Z', finalizer });
  const emitted = [];
  let terminal;
  while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } emitted.push(next.value); }
  await recorder.completeTurn(terminal.result);
  const recordedUsage = transcript.entries.filter(entry => entry.type === 'model_stream_event' && entry.event.type === 'usage');
  const recordedResults = transcript.entries.filter(entry => entry.type === 'turn_result');
  assert.equal(saves, item.saves);
  assert.equal(recordedUsage.length, 1); assert.deepEqual(recordedUsage[0].event.usage, usage);
  assert.equal(terminal.result.type, 'aborted'); assert.equal(recordedResults.length, 1);
  assert.deepEqual(recordedResults[0].result.usage, JSON.parse(JSON.stringify(terminal.result.usage)));
  const expected = item.saves ? { inputTokens: 26, outputTokens: 8, totalTokens: 34 } : prior;
  assert.deepEqual(JSON.parse(JSON.stringify(terminal.result.usage)), expected);
  assert.equal(store.messages().length, 1 + item.saves);
  assert.equal(transcript.entries.filter(entry => entry.type === 'durable_message').length, item.saves);
  assert.equal(store.messages().some(message => message.content.some(block => block.type === 'tool_call')), false);
  results.push({ case: item.name, assembledUsage: assembled.usage, priorUsage: prior, finalUsage: terminal.result.usage,
    transcriptUsage: recordedUsage[0].event.usage, transcriptResultUsage: recordedResults[0].result.usage,
    saves, contextMessages: store.messages().length, emitted: emitted.map(event => event.type),
    resultCommit: recordedResults[0].runtimeCommit?.operationId });
}
console.log(JSON.stringify({ probe: 'aborted-response-usage', results,
  scope: 'controlled canonical events and in-memory transcript with production assembler, cancellation helper, ContextStore, commit receipt and recorder; no real provider, full Loop transport, filesystem cold read, Gateway/ACP or billed cost acceptance' }));
