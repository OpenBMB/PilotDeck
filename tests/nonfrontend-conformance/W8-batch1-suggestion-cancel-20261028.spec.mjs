import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {TurnRunner} from '../../src/agent/turn/TurnRunner.ts';
import {InMemoryTranscriptWriter} from '../../src/session/transcript/InMemoryTranscriptWriter.ts';
import {createPromptSuggestionGenerator} from '../../src/session/prompt/PromptSuggestionGenerator.ts';

function deferred() {
  let resolve;
  const promise = new Promise(done => {resolve = done;});
  return {promise, resolve};
}

test('W8 batch1 suggestion cancellation joins original generator cleanup without rewriting committed result', async () => {
  const sessionId = 'original-suggestion-session';
  const turnId = 'original-suggestion-turn';
  const abort = new AbortController();
  const entered = deferred(), cancelled = deferred(), release = deferred();
  const timeline = [];
  let completeCalls = 0, capturedRequest, capturedSignal;
  const modelRuntime = {async complete(request, {signal}) {
    completeCalls++;
    capturedRequest = request;
    capturedSignal = signal;
    timeline.push('model-complete-entered');
    entered.resolve();
    try {
      await new Promise((_, reject) => {
        signal.addEventListener('abort', () => {
          timeline.push('model-aborted');
          cancelled.resolve();
          reject(signal.reason);
        }, {once: true});
      });
    } finally {
      timeline.push('model-finally-held');
      await release.promise;
      timeline.push('model-finally-released');
    }
  }};
  const generator = createPromptSuggestionGenerator({modelRuntime,
    agentModel: {provider: 'local-controlled', model: 'suggestion-only'}, timeoutMs: 10000});
  const result = {type: 'success', sessionId, turnId, stopReason: 'completed', usage: {},
    permissionDenials: [], turns: 1, startedAt: '2026-10-28T00:00:00.000Z',
    completedAt: '2026-10-28T00:00:01.000Z',
    finalMessage: {role: 'assistant', content: [{type: 'text', text: 'The local implementation is complete.'}]}};
  const transcript = new InMemoryTranscriptWriter();
  const loop = {async *run(input) {
    yield {type: 'turn_completed', sessionId, turnId, result};
    return {result, messages: input.turn.messages};
  }, snapshotFileState: () => ({})};
  const runner = new TurnRunner(loop, transcript, undefined, undefined, undefined,
    {cwd: process.env.W8_ARTIFACT_ROOT, transcriptPath: '', collectFileArtifacts: false},
    {promptSuggestionGenerator: generator, autoGenerateSessionTitle: false});
  const events = [];
  let settled = false;
  const consuming = (async () => {
    try {
      for await (const event of runner.run({sessionId, turnId, messages: [],
        input: {type: 'text', text: 'Complete the local task'}, abortSignal: abort.signal})) {
        events.push(event);
      }
    } finally {settled = true; timeline.push('runner-settled');}
  })();
  try {
    await entered.promise;
    assert.equal(completeCalls, 1);
    assert.equal(capturedRequest.metadata.purpose, 'prompt_suggestion_generation');
    assert.equal(capturedRequest.metadata.sessionId, sessionId);
    assert.equal(capturedRequest.metadata.turnId, turnId);
    assert.match(capturedRequest.messages[0].content[0].text, /Complete the local task[\s\S]*local implementation/);
    abort.abort(new DOMException('original-suggestion-cancel', 'AbortError'));
    await cancelled.promise;
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(capturedSignal.aborted, true);
    assert.equal(settled, false, 'original generator cleanup must remain joined');
    assert.equal(events.some(event => event.type === 'prompt_suggestion'), false);
    const held = {settled, signalAborted: capturedSignal.aborted, eventTypes: events.map(event => event.type)};
    release.resolve();
    await consuming;
    assert(timeline.indexOf('model-finally-released') < timeline.indexOf('runner-settled'));
    assert.equal(events.some(event => event.type === 'prompt_suggestion'), false);
    assert.equal(events.some(event => event.type === 'turn_failed'), false);
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(events.find(event => event.type === 'turn_completed').result.type, 'success');
    assert.equal(transcript.entries.filter(entry => entry.type === 'turn_result').length, 1);
    assert.equal(transcript.entries.find(entry => entry.type === 'turn_result').result.type, 'success');
    assert.equal(transcript.entries.some(entry => entry.type === 'prompt_suggestion'), false);
    fs.writeFileSync(path.join(process.env.W8_ARTIFACT_ROOT, 'suggestion-cancel.json'), JSON.stringify({
      timeline, held, completeCalls, request: capturedRequest, eventTypes: events.map(event => event.type),
      durableTypes: transcript.entries.map(entry => entry.type),
      finalTurnType: events.find(event => event.type === 'turn_completed').result.type,
      scope: 'Actual TurnRunner and PromptSuggestionGenerator plus original in-memory writer; controlled loop and model completion. Local cancellation-finalization atom only.',
      limits: 'No ProjectSessionFactory/SDK opt-in execution, bound model-port prepare/stream/settle, real provider, browser consumer or host shutdown acceptance.',
    }, null, 2) + '\n');
  } finally {
    release.resolve();
    await consuming;
    await runner.dispose();
  }
});
