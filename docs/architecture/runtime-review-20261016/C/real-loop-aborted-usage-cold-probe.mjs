import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentLoop } from '../../../../src/agent/loop/AgentLoop.ts';
import { createSidecarAgentTurnCapabilities } from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import { createDurableModelInvokerPort } from '../../../../src/agent/modules/llm/durableModelInvokerPort.ts';
import { createRouterModelInvokerPort } from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import { AgentSessionEventRecorder } from '../../../../src/agent/session/AgentSessionEventRecorder.ts';
import { JsonlTranscriptWriter } from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../../../src/session/transcript/TranscriptReader.ts';
import { replayTranscriptEntries } from '../../../../src/session/transcript/TranscriptReplay.ts';
import { commitTranscript } from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import { createDefaultPermissionContext } from '../../../../src/permission/index.ts';
import { parseModelConfig } from '../../../../src/model/config/parseModelConfig.ts';
import { createModelRuntime } from '../../../../src/model/ModelRuntime.ts';
import { createRouterRuntime } from '../../../../src/router/RouterRuntime.ts';
import { TokenStatsCollector } from '../../../../src/router/stats/TokenStatsCollector.ts';
import { JsonlInvocationLogSink, invocationLogPath } from '../../../../src/storage/invocationStorage.ts';

const project = fileURLToPath(new URL('../../../../', import.meta.url));
const self = fileURLToPath(import.meta.url);
const json = value => JSON.parse(JSON.stringify(value));
const tokens = usage => ({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens });

async function cold(inputs) {
  const output = [];
  for (const input of inputs) {
    const paths = [input.path, input.rawPath, input.statsPath];
    const before = await Promise.all(paths.map(path => readFile(path, 'utf8')));
    const read = await readTranscript(input.path), replay = replayTranscriptEntries(read.entries);
    assert.deepEqual(read.diagnostics, []); assert.deepEqual(replay.diagnostics, []);
    const usages = read.entries.filter(entry => entry.type === 'model_stream_event' && entry.event.type === 'usage');
    const results = read.entries.filter(entry => entry.type === 'turn_result');
    assert.equal(usages.length, 1); assert.equal(results.length, 1);
    const collector = new TokenStatsCollector({ enabled: true, filePath: input.statsConfigPath });
    let stats;
    try { stats = json(collector.sessionSnapshot(input.sessionId)); } finally { collector.dispose(); }
    assert.deepEqual(stats, input.stats);
    assert.deepEqual(results[0].result, input.result);
    assert.deepEqual(tokens(usages[0].event.usage), input.usage);
    assert.deepEqual(json(replay.usage), input.result.usage);
    assert.equal(replay.messages.length, input.messages);
    assert.deepEqual(await Promise.all(paths.map(path => readFile(path, 'utf8'))), before);
    output.push({ case: input.name, entries: read.entries.length, modelUsage: usages[0].event.usage,
      result: results[0].result, resultCommit: results[0].runtimeCommit?.operationId,
      replayUsage: replay.usage, replayMessages: replay.messages.length, stats, filesUnchanged: true });
  }
  console.log(JSON.stringify(output));
}

