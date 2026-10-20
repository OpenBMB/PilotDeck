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
import { JsonlInvocationLogSink, invocationLogPath } from '../../../../src/storage/invocationStorage.ts';

const project = fileURLToPath(new URL('../../../../', import.meta.url));
const self = fileURLToPath(import.meta.url);
const context = { sessionId: 'c-stats-crash', turnId: 'turn', runId: 'run', workspaceId: 'c-stats-crash',
  invocationId: 'c-stats-crash:model:1', modelOverride: { provider: 'audit', model: 'Qwen3.5-27B' } };
const json = value => JSON.parse(JSON.stringify(value));
const projection = router => json({ global: router.stats.snapshot(), session: router.stats.sessionSnapshot(context.sessionId),
  models: router.stats.modelUsageSnapshot(context.sessionId) });
const readMaybe = path => readFile(path, 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });

async function pendingFiles(root) {
  const result = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) result.push(...await pendingFiles(path));
    else if (root.endsWith('/.pending')) result.push(path);
  }
  return result;
}

async function files(input) {
  const names = (await pendingFiles(input.root)).sort();
  return { receipt: await readMaybe(input.receiptPath), stats: await readFile(input.statsPath, 'utf8'),
    pending: await Promise.all(names.map(async path => ({ path, body: await readFile(path, 'utf8') }))) };
}

