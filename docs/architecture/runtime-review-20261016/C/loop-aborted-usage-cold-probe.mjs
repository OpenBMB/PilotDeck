import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentLoop } from '../../../../src/agent/loop/AgentLoop.ts';
import { createSidecarAgentTurnCapabilities } from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import { createDurableModelInvokerPort } from '../../../../src/agent/modules/llm/durableModelInvokerPort.ts';
import { AgentSessionEventRecorder } from '../../../../src/agent/session/AgentSessionEventRecorder.ts';
import { JsonlTranscriptWriter } from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../../../src/session/transcript/TranscriptReader.ts';
import { replayTranscriptEntries } from '../../../../src/session/transcript/TranscriptReplay.ts';
import { commitTranscript } from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import { createDefaultPermissionContext } from '../../../../src/permission/index.ts';

const usage = { inputTokens: 21, outputTokens: 6, totalTokens: 27 };
const cases = [
  { name: 'text', content: [{ type: 'text_delta', text: 'partial text' }], expected: usage, messages: 2 },
  { name: 'thinking-only', content: [{ type: 'thinking_delta', text: 'partial reasoning' }], expected: {}, messages: 1 },
  { name: 'text-with-tool', content: [{ type: 'text_delta', text: 'tool introduction' },
    { type: 'tool_call_end', toolCall: { id: 'call', name: 'fixture_tool', input: {} } }], expected: {}, messages: 1 },
];
const json = value => JSON.parse(JSON.stringify(value));

async function cold(paths) {
  const results = [];
  for (const path of paths) {
    const before = await readFile(path, 'utf8');
    const read = await readTranscript(path);
    assert.deepEqual(read.diagnostics, []);
    const replay = replayTranscriptEntries(read.entries);
    assert.deepEqual(replay.diagnostics, []);
    const usageEvents = read.entries.filter(entry => entry.type === 'model_stream_event' && entry.event.type === 'usage');
    const turns = read.entries.filter(entry => entry.type === 'turn_result');
    assert.equal(usageEvents.length, 1); assert.deepEqual(usageEvents[0].event.usage, usage);
    assert.equal(turns.length, 1);
    assert.equal(await readFile(path, 'utf8'), before);
    results.push({ path, entries: read.entries.length, usageEvent: usageEvents[0].event.usage,
      result: turns[0].result, resultCommit: turns[0].runtimeCommit?.operationId,
      replayUsage: replay.usage, replayMessages: replay.messages.length, unchanged: true });
  }
  console.log(JSON.stringify(results));
}

async function parent() {
  const root = await mkdtemp(join(tmpdir(), 'c-loop-aborted-usage-'));
  let reader, readerExit;
  const writers = [];
  try {
    const results = [];
    for (const item of cases) {
      const path = join(root, `${item.name}.jsonl`), sessionId = item.name, turnId = 'turn';
      const writer = new JsonlTranscriptWriter({ path }); writers.push(writer);
      const recorder = new AgentSessionEventRecorder(writer);
      const owner = new AbortController();
      let streamCalls = 0, settleCalls = 0, commits = 0, toolCalls = 0;
      const config = { provider: 'audit', model: 'fixture', cwd: root, agentLoop: { preset: 'legacy' },
        permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
      const model = createDurableModelInvokerPort({
        async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
        async *stream() {
          streamCalls++;
          yield { type: 'request_started', provider: 'audit', model: 'fixture' };
          for (const event of item.content) yield event;
          yield { type: 'usage', usage };
          owner.abort('fixture after delivered usage');
        },
        async settleInvocation({ context }) {
          settleCalls++;
          return { invocationId: context.invocationId, coverage: 'attempts', attempts: [{ attemptId: 'fixture-attempt',
            provider: 'audit', model: 'fixture', status: 'cancelled', usage, usageSource: 'provider', costSource: 'unknown' }],
            knownCostUsd: 0 };
        },
      }, recorder);
      const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
        ports: { model, toolExecution: { list: () => [], executeAll: async () => { toolCalls++; return []; } } },
        context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
          systemPromptParts: [], diagnostics: [], boundaries: [] }) },
      }));
      const messages = [{ role: 'user', content: [{ type: 'text', text: 'fixture input' }] }];
      await writer.recordAcceptedInput(sessionId, turnId, messages);
      await recorder.startTurn(sessionId, turnId);
      const iterator = loop.run({ turn: { sessionId, turnId, messages }, execution: { abortSignal: owner.signal },
        host: { persistence: { async commitMessage(message, operationId) {
          commits++;
          return commitTranscript(writer, operationId, message, () => writer.recordDurableMessage(sessionId, turnId, message));
        } } } });
      const events = [];
      let terminal;
      while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } events.push(next.value); }
      await recorder.completeTurn(terminal.result);
      await writer.close();
      assert.equal(owner.signal.aborted, true); assert.equal(streamCalls, 1); assert.ok(settleCalls > 0);
      assert.equal(toolCalls, 0); assert.equal(terminal.result.type, 'aborted');
      assert.deepEqual(json(terminal.result.usage), item.expected);
      assert.equal(terminal.messages.length, item.messages);
      assert.equal(commits, item.messages - 1);
      assert.equal(events.filter(event => event.type === 'model_event' && event.event.type === 'usage').length, 1);
      results.push({ case: item.name, path, streamCalls, settleCalls, toolCalls, commits,
        result: terminal.result, contextMessages: terminal.messages.length });
    }
    reader = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), 'cold'], {
      cwd: fileURLToPath(new URL('../../../../', import.meta.url)),
      env: { ...process.env, C_LOOP_ABORT_PATHS: JSON.stringify(results.map(result => result.path)) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    readerExit = new Promise((resolve, reject) => { reader.once('error', reject); reader.once('close', (code, signal) => resolve({ code, signal })); });
    let output = '', error = '';
    reader.stdout.on('data', data => { output += String(data); }); reader.stderr.on('data', data => { error += String(data); });
    const timer = setTimeout(() => reader.kill('SIGKILL'), 30000);
    let exit; try { exit = await readerExit; } finally { clearTimeout(timer); }
    assert.equal(exit.code, 0, error);
    const restored = JSON.parse(output);
    for (let index = 0; index < cases.length; index++) {
      assert.deepEqual(restored[index].result, json(results[index].result));
      assert.deepEqual(restored[index].replayUsage, cases[index].expected);
      assert.equal(restored[index].replayMessages, cases[index].messages);
    }
    console.log(JSON.stringify({ probe: 'loop-aborted-usage-cold', results, cold: restored, coldExitCode: exit.code,
      scope: 'production AgentLoop/durable model adapter/JSONL recorder/commit receipts and independent reader/replay; controlled canonical model and local settlement fixtures, no real provider/stdio/Gateway/ACP/crash or billed cost acceptance' }));
  } finally {
    if (reader && reader.exitCode === null && reader.signalCode === null) reader.kill('SIGKILL');
    if (readerExit) await readerExit.catch(() => {});
    await Promise.allSettled(writers.map(writer => writer.close()));
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === 'cold') await cold(JSON.parse(process.env.C_LOOP_ABORT_PATHS));
else { assert.equal(process.argv.length, 2); await parent(); }