async function parent() {
  const root = await mkdtemp(join(tmpdir(), 'c-real-loop-aborted-usage-'));
  let ssh, sshExit, reader, readerExit;
  const routers = [], writers = [], writes = [], captures = [];
  try {
    const listener = createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    let stderr = '';
    ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
      '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], { stdio: ['ignore', 'ignore', 'pipe'] });
    sshExit = new Promise(resolve => { ssh.once('error', error => resolve({ error: error.message }));
      ssh.once('close', (code, signal) => resolve({ code, signal })); });
    ssh.stderr.on('data', data => { stderr += String(data); });
    const base = `http://127.0.0.1:${port}/v1`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
      if (ssh.exitCode !== null) throw Error(stderr);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, stderr);
    const results = [], coldInputs = [];
    for (const name of ['text', 'tool-call']) {
      const caseRoot = join(root, name), sessionId = `c-real-aborted-${name}`, turnId = 'turn';
      const statsConfigPath = join(caseRoot, 'stats', 'stats.json'), statsPath = join(caseRoot, 'stats', 'stats.jsonl');
      const modelConfig = parseModelConfig({ providers: { audit: { protocol: 'openai', url: base, apiKey: 'not-used',
        timeoutMs: 45000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
        extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
        models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } } } } });
      const sends = [];
      const modelRuntime = createModelRuntime(modelConfig, { fetch: async (url, init) => {
        const response = await fetch(url, init);
        const send = { url: String(url), status: response.status, requestBody: init.body };
        sends.push(send);
        captures.push(response.clone().text().then(body => { send.responseBody = body; }));
        return response;
      } });
      const router = createRouterRuntime({ enabled: true,
        scenarios: { default: { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' } },
        fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
        zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: true, filePath: statsConfigPath },
      }, { modelRuntime });
      routers.push(router);
      const path = join(caseRoot, 'transcript.jsonl');
      const writer = new JsonlTranscriptWriter({ path }); writers.push(writer);
      const recorder = new AgentSessionEventRecorder(writer), native = createRouterModelInvokerPort(router);
      const owner = new AbortController(), bills = [], canonical = [];
      let streams = 0, commits = 0, tools = 0, abortedAfterNativeClose = false;
      const model = createDurableModelInvokerPort({ ...native,
        async *stream(input) {
          streams++;
          for await (const event of native.stream(input)) { canonical.push(event); yield event; }
          assert.equal(owner.signal.aborted, false);
          abortedAfterNativeClose = true;
          owner.abort('audit controlled owner abort after native model close, before Loop aggregation');
        },
        async settleInvocation(input) { const bill = await native.settleInvocation(input); bills.push(json(bill)); return bill; },
      }, recorder);
      const config = { provider: 'audit', model: 'Qwen3.5-27B', maxOutputTokens: 16, cwd: caseRoot,
        agentLoop: { preset: 'legacy' }, permissionMode: 'default',
        permissionContext: createDefaultPermissionContext({ cwd: caseRoot, canPrompt: false }) };
      const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
        ports: { model, toolExecution: { list: () => [], executeAll: async () => { tools++; return []; } } },
        context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
          systemPromptParts: [], diagnostics: [], boundaries: [] }) },
        requestPolicy: { prepare: async input => name === 'text' ? { ...input, tools: undefined } : {
          ...input, tools: [{ name: 'audit_marker', description: 'Record an audit marker.',
            inputSchema: { type: 'object', properties: {}, additionalProperties: false } }],
          toolChoice: { type: 'tool', name: 'audit_marker' },
        }, finalize: prepared => prepared },
      }));
      const messages = [{ role: 'user', content: [{ type: 'text', text: name === 'text'
        ? 'Reply with exactly C_REAL_ABORT_OK.' : 'Call audit_marker now.' }] }];
      const sink = new JsonlInvocationLogSink({ root: caseRoot });
      await writer.recordAcceptedInput(sessionId, turnId, messages); await recorder.startTurn(sessionId, turnId);
      const iterator = loop.run({ turn: { sessionId, turnId, messages },
        execution: { workspaceId: sessionId, abortSignal: owner.signal },
        host: { invocationLogSink: { stage: record => sink.stage(record), append(record) {
          const write = sink.append(record); writes.push(write); return write;
        } }, persistence: { async commitMessage(message, operationId) {
          commits++;
          return commitTranscript(writer, operationId, message, () => writer.recordDurableMessage(sessionId, turnId, message));
        } } } });
      let terminal;
      while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } }
      await recorder.completeTurn(terminal.result); await writer.close();
      await Promise.all(captures); await Promise.all(writes);
      const rawPath = invocationLogPath({ root: caseRoot }, sessionId, sessionId);
      const receipts = (await readFile(rawPath, 'utf8')).trim().split('\n').map(JSON.parse);
      const reported = canonical.filter(event => event.type === 'usage');
      const textEvents = canonical.filter(event => event.type === 'text_delta');
      const thinkingEvents = canonical.filter(event => event.type === 'thinking_delta');
      const toolEvents = canonical.filter(event => event.type === 'tool_call_end');
      const facts = { case: name, sends: sends.length, statuses: sends.map(send => send.status),
        textEvents: textEvents.length, thinkingEvents: thinkingEvents.length, toolEvents: toolEvents.length, usageEvents: reported.length,
        messageEnds: canonical.filter(event => event.type === 'message_end').map(event => event.finishReason),
        result: terminal.result, bills, receipts: receipts.map(receipt => ({ requestLogId: receipt.requestLogId,
          logicalCallId: receipt.logicalCallId, outcome: receipt.outcome, responseComplete: receipt.responseComplete })) };
      console.log(JSON.stringify({ phase: 'observed-before-assertions', ...facts }));
      assert.equal(streams, 1); assert.equal(sends.length, 1); assert.equal(sends[0].status, 200);
      assert.equal(abortedAfterNativeClose, true); assert.equal(tools, 0); assert.equal(terminal.result.type, 'aborted');
      assert.equal(reported.length, 1); assert.equal(bills.length, 1); assert.equal(bills[0].attempts.length, 1);
      const usage = tokens(reported[0].usage), bill = bills[0].attempts[0];
      assert.ok(usage.totalTokens > 0); assert.deepEqual(tokens(bill.usage), usage);
      assert.equal(bill.status, 'completed'); assert.equal(bill.usageSource, 'provider');
      assert.equal(receipts.length, 1); assert.equal(receipts[0].responseComplete, true);
      assert.equal(receipts[0].requestBody, sends[0].requestBody); assert.equal(receipts[0].responseBody, sends[0].responseBody);
      const frames = sends[0].responseBody.split('\n').filter(line => line.startsWith('data:'))
        .map(line => line.slice(5).trim()).filter(data => data && data !== '[DONE]').map(JSON.parse);
      const rawUsage = frames.filter(frame => frame.usage).map(frame => frame.usage);
      assert.equal(rawUsage.length, 1);
      assert.deepEqual(usage, { inputTokens: rawUsage[0].prompt_tokens, outputTokens: rawUsage[0].completion_tokens,
        totalTokens: rawUsage[0].total_tokens });
      if (name === 'text') { assert.ok(textEvents.length > 0); assert.equal(commits, 1); assert.deepEqual(tokens(terminal.result.usage), usage); }
      else { assert.ok(toolEvents.length > 0); assert.equal(commits, 0); assert.deepEqual(terminal.result.usage, {}); }
      const records = (await readFile(statsPath, 'utf8')).trim().split('\n').map(JSON.parse);
      assert.equal(records.length, 1); assert.equal(records[0].attemptId, bill.attemptId); assert.deepEqual(tokens(records[0].usage), usage);
      const stats = json(router.stats.sessionSnapshot(sessionId));
      const result = json(terminal.result);
      results.push({ ...facts, streams, commits, tools, abortedAfterNativeClose, usage, rawUsage: rawUsage[0],
        stats, requestResponseMatches: true, contextMessages: terminal.messages.length });
      coldInputs.push({ name, sessionId, path, rawPath, statsPath, statsConfigPath, result, usage, stats, messages: terminal.messages.length });
      await router.shutdown();
    }
    reader = spawn(process.execPath, ['--import', 'tsx', self, 'cold'], { cwd: project,
      env: { ...process.env, C_REAL_ABORT_INPUT: JSON.stringify(coldInputs) }, stdio: ['ignore', 'pipe', 'pipe'] });
    readerExit = new Promise((resolve, reject) => { reader.once('error', reject); reader.once('close', (code, signal) => resolve({ code, signal })); });
    let output = '', error = '';
    reader.stdout.on('data', data => { output += String(data); }); reader.stderr.on('data', data => { error += String(data); });
    const timer = setTimeout(() => reader.kill('SIGKILL'), 30000);
    let exit; try { exit = await readerExit; } finally { clearTimeout(timer); }
    assert.equal(exit.code, 0, error);
    console.log(JSON.stringify({ probe: 'real-loop-aborted-usage-cold', results, cold: JSON.parse(output), coldExitCode: exit.code,
      scope: 'unmodified real Qwen streams; controlled owner abort after native port closes before Loop aggregation; production Router accounting/stats/Loop/JSONL and independent reader, minimal context and explicit text/forced-tool request policies; no natural mid-generation cancellation, stdio/Gateway/ACP/crash or billed cost acceptance' }));
  } finally {
    if (reader && reader.exitCode === null && reader.signalCode === null) reader.kill('SIGKILL');
    if (readerExit) await readerExit.catch(() => {});
    await Promise.allSettled(writes); await Promise.allSettled(captures);
    await Promise.allSettled(writers.map(writer => writer.close()));
    await Promise.allSettled(routers.map(router => router.shutdown()));
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === 'cold') await cold(JSON.parse(process.env.C_REAL_ABORT_INPUT));
else { assert.equal(process.argv.length, 2); await parent(); }
