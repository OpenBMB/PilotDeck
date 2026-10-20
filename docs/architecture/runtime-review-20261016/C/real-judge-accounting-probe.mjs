import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseModelConfig } from '../../../../src/model/config/parseModelConfig.ts';
import { createModelRuntime } from '../../../../src/model/ModelRuntime.ts';
import { createRouterRuntime } from '../../../../src/router/RouterRuntime.ts';
import { createRouterModelInvokerPort } from '../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts';
import { TokenStatsCollector } from '../../../../src/router/stats/TokenStatsCollector.ts';
import { JsonlInvocationLogSink, invocationLogPath } from '../../../../src/storage/invocationStorage.ts';
import { AgentLoop } from '../../../../src/agent/loop/AgentLoop.ts';
import { createSidecarAgentTurnCapabilities } from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import { createDurableModelInvokerPort } from '../../../../src/agent/modules/llm/durableModelInvokerPort.ts';
import { AgentSessionEventRecorder } from '../../../../src/agent/session/AgentSessionEventRecorder.ts';
import { JsonlTranscriptWriter } from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../../../src/session/transcript/TranscriptReader.ts';
import { replayTranscriptEntries } from '../../../../src/session/transcript/TranscriptReplay.ts';
import { createDefaultPermissionContext } from '../../../../src/permission/index.ts';

const project = fileURLToPath(new URL('../../../../', import.meta.url));
const self = fileURLToPath(import.meta.url);
const json = value => JSON.parse(JSON.stringify(value));
const tokens = usage => ({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens });
const sessionId = 'c-real-judge-accounting';
const projection = stats => json({ global: stats.snapshot(), session: stats.sessionSnapshot(sessionId), models: stats.modelUsageSnapshot(sessionId) });
const readMaybe = path => readFile(path, 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });

async function coldCancel(input) {
  const paths = [input.rawPath, input.statsPath, input.transcriptPath];
  const before = await Promise.all(paths.map(readMaybe));
  assert.equal(before[0], null);
  const stats = new TokenStatsCollector({ enabled: true, filePath: input.statsConfigPath });
  let restored;
  try { restored = projection(stats); } finally { stats.dispose(); }
  assert.deepEqual(restored, input.live);
  const read = await readTranscript(input.transcriptPath), replay = replayTranscriptEntries(read.entries);
  assert.deepEqual(read.diagnostics, []); assert.deepEqual(replay.diagnostics, []);
  const results = read.entries.filter(entry => entry.type === 'turn_result');
  assert.equal(results.length, 1); assert.deepEqual(results[0].result, input.result);
  assert.equal(read.entries.filter(entry => entry.type === 'model_stream_event').length, 0);
  assert.deepEqual(json(replay.usage), {}); assert.equal(replay.messages.length, 1);
  assert.deepEqual(await Promise.all(paths.map(readMaybe)), before);
  console.log(JSON.stringify({ restored, entries: read.entries.length, result: results[0].result,
    resultCommit: results[0].runtimeCommit?.operationId, replayUsage: replay.usage, replayMessages: replay.messages.length,
    modelEvents: 0, rawAbsent: true, filesUnchanged: true }));
}

async function cold(input) {
  const paths = [input.rawPath, input.statsPath];
  const before = await Promise.all(paths.map(path => readFile(path, 'utf8')));
  const stats = new TokenStatsCollector({ enabled: true, filePath: input.statsConfigPath });
  let restored;
  try { restored = projection(stats); } finally { stats.dispose(); }
  assert.deepEqual(restored, input.live);
  assert.deepEqual(await Promise.all(paths.map(path => readFile(path, 'utf8'))), before);
  console.log(JSON.stringify({ restored, filesUnchanged: true }));
}