async function child(mode) {
  const input = JSON.parse(process.env.C_STATS_CRASH_INPUT);
  const modelConfig = parseModelConfig({ providers: { audit: { protocol: 'openai-responses', url: input.base,
    apiKey: 'not-used', timeoutMs: 45000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
    extraBody: { chat_template_kwargs: { enable_thinking: false } },
    models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } } } } });
  let fetchCalls = 0, stageCalls = 0, appendCalls = 0;
  const sends = [], captures = [], writes = [];
  const model = createModelRuntime(modelConfig, { fetch: async (url, init) => {
    fetchCalls++;
    assert.equal(mode, 'host', 'Cold reader must not send provider requests');
    const response = await fetch(url, init);
    const send = { url: String(url), requestBody: init.body, status: response.status };
    sends.push(send);
    captures.push(response.clone().text().then(body => { send.responseBody = body; }));
    return response;
  } });
  const router = createRouterRuntime({ enabled: true,
    scenarios: { default: { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' } },
    fallback: { default: [], maxFallbacks: 0 }, transientRetry: { enabled: false, maxAttempts: 1 },
    zeroUsageRetry: { enabled: false, maxAttempts: 1 }, stats: { enabled: true, filePath: join(input.root, 'stats', 'stats.json') },
  }, { modelRuntime: model });
  const port = createRouterModelInvokerPort(router);
  const sink = new JsonlInvocationLogSink({ root: input.root });
  const owner = new AbortController();
  const ctx = { ...context, ...(input.cancelAfterUsage ? { abortSignal: owner.signal } : {}),
    invocationLogSink: { stage(record) { stageCalls++; return sink.stage(record); },
    append(record) { appendCalls++; const write = sink.append(record); writes.push(write); return write; } } };
  const request = { provider: 'audit', model: 'Qwen3.5-27B', stream: true, maxOutputTokens: 32,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with exactly C_STATS_CRASH_OK.' }] }] };
  if (mode === 'host') {
    const prepared = await port.prepare({ request, context: ctx });
    const events = [];
    for await (const event of port.stream({ prepared, context: ctx })) {
      events.push(event);
      if (input.cancelAfterUsage && event.type === 'usage') { owner.abort('c-stats-crash-after-usage'); break; }
    }
    const accounting = await port.settleInvocation({ prepared, context: ctx });
    assert.deepEqual(await port.settleInvocation({ prepared, context: ctx }), accounting);
    await Promise.all(captures); await Promise.all(writes);
    assert.equal(fetchCalls, 1); assert.equal(sends[0].status, 200);
    const disk = await files(input);
    const receipts = (disk.receipt ?? '').trim().split('\n').filter(Boolean).map(JSON.parse);
    const pending = disk.pending.map(entry => JSON.parse(entry.body));
    assert.equal(receipts.length, input.cancelAfterUsage ? 0 : 1);
    assert.equal(pending.length, input.cancelAfterUsage ? 1 : 0);
    if (input.cancelAfterUsage) {
      assert.equal(owner.signal.aborted, true);
      assert.equal(events.filter(event => event.type === 'message_end').length, 0);
      assert.equal(stageCalls, 1); assert.equal(appendCalls, 0);
      assert.equal(pending[0].requestBody, sends[0].requestBody);
      assert.equal(pending[0].logicalCallId, context.invocationId);
      assert.equal(pending[0].responseComplete, false);
      for (const key of ['responseBody', 'responseBytes', 'httpStatus']) assert.equal(Object.hasOwn(pending[0], key), false);
    } else {
      assert.equal(receipts[0].requestBody, sends[0].requestBody);
      assert.equal(receipts[0].responseBody, sends[0].responseBody);
      assert.equal(receipts[0].responseComplete, true);
    }
    const frames = sends[0].responseBody.split('\n').filter(line => line.startsWith('data:'))
      .map(line => line.slice(5).trim()).filter(data => data && data !== '[DONE]').map(JSON.parse);
    const rawUsage = frames.flatMap(frame => frame.response?.usage ? [frame.response.usage] : []);
    const standardUsage = events.filter(event => event.type === 'usage').map(event => event.usage);
    assert.equal(rawUsage.length, 1); assert.equal(standardUsage.length, 1);
    assert.equal(standardUsage[0].inputTokens, rawUsage[0].input_tokens);
    assert.equal(standardUsage[0].outputTokens, rawUsage[0].output_tokens);
    assert.equal(standardUsage[0].totalTokens, rawUsage[0].total_tokens);
    assert.deepEqual(accounting.attempts[0].usage, standardUsage[0]);
    const statsText = await readFile(input.statsPath, 'utf8');
    const records = statsText.trim().split('\n').map(JSON.parse);
    assert.equal(records.length, 1);
    assert.equal(records[0].attemptId, accounting.attempts[0].attemptId);
    assert.equal(accounting.attempts.length, 1);
    assert.equal(accounting.attempts[0].status, input.cancelAfterUsage ? 'cancelled' : 'completed');
    assert.equal(accounting.attempts[0].usageSource, 'provider');
    assert.equal(records[0].status, accounting.attempts[0].status);
    assert.deepEqual(records[0].usage, json(standardUsage[0]));
    process.send({ kind: 'ready', prepared: json(prepared), accounting: json(accounting), projection: projection(router),
      rawUsage: rawUsage[0], standardUsage: json(standardUsage[0]), fetchCalls, stageCalls, appendCalls,
      receipt: receipts[0] ? { requestLogId: receipts[0].requestLogId, logicalCallId: receipts[0].logicalCallId,
        outcome: receipts[0].outcome, responseComplete: receipts[0].responseComplete } : null,
      pending: pending.map(record => ({ requestLogId: record.requestLogId, logicalCallId: record.logicalCallId,
        outcome: record.outcome, responseComplete: record.responseComplete,
        responseFields: Object.keys(record).filter(key => /^(responseBody|responseBytes|httpStatus)$/.test(key)) })),
      receiptCount: receipts.length, requestMatches: true, responseMatches: !input.cancelAfterUsage,
      messageEndCount: events.filter(event => event.type === 'message_end').length, routerShutdownCalled: false });
    setInterval(() => {}, 1000);
    return;
  }
  const diskBefore = await files(input);
  const cold = projection(router);
  assert.deepEqual(cold, input.live.projection);
  const queries = [];
  try {
    const fresh = await port.prepare({ request, context: ctx });
    for (const [kind, prepared] of [['serialized-original', input.live.prepared], ['fresh-prepare', fresh]]) {
      let error;
      try { await port.settleInvocation({ prepared, context: ctx }); } catch (failure) { error = failure.message; }
      assert.equal(error, 'Model invocation must be closed before settlement.');
      queries.push({ kind, error });
    }
  } finally { await router.shutdown(); }
  assert.equal(fetchCalls, 0); assert.equal(stageCalls, 0); assert.equal(appendCalls, 0);
  assert.deepEqual(await files(input), diskBefore);
  process.send({ kind: 'cold', projection: cold, queries, fetchCalls, stageCalls, appendCalls,
    filesUnchanged: true, pendingCount: diskBefore.pending.length,
    receiptCount: (diskBefore.receipt ?? '').trim().split('\n').filter(Boolean).length });
  process.disconnect();
}

function startChild(mode, input) {
  const processChild = spawn(process.execPath, ['--import', 'tsx', self, mode], { cwd: project,
    env: { ...process.env, C_STATS_CRASH_INPUT: JSON.stringify(input) }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = '', error = '';
  processChild.stdout.on('data', data => { output += String(data); });
  processChild.stderr.on('data', data => { error += String(data); });
  const exit = new Promise((resolve, reject) => {
    processChild.once('error', reject);
    processChild.once('close', (code, signal) => resolve({ code, signal, output, error }));
  });
  const message = new Promise((resolve, reject) => {
    processChild.once('message', resolve);
    exit.then(result => reject(Error(`Child exited before message: ${JSON.stringify(result)}`)), reject);
  });
  return { process: processChild, exit, message };
}

async function parent(cancelAfterUsage) {
  const root = await mkdtemp(join(tmpdir(), 'c-router-stats-crash-'));
  let ssh, sshExit, host, cold;
  const timer = setTimeout(() => { host?.process.kill('SIGKILL'); cold?.process.kill('SIGKILL'); }, 90000);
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
    const input = { root, base, cancelAfterUsage, receiptPath: invocationLogPath({ root }, context.workspaceId, context.sessionId),
      statsPath: join(root, 'stats', 'stats.jsonl') };
    host = startChild('host', input);
    const live = await host.message;
    assert.equal(live.kind, 'ready');
    const before = await files(input);
    assert.equal(host.process.exitCode, null); assert.equal(host.process.signalCode, null);
    assert.equal(host.process.kill('SIGKILL'), true);
    const killed = await host.exit;
    assert.equal(killed.code, null); assert.equal(killed.signal, 'SIGKILL');
    cold = startChild('cold', { ...input, live });
    const restored = await cold.message;
    const coldExit = await cold.exit;
    assert.equal(coldExit.code, 0, coldExit.error);
    assert.equal(restored.kind, 'cold');
    assert.deepEqual(await files(input), before);
    console.log(JSON.stringify({ probe: 'real-router-stats-crash', cancelAfterUsage, live, killed: { pid: host.process.pid,
      code: killed.code, signal: killed.signal }, cold: restored, coldExitCode: coldExit.code,
      scope: cancelAfterUsage
        ? 'real Responses usage delivered, abort and consumer return before message_end, cancelled stats readable then host SIGKILL; pending preserved, no shutdown before kill, no remote-compute/power-loss/Gateway/ACP or authoritative settlement restoration'
        : 'real Responses, process SIGKILL after completed stream/settlement and readable raw/stats; no Router shutdown before kill, no mid-write/power-loss/Gateway/ACP or authoritative settlement restoration' }));
  } finally {
    clearTimeout(timer);
    for (const worker of [host, cold]) if (worker) {
      if (worker.process.exitCode === null && worker.process.signalCode === null) worker.process.kill('SIGKILL');
      await worker.exit.catch(() => {});
    }
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const force = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(force); }
    }
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === 'host' || process.argv[2] === 'cold') await child(process.argv[2]);
else {
  const flags = process.argv.slice(2);
  assert.ok(flags.length === 0 || (flags.length === 1 && flags[0] === '--cancel-after-usage'), 'Unknown parent flags');
  await parent(flags.includes('--cancel-after-usage'));
}