async function parent(cancelPrepareLoop = false) {
  const root = await mkdtemp(join(tmpdir(), 'c-real-judge-accounting-'));
  let ssh, sshExit, reader, readerExit, router, writer, loopPending, releaseJudge;
  let enteredJudge, judgeSignal, fetchSignal, prepareResolved = false;
  const judgeEntered = new Promise(resolve => { enteredJudge = resolve; });
  const judgeGate = new Promise(resolve => { releaseJudge = resolve; });
  const owner = new AbortController();
  const captures = [], writes = [], wire = [], judge = [];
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
    const config = parseModelConfig({ providers: { audit: { protocol: 'openai', url: base, apiKey: 'not-used', timeoutMs: 45000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
      models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } } },
      'audit-judge': { protocol: 'openai', url: base, apiKey: 'not-used', timeoutMs: 45000,
        retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
        extraBody: { chat_template_kwargs: { enable_thinking: false } },
        models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } } },
    } });
    const native = createModelRuntime(config, { fetch: async (url, init) => {
      const response = await fetch(url, init);
      const send = { url: String(url), requestBody: init.body, status: response.status };
      wire.push(send); captures.push(response.clone().text().then(body => { send.responseBody = body; }));
      if (cancelPrepareLoop && !JSON.parse(init.body).stream) {
        fetchSignal = init.signal;
        await Promise.all(captures);
        enteredJudge();
        await judgeGate;
      }
      return response;
    } });
    const modelRuntime = { ...native, async complete(request, options) {
      judgeSignal = options?.signal;
      const response = await native.complete(request, options);
      judge.push({ request: json(request), optionKeys: Object.keys(options ?? {}), hasSignal: !!options?.signal,
        hasInvocation: options?.invocation !== undefined, usage: json(response.usage), finishReason: response.finishReason,
        content: json(response.content) });
      return response;
    } };
    const ref = { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' };
    const statsConfigPath = join(root, 'stats', 'stats.json'), statsPath = join(root, 'stats', 'stats.jsonl');
    router = createRouterRuntime({ enabled: true, scenarios: { default: ref },
      fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: true, filePath: statsConfigPath },
      tokenSaver: { enabled: true, judge: { ...ref, id: 'audit-judge/Qwen3.5-27B', provider: 'audit-judge' },
        defaultTier: 'medium', tiers: { medium: { model: ref, description: 'All requests.' } }, judgeTimeoutMs: 15000 },
    }, { modelRuntime });
    const sink = new JsonlInvocationLogSink({ root });
    let staged = 0, appended = 0;
    const context = { sessionId, turnId: 'turn', runId: 'run', invocationId: `${sessionId}:model:1`, workspaceId: sessionId,
      invocationLogSink: { stage(record) { staged++; return sink.stage(record); }, append(record) {
        appended++; const write = sink.append(record); writes.push(write); return write;
      } } };
    const adapter = createRouterModelInvokerPort(router);
    const request = { provider: 'audit', model: 'Qwen3.5-27B', stream: true, maxOutputTokens: 32,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with exactly C_JUDGE_ACCOUNTING_OK.' }] }] };
    if (cancelPrepareLoop) {
      const transcriptPath = join(root, 'transcript.jsonl');
      writer = new JsonlTranscriptWriter({ path: transcriptPath });
      const recorder = new AgentSessionEventRecorder(writer);
      let streams = 0, settles = 0;
      const observed = { ...adapter,
        async prepare(input) { const prepared = await adapter.prepare(input); prepareResolved = true; return prepared; },
        stream(input) { streams++; return adapter.stream(input); },
        async settleInvocation(input) { settles++; return adapter.settleInvocation(input); },
      };
      const loopConfig = { provider: 'audit', model: 'Qwen3.5-27B', cwd: root, maxOutputTokens: 32,
        agentLoop: { preset: 'legacy' }, permissionMode: 'default',
        permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
      const loop = new AgentLoop(loopConfig, createSidecarAgentTurnCapabilities(loopConfig, {
        ports: { model: createDurableModelInvokerPort(observed, recorder),
          toolExecution: { list: () => [], executeAll: async () => { throw Error('Tool execution prohibited'); } } },
        context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
          systemPromptParts: [], diagnostics: [], boundaries: [] }) },
        requestPolicy: { prepare: async input => ({ ...input, tools: undefined }), finalize: prepared => prepared },
      }));
      await writer.recordAcceptedInput(sessionId, 'turn', request.messages); await recorder.startTurn(sessionId, 'turn');
      let loopSettled = false;
      loopPending = (async () => {
        const iterator = loop.run({ turn: { sessionId, turnId: 'turn', messages: request.messages },
          execution: { workspaceId: sessionId, abortSignal: owner.signal }, host: { invocationLogSink: context.invocationLogSink } });
        while (true) { const next = await iterator.next(); if (next.done) return next.value; }
      })();
      loopPending.then(() => { loopSettled = true; }, () => { loopSettled = true; });
      const timer = setTimeout(() => enteredJudge(), 20000);
      try { await Promise.race([judgeEntered, loopPending.then(() => { throw Error('Loop ended before judge gate'); })]); }
      finally { clearTimeout(timer); }
      assert.equal(wire.length, 1); assert.equal(wire[0].status, 200); assert.ok(wire[0].responseBody);
      owner.abort('audit owner cancellation while real judge response delivery is gated');
      await new Promise(resolve => setTimeout(resolve, 50));
      const beforeRelease = { ownerAborted: owner.signal.aborted, judgeSignalAborted: judgeSignal?.aborted,
        fetchSignalAborted: fetchSignal?.aborted, prepareResolved, loopSettled, sends: wire.length, staged, appended };
      console.log(JSON.stringify({ phase: 'cancel-before-release', ...beforeRelease }));
      assert.equal(beforeRelease.judgeSignalAborted, false); assert.equal(beforeRelease.fetchSignalAborted, false);
      assert.equal(prepareResolved, false); assert.equal(loopSettled, false);
      releaseJudge();
      const terminal = await loopPending;
      await recorder.completeTurn(terminal.result); await writer.close();
      await Promise.all(captures); await Promise.all(writes);
      assert.equal(prepareResolved, true); assert.equal(terminal.result.type, 'aborted'); assert.deepEqual(terminal.result.usage, {});
      assert.equal(streams, 0); assert.equal(settles, 0); assert.equal(wire.length, 1);
      assert.equal(judge.length, 1); assert.equal(judge[0].hasInvocation, false); assert.equal(staged, 0); assert.equal(appended, 0);
      const rawPath = invocationLogPath({ root }, sessionId, sessionId);
      assert.equal(await readMaybe(rawPath), null);
      assert.deepEqual((await readdir(root)).sort(), ['stats', 'transcript.jsonl']);
      const rawUsage = JSON.parse(wire[0].responseBody).usage;
      assert.deepEqual(tokens(judge[0].usage), { inputTokens: rawUsage.prompt_tokens, outputTokens: rawUsage.completion_tokens, totalTokens: rawUsage.total_tokens });
      const live = projection(router.stats); assert.equal(live.global.totalRequests, 0);
      await router.shutdown();
      reader = spawn(process.execPath, ['--import', 'tsx', self, 'cold-cancel'], { cwd: project,
        env: { ...process.env, C_JUDGE_COLD_INPUT: JSON.stringify({ rawPath, statsPath, statsConfigPath, transcriptPath, live, result: json(terminal.result) }) },
        stdio: ['ignore', 'pipe', 'pipe'] });
      readerExit = new Promise((resolve, reject) => { reader.once('error', reject); reader.once('close', (code, signal) => resolve({ code, signal })); });
      let output = '', error = '';
      reader.stdout.on('data', data => { output += String(data); }); reader.stderr.on('data', data => { error += String(data); });
      const coldTimer = setTimeout(() => reader.kill('SIGKILL'), 30000);
      let exit; try { exit = await readerExit; } finally { clearTimeout(coldTimer); }
      assert.equal(exit.code, 0, error);
      console.log(JSON.stringify({ probe: 'real-judge-cancel-prepare-loop', beforeRelease, prepareResolved, streams, settles,
        judge, rawUsage, result: terminal.result, live, cold: JSON.parse(output), coldExitCode: exit.code,
        scope: 'real judge HTTP200 response held before delivery; owner abort not forwarded to judge, Loop blocks main stream after preparation; minimal context/no-tools policy and direct recorder host, no stdio/Gateway/ACP/crash/natural remote cancellation or billed cost acceptance' }));
      return;
    }
    const prepared = await adapter.prepare({ request, context });
    const sendsAfterPrepare = wire.length, stagedAfterPrepare = staged, appendedAfterPrepare = appended;
    const events = [];
    for await (const event of adapter.stream({ prepared, context })) events.push(event);
    const accounting = await adapter.settleInvocation({ prepared, context });
    assert.deepEqual(await adapter.settleInvocation({ prepared, context }), accounting);
    await Promise.all(captures); await Promise.all(writes);
    const rawPath = invocationLogPath({ root }, sessionId, sessionId);
    const receipts = (await readFile(rawPath, 'utf8')).trim().split('\n').map(JSON.parse);
    const records = (await readFile(statsPath, 'utf8')).trim().split('\n').map(JSON.parse);
    const usageEvents = events.filter(event => event.type === 'usage').map(event => event.usage);
    console.log(JSON.stringify({ phase: 'observed-before-assertions', sendsAfterPrepare, stagedAfterPrepare,
      appendedAfterPrepare, wire: wire.map(send => ({ status: send.status, stream: JSON.parse(send.requestBody).stream })),
      judge, decision: prepared.opaque, accounting, receiptCount: receipts.length, records, usageEvents }));
    assert.equal(judge.length, 1); assert.equal(sendsAfterPrepare, 1);
    assert.equal(stagedAfterPrepare, 0); assert.equal(appendedAfterPrepare, 0);
    assert.equal(wire.length, 2); assert.ok(wire.every(send => send.status === 200));
    assert.equal(JSON.parse(wire[0].requestBody).stream, false); assert.equal(JSON.parse(wire[1].requestBody).stream, true);
    assert.equal(judge[0].hasInvocation, false); assert.equal(judge[0].hasSignal, true);
    const judgeRaw = JSON.parse(wire[0].responseBody);
    assert.deepEqual(tokens(judge[0].usage), { inputTokens: judgeRaw.usage.prompt_tokens,
      outputTokens: judgeRaw.usage.completion_tokens, totalTokens: judgeRaw.usage.total_tokens });
    assert.equal(receipts.length, 1); assert.equal(staged, 1); assert.equal(appended, 1);
    assert.equal(receipts[0].requestBody, wire[1].requestBody); assert.equal(receipts[0].responseBody, wire[1].responseBody);
    assert.equal(receipts[0].responseComplete, true);
    assert.equal(records.length, 1); assert.equal(accounting.attempts.length, 1); assert.equal(usageEvents.length, 1);
    assert.deepEqual(tokens(records[0].usage), tokens(usageEvents[0]));
    assert.deepEqual(tokens(accounting.attempts[0].usage), tokens(usageEvents[0]));
    assert.equal(records[0].attemptId, accounting.attempts[0].attemptId);
    assert.ok(judge[0].usage.totalTokens > 0);
    const live = projection(router.stats);
    assert.equal(live.global.totalRequests, 1);
    await router.shutdown();
    reader = spawn(process.execPath, ['--import', 'tsx', self, 'cold'], { cwd: project,
      env: { ...process.env, C_JUDGE_COLD_INPUT: JSON.stringify({ rawPath, statsPath, statsConfigPath, live }) }, stdio: ['ignore', 'pipe', 'pipe'] });
    readerExit = new Promise((resolve, reject) => { reader.once('error', reject); reader.once('close', (code, signal) => resolve({ code, signal })); });
    let output = '', error = '';
    reader.stdout.on('data', data => { output += String(data); }); reader.stderr.on('data', data => { error += String(data); });
    const timer = setTimeout(() => reader.kill('SIGKILL'), 30000);
    let exit; try { exit = await readerExit; } finally { clearTimeout(timer); }
    assert.equal(exit.code, 0, error);
    console.log(JSON.stringify({ probe: 'real-judge-accounting', judge, mainUsage: usageEvents[0], accounting,
      sends: wire.length, stage: staged, append: appended, sendsAfterPrepare, stagedAfterPrepare,
      decision: prepared.opaque, receipt: { requestLogId: receipts[0].requestLogId, logicalCallId: receipts[0].logicalCallId,
        outcome: receipts[0].outcome, responseComplete: receipts[0].responseComplete }, requestResponseMatches: true,
      observedTotalTokens: judge[0].usage.totalTokens + usageEvents[0].totalTokens,
      live, cold: JSON.parse(output), coldExitCode: exit.code,
      scope: 'real unmodified Qwen judge complete plus main stream via default production Router judge composition; passive complete/fetch observations and native stats cold read; one configured tier, no Loop/stdio/Gateway/ACP/crash/cancellation or billed cost acceptance' }));
  } finally {
    releaseJudge();
    if (loopPending) await loopPending.catch(() => {});
    await writer?.close();
    if (reader && reader.exitCode === null && reader.signalCode === null) reader.kill('SIGKILL');
    if (readerExit) await readerExit.catch(() => {});
    await Promise.allSettled(captures); await Promise.allSettled(writes); await router?.shutdown();
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === 'cold') await cold(JSON.parse(process.env.C_JUDGE_COLD_INPUT));
else if (process.argv[2] === 'cold-cancel') await coldCancel(JSON.parse(process.env.C_JUDGE_COLD_INPUT));
else { assert.ok(process.argv.length === 2 || (process.argv.length === 3 && process.argv[2] === '--cancel-prepare-loop'));
  await parent(process.argv[2] === '--cancel-prepare-loop'); }
