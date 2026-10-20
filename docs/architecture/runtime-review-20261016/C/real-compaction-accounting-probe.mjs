import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SessionContextRuntimeBundle } from '../../../../src/cli/SessionContextRuntimeBundle.ts';
import { TokenAccountingRuntime, createNodeInstructionStoragePort } from '../../../../src/context/index.ts';
import { TokenBudgetManager } from '../../../../src/context/budget/TokenBudgetManager.ts';
import { parseModelConfig } from '../../../../src/model/config/parseModelConfig.ts';
import { createModelRuntime } from '../../../../src/model/ModelRuntime.ts';
import { createRouterRuntime } from '../../../../src/router/RouterRuntime.ts';
import { TokenStatsCollector } from '../../../../src/router/stats/TokenStatsCollector.ts';
import { JsonlInvocationLogSink, invocationLogPath } from '../../../../src/storage/invocationStorage.ts';
import { AgentLoop } from '../../../../src/agent/loop/AgentLoop.ts';
import { createSidecarAgentTurnCapabilities } from '../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts';
import { AgentSessionEventRecorder } from '../../../../src/agent/session/AgentSessionEventRecorder.ts';
import { JsonlTranscriptWriter } from '../../../../src/session/transcript/JsonlTranscriptWriter.ts';
import { readTranscript } from '../../../../src/session/transcript/TranscriptReader.ts';
import { replayTranscriptEntries } from '../../../../src/session/transcript/TranscriptReplay.ts';
import { commitTranscript } from '../../../../src/agent/runtime/context/CommitReceipt.ts';
import { createDefaultPermissionContext } from '../../../../src/permission/index.ts';

const project = fileURLToPath(new URL('../../../../', import.meta.url));
const self = fileURLToPath(import.meta.url);
const sessionId = 'c-real-compaction-accounting';
const json = value => JSON.parse(JSON.stringify(value));
const tokens = usage => ({ inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, totalTokens: usage.totalTokens });
const readMaybe = path => readFile(path, 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });
const projection = stats => json({ global: stats.snapshot(), session: stats.sessionSnapshot(sessionId), models: stats.modelUsageSnapshot(sessionId) });
const messageContents = messages => json(messages.map(({ role, content }) => ({ role, content })));
const exited = child => new Promise(resolve => {
  child.once('error', error => resolve({ error: error.message }));
  child.once('close', (code, signal) => resolve({ code, signal }));
});

async function cold(input) {
  const before = await Promise.all(input.paths.map(readMaybe));
  const stats = new TokenStatsCollector({ enabled: true, filePath: input.statsConfigPath });
  let restored;
  try { restored = projection(stats); } finally { stats.dispose(); }
  assert.deepEqual(restored, input.live);
  let transcript;
  if (input.transcriptPath) {
    const read = await readTranscript(input.transcriptPath), replay = replayTranscriptEntries(read.entries);
    assert.deepEqual(read.diagnostics, []); assert.deepEqual(replay.diagnostics, []);
    const boundaries = read.entries.filter(entry => entry.type === 'control_boundary');
    assert.equal(boundaries.length, input.commitFacts ? 1 : 0);
    if (input.commitFacts) {
      assert.equal(boundaries[0].runtimeCommit.receiptId, input.commitFacts.receipt.receiptId);
      assert.equal(boundaries[0].runtimeCommit.operationId, input.commitFacts.receipt.operationId);
      assert.deepEqual(messageContents(boundaries[0].boundary.snapshot.messages), input.messages);
    }
    let recoveredCommit;
    if (input.recoverCommit) {
      const saved = boundaries[0].runtimeCommit;
      let saveCalls = 0;
      const save = async () => { saveCalls++; throw Error('Recovery must not append the saved compaction again'); };
      const recoveryWriter = new JsonlTranscriptWriter({ path: input.transcriptPath });
      try {
        const first = await commitTranscript(recoveryWriter, saved.operationId, saved.input, save);
        assert.deepEqual(json(first), input.commitFacts.receipt);
        assert.equal(first.confirmation, 'entries');
        assert.deepEqual(json(await commitTranscript(recoveryWriter, saved.operationId, saved.input, save)), json(first));
        await assert.rejects(commitTranscript(recoveryWriter, saved.operationId,
          { ...saved.input, auditConflict: true }, save), /Commit operation payload conflict/);
        recoveredCommit = { receipt: json(first), repeatedReceiptEqual: true, conflictRejected: true };
      } finally { await recoveryWriter.close(); }
      const conflictWriter = new JsonlTranscriptWriter({ path: input.transcriptPath });
      try {
        await assert.rejects(commitTranscript(conflictWriter, saved.operationId,
          { ...saved.input, auditConflict: true }, save), /Commit operation payload conflict/);
      } finally { await conflictWriter.close(); }
      assert.equal(saveCalls, 0);
      recoveredCommit.freshWriterConflictRejected = true;
      recoveredCommit.saveCalls = saveCalls;
    }
    assert.equal(read.entries.filter(entry => entry.type === 'model_stream_event').length, 0);
    const results = read.entries.filter(entry => entry.type === 'turn_result');
    assert.equal(results.length, input.unknownCommit ? 0 : 1);
    if (!input.unknownCommit) assert.deepEqual(results[0].result, input.terminal.result);
    assert.deepEqual(messageContents(replay.messages), input.messages);
    transcript = { entries: read.entries.length, boundaries: boundaries.length, modelEvents: 0, result: results[0]?.result,
      turnResults: results.length,
      recoveredCommit,
      compactCommit: boundaries[0]?.runtimeCommit && { receiptId: boundaries[0].runtimeCommit.receiptId, operationId: boundaries[0].runtimeCommit.operationId },
      replayMessages: replay.messages.length, replayUsage: replay.usage, diagnostics: [] };
  }
  assert.deepEqual(await Promise.all(input.paths.map(readMaybe)), before);
  console.log(JSON.stringify({ restored, transcript, filesUnchanged: true }));
}

async function parent(loopConsumer = false, cancelWaiting = false, cancelCommit = false, unknownCommit = false, recoverCommit = false, emergencyCancel = false, routedCancel = false) {
  const root = await mkdtemp(join(tmpdir(), 'c-real-compaction-accounting-'));
  const owner = new AbortController(), wire = [], captures = [], writes = [], lifecycle = [], observed = [];
  let ssh, sshExit, reader, readerExit, router, bundle, writer;
  let enterResponse, releaseResponse, loopPending, waitingEvidence, fetchSignal;
  const responseEntered = new Promise(resolve => { enterResponse = resolve; });
  const responseGate = new Promise(resolve => { releaseResponse = resolve; });
  let enterCommit, releaseCommit, commitFacts;
  const commitEntered = new Promise(resolve => { enterCommit = resolve; });
  const commitGate = new Promise(resolve => { releaseCommit = resolve; });
  let stage = 0, append = 0;
  try {
    const listener = createServer();
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    let sshError = '';
    ssh = spawn('ssh', ['-o', 'BatchMode=yes', '-o', 'ExitOnForwardFailure=yes', '-o', 'ConnectTimeout=10',
      '-N', '-L', `127.0.0.1:${port}:127.0.0.1:8000`, 'jinan40'], { stdio: ['ignore', 'ignore', 'pipe'] });
    sshExit = exited(ssh);
    ssh.stderr.on('data', data => { sshError += String(data); });
    const base = `http://127.0.0.1:${port}/v1`;
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      try { if ((await fetch(`${base}/models`, { signal: AbortSignal.timeout(2000) })).ok) { ready = true; break; } } catch {}
      if (ssh.exitCode !== null) throw Error(sshError);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    assert.equal(ready, true, sshError);
    const config = parseModelConfig({ providers: { audit: { protocol: 'openai', url: base, apiKey: 'not-used', timeoutMs: 45000,
      retry: { requestMaxRetries: 0, streamMaxRetries: 0 },
      extraBody: { stream_options: { include_usage: true }, chat_template_kwargs: { enable_thinking: false } },
      models: { 'Qwen3.5-27B': { capabilities: { supportsStreaming: true } } },
    } } });
    const native = createModelRuntime(config, { fetch: async (url, init) => {
      const response = await fetch(url, init);
      const send = { requestBody: init.body, status: response.status };
      wire.push(send); captures.push(response.clone().text().then(body => { send.responseBody = body; }));
      if (cancelWaiting && wire.length === 1) {
        fetchSignal = init.signal;
        await Promise.all(captures);
        enterResponse();
        await responseGate;
      }
      return response;
    } });
    const ref = { id: 'audit/Qwen3.5-27B', provider: 'audit', model: 'Qwen3.5-27B' };
    const statsConfigPath = join(root, 'stats', 'stats.json'), statsPath = join(root, 'stats', 'stats.jsonl');
    router = createRouterRuntime({ enabled: true, scenarios: { default: ref }, fallback: { default: [], maxFallbacks: 0 },
      transientRetry: { enabled: false, maxAttempts: 1 }, zeroUsageRetry: { enabled: false, maxAttempts: 1 },
      tokenSaver: { enabled: false }, stats: { enabled: true, filePath: statsConfigPath },
    }, { modelRuntime: native });
    const sink = new JsonlInvocationLogSink({ root });
    const countedSink = { stage(record) { stage++; return sink.stage(record); }, append(record) {
      append++; const write = sink.append(record); writes.push(write); return write;
    } };
    bundle = new SessionContextRuntimeBundle({
      sessionKey: sessionId, projectKey: root, projectRoot: root, pilotHome: join(root, 'home'), toolResultsDir: join(root, 'tools'),
      extension: { listPromptContributions: () => [] }, instructionStorage: createNodeInstructionStoragePort(),
      toolResultSpill: { async writeTextIfAbsent() { throw Error('Unexpected spill'); }, async copyFileIfAbsent() { throw Error('Unexpected spill'); } },
      model: { async *stream(request, context) {
        const record = { keys: Object.keys(context), turnId: context.turnId, isMainAgent: context.isMainAgent,
          ownerAbortedAtStart: owner.signal.aborted,
          hasSignal: !!context.abortSignal, sameSignal: context.abortSignal === owner.signal, hasSink: !!context.invocationLogSink,
          hasWorkspace: !!context.workspaceId, hasLogicalCall: !!context.logicalCallId,
          hasAccountingCallback: typeof context.onAttemptAccounting === 'function', events: [] };
        observed.push(record);
        for await (const event of router.stream(request, context)) { record.events.push(json(event)); yield event; }
        record.closedBeforeAbort = !owner.signal.aborted;
        if (!cancelWaiting && !cancelCommit && !unknownCommit) owner.abort('audit cancellation after native summary stream and accounting close');
      } },
      tokenAccounting: new TokenAccountingRuntime({ modelConfig: config }),
      lifecycle: { async dispatch(input) { lifecycle.push(json(input)); } },
      modelProvider: 'audit', modelName: 'Qwen3.5-27B', maxContextTokens: 8192, now: () => new Date(),
    }).compose();
    const budget = new TokenBudgetManager();
    let evaluations = 0;
    const evaluateBudget = async (_request, options) => {
      if (routedCancel) {
        evaluations++;
        const max = options.maxContextTokens;
        return budget.snapshotFromTokens(max === 8192 ? 3900 : observed.length ? 1950 : 3900, max);
      }
      const high = emergencyCancel ? observed.length < 2 : evaluations < 2;
      evaluations++;
      return budget.snapshotFromTokens(high ? 7800 : 3900, 8192);
    };
    const messages = Array.from({ length: 12 }, (_, index) => ({ role: index % 2 ? 'assistant' : 'user',
      content: [{ type: 'text', text: `Turn ${index}: Maintain the audit ledger. Completed reading source. Remaining: review accounting. No files changed. `.repeat(4) }] }));
    let result, loopEvidence;
    const transcriptPath = loopConsumer ? join(root, 'transcript.jsonl') : undefined;
    if (loopConsumer) {
      writer = new JsonlTranscriptWriter({ path: transcriptPath });
      const recorder = new AgentSessionEventRecorder(writer);
      const counters = { compactCalls: 0, compactCommits: 0, prepares: 0, streams: 0, settles: 0 };
      const routedEvidence = { compactions: [], materializations: [] };
      const config = { provider: 'audit', model: 'Qwen3.5-27B', cwd: root, maxContextTokens: 8192, maxOutputTokens: 32,
        agentLoop: { preset: 'legacy' }, permissionMode: 'default',
        permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) };
      const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
        ports: { model: {
          async prepare({ request }) {
            counters.prepares++;
            if (!routedCancel) throw Error('Unexpected main prepare');
            return { request, provider: request.provider, model: request.model, maxContextTokens: 4096 };
          },
          async *stream() { counters.streams++; throw Error('Unexpected main stream'); },
          async settleInvocation() { counters.settles++; throw Error('Unexpected main settlement'); },
        }, toolExecution: { list: () => [], executeAll: async () => { throw Error('Unexpected tool execution'); } },
        budget: { evaluateRequestBudget: evaluateBudget },
        ...(routedCancel ? { materializePreparedRequest: async (prepared, candidate) => {
          routedEvidence.materializations.push({ ownerAborted: owner.signal.aborted, messages: candidate.messages.length,
            hasSummary: candidate.messages.some(message => message.content.some(block => block.type === 'text'
              && block.text.includes('[CONTEXT COMPACTION - REFERENCE ONLY]'))) });
          return { ...candidate, provider: prepared.provider, model: prepared.model };
        } } : {}) },
        context: {
          prepareForModel: async input => ({ messages: input.messages, tools: input.tools, systemPromptParts: [], diagnostics: [], boundaries: [] }),
          async tryAutoCompact(input) {
            counters.compactCalls++;
            result = await bundle.context.tryAutoCompact(input);
            if (routedCancel) routedEvidence.compactions.push({ budgetStage: input.budgetStage,
              maxContextTokens: input.maxContextTokens, hasSignal: !!input.abortSignal, resultType: result.type });
            return result;
          },
        },
        requestPolicy: { prepare: async input => ({ ...input, tools: undefined }), finalize: prepared => prepared },
      }));
      await writer.recordAcceptedInput(sessionId, 'owner-turn', messages); await recorder.startTurn(sessionId, 'owner-turn');
      const iterator = loop.run({ turn: { sessionId, turnId: 'owner-turn', messages },
        execution: { workspaceId: sessionId, abortSignal: owner.signal }, host: { invocationLogSink: countedSink,
          persistence: { async commitCompaction(candidate, operationId) {
            counters.compactCommits++;
            const receipt = await commitTranscript(writer, operationId, candidate,
              () => writer.recordCompactionReplacement(sessionId, 'owner-turn', candidate.boundary, candidate.messages));
            if (unknownCommit) {
              commitFacts = { receipt: json(receipt), messages: messageContents(candidate.messages),
                returnedReceipt: { ...json(receipt), confirmation: 'unknown' } };
              return commitFacts.returnedReceipt;
            }
            if (cancelCommit) {
              commitFacts = { receipt: json(receipt), messages: messageContents(candidate.messages), enteredBeforeAbort: !owner.signal.aborted };
              enterCommit();
              await commitGate;
            }
            return receipt;
          } } } });
      const events = [];
      let terminal;
      let loopSettled = false;
      loopPending = (async () => {
        while (true) { const next = await iterator.next(); if (next.done) { terminal = next.value; break; } events.push(next.value); }
      })();
      loopPending.then(() => { loopSettled = true; }, () => { loopSettled = true; });
      if (cancelWaiting) {
        let gateTimer;
        try { await Promise.race([responseEntered, loopPending.then(() => { throw Error('Loop ended before response gate'); }),
          new Promise((_, reject) => { gateTimer = setTimeout(() => reject(Error('Response gate timeout')), 30000); })]); }
        finally { clearTimeout(gateTimer); }
        assert.equal(wire[0].status, 200); assert.ok(wire[0].responseBody);
        owner.abort('audit owner cancellation during complete summary response delivery gate');
        await new Promise(resolve => setTimeout(resolve, 100));
        waitingEvidence = { ownerAborted: owner.signal.aborted, summaryHasSignal: observed[0].hasSignal,
          fetchSignalAborted: fetchSignal?.aborted, loopSettled, candidateReturned: result !== undefined,
          compactCommits: counters.compactCommits, mainPrepares: counters.prepares, stage, append,
          statsRequests: router.stats.snapshot().totalRequests, responseCompleteBeforeAbort: true };
        console.log(JSON.stringify({ phase: 'cancel-waiting-before-release', ...waitingEvidence }));
        assert.equal(loopSettled, false); assert.equal(result, undefined); assert.equal(fetchSignal?.aborted, false);
        assert.equal(observed[0].hasSignal, false); assert.equal(counters.compactCommits, 0);
        releaseResponse();
      }
      if (cancelCommit) {
        let gateTimer;
        try { await Promise.race([commitEntered, loopPending.then(() => { throw Error('Loop ended before commit gate'); }),
          new Promise((_, reject) => { gateTimer = setTimeout(() => reject(Error('Commit gate timeout')), 30000); })]); }
        finally { clearTimeout(gateTimer); }
        assert.equal(commitFacts.enteredBeforeAbort, true); assert.equal(commitFacts.receipt.confirmation, 'entries');
        owner.abort('audit cancellation after compaction write before receipt return');
        await new Promise(resolve => setTimeout(resolve, 100));
        const read = await readTranscript(transcriptPath);
        const boundaries = read.entries.filter(entry => entry.type === 'control_boundary');
        assert.equal(boundaries.length, 1); assert.equal(boundaries[0].runtimeCommit.receiptId, commitFacts.receipt.receiptId);
        assert.equal(loopSettled, false);
        commitFacts.beforeRelease = { ownerAborted: owner.signal.aborted, loopSettled, boundaries: boundaries.length,
          turnResults: read.entries.filter(entry => entry.type === 'turn_result').length, compactCommits: counters.compactCommits };
        console.log(JSON.stringify({ phase: 'cancel-commit-before-release', receipt: commitFacts.receipt, ...commitFacts.beforeRelease }));
        releaseCommit();
      }
      let loopError;
      try { await loopPending; } catch (error) {
        if (!unknownCommit) throw error;
        loopError = { name: error.name, code: error.code, message: error.message, receipt: json(error.receipt) };
      }
      if (unknownCommit) {
        console.log(JSON.stringify({ phase: 'unknown-commit-before-assertions', counters, loopError, eventTypes: events.map(event => event.type) }));
        assert.equal(loopError?.code, 'AGENT_LOOP_RESULT_UNKNOWN');
        assert.equal(loopError.receipt.confirmation, 'unknown');
        assert.equal(loopError.receipt.receiptId, commitFacts.receipt.receiptId);
        assert.equal(terminal, undefined);
        assert.deepEqual(counters, { compactCalls: 1, compactCommits: 1, prepares: 0, streams: 0, settles: 0 });
        assert.equal(events.filter(event => ['turn_completed', 'turn_failed', 'turn_continued'].includes(event.type)).length, 0);
        loopEvidence = { counters, loopError, eventTypes: events.map(event => event.type), terminalAbsent: true };
      } else {
      await recorder.completeTurn(terminal.result);
      console.log(JSON.stringify({ phase: 'loop-consumer-before-assertions', counters, resultType: result?.type,
        terminal: terminal.result, messages: terminal.messages.length, eventTypes: events.map(event => event.type) }));
      assert.deepEqual(counters, { compactCalls: routedCancel ? 2 : 1, compactCommits: cancelCommit ? 1 : 0,
        prepares: routedCancel ? 1 : 0, streams: 0, settles: 0 });
      if (routedCancel) {
        assert.deepEqual(routedEvidence.compactions, [
          { budgetStage: 'pre_route', maxContextTokens: 8192, hasSignal: false, resultType: 'skipped' },
          { budgetStage: 'routed', maxContextTokens: 4096, hasSignal: false, resultType: 'compacted' },
        ]);
        assert.ok(routedEvidence.materializations.some(call => call.ownerAborted && call.hasSummary));
      }
      assert.equal(terminal.result.type, 'aborted'); assert.deepEqual(json(terminal.result.usage), {});
      assert.deepEqual(messageContents(terminal.messages), cancelCommit ? commitFacts.messages : messageContents(messages));
      assert.equal(events.filter(event => event.type === 'turn_continued').length, 0);
      loopEvidence = { counters, routedEvidence: routedCancel ? routedEvidence : undefined,
        terminal: json(terminal), eventTypes: events.map(event => event.type),
        originalMessagesRetained: !cancelCommit, committedSnapshotRetained: cancelCommit };
      }
      await writer.close();
    } else {
      result = await bundle.context.tryAutoCompact({ sessionId, turnId: 'owner-turn', messages, abortSignal: owner.signal,
        budgetEvaluator: evaluateBudget });
    }
    await Promise.all(captures);
    const rawPath = invocationLogPath({ root }, sessionId, sessionId);
    const summaryCount = emergencyCancel ? 2 : 1;
    const summaryObservation = observed[0], finalSummaryObservation = observed.at(-1);
    console.log(JSON.stringify({ phase: 'summary-observed-before-assertions', sends: wire.length, statuses: wire.map(send => send.status),
      ownerAborted: owner.signal.aborted, resultType: result.type, tier: result.tier, summaryGenerated: result.result?.summaryGenerated,
      error: result.result?.error, diagnostics: result.result?.diagnostics, summaryUsage: result.result?.summaryUsage,
      context: summaryObservation && { ...summaryObservation, events: Object.fromEntries([...new Set(summaryObservation.events.map(event => event.type))]
        .map(type => [type, summaryObservation.events.filter(event => event.type === type).length])) },
      stage, append, rawAbsent: (await readMaybe(rawPath)) === null, statsRequests: router.stats.snapshot().totalRequests }));
    assert.equal(wire.length, summaryCount); assert.ok(wire.every(send => send.status === 200)); assert.equal(observed.length, summaryCount);
    assert.equal(summaryObservation.sameSignal, !loopConsumer); assert.equal(summaryObservation.hasSignal, !loopConsumer);
    assert.equal(summaryObservation.closedBeforeAbort, !cancelWaiting);
    for (const field of ['hasSink', 'hasWorkspace', 'hasLogicalCall', 'hasAccountingCallback']) assert.equal(summaryObservation[field], false);
    assert.equal(summaryObservation.turnId, 'compact'); assert.equal(summaryObservation.isMainAgent, false);
    if (emergencyCancel) {
      assert.equal(observed[0].ownerAbortedAtStart, false);
      assert.equal(observed[1].ownerAbortedAtStart, true);
      assert.equal(observed[1].hasSignal, false);
      assert.equal(observed[1].closedBeforeAbort, false);
      assert.equal(result.result.trigger, 'reactive'); assert.equal(result.result.cacheReset, true);
    }
    assert.equal(owner.signal.aborted, !unknownCommit); assert.equal(result.type, 'compacted'); assert.equal(result.tier, 'full');
    assert.equal(result.result.summaryGenerated, true); assert.ok(result.result.summaryMessage);
    assert.ok(result.messages.some(message => message.content.some(block => block.type === 'text' && block.text.includes('[CONTEXT COMPACTION - REFERENCE ONLY]'))));
    const summaryEvents = finalSummaryObservation.events.filter(event => event.type === 'usage');
    assert.equal(summaryEvents.length, 1); assert.deepEqual(tokens(result.result.summaryUsage), tokens(summaryEvents[0].usage));
    const rawFrames = wire[summaryCount - 1].responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]').map(line => JSON.parse(line.slice(6)));
    const rawUsage = rawFrames.find(frame => frame.usage)?.usage;
    assert.deepEqual(tokens(result.result.summaryUsage), { inputTokens: rawUsage.prompt_tokens, outputTokens: rawUsage.completion_tokens, totalTokens: rawUsage.total_tokens });
    const postCompact = lifecycle.filter(event => event.event === 'PostCompact').at(-1);
    assert.equal(postCompact.payload.status, 'success'); assert.deepEqual(tokens(postCompact.payload.summaryUsage), tokens(result.result.summaryUsage));
    assert.equal(stage, 0); assert.equal(append, 0); assert.equal(await readMaybe(rawPath), null);
    const summaryRecords = (await readFile(statsPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(summaryRecords.length, summaryCount); assert.equal(typeof summaryRecords[0].invocationId, 'string');
    assert.ok(summaryRecords[0].invocationId.length > 0);
    assert.ok(summaryRecords[0].attemptId); assert.equal(summaryRecords[0].status, 'completed');
    assert.deepEqual(tokens(summaryRecords.at(-1).usage), tokens(result.result.summaryUsage));
    if (emergencyCancel) {
      for (let index = 0; index < summaryCount; index++) {
        const usage = observed[index].events.find(event => event.type === 'usage').usage;
        assert.deepEqual(tokens(summaryRecords[index].usage), tokens(usage));
        assert.equal(summaryRecords[index].status, 'completed');
        const frames = wire[index].responseBody.split('\n').filter(line => line.startsWith('data: ') && line !== 'data: [DONE]').map(line => JSON.parse(line.slice(6)));
        const raw = frames.find(frame => frame.usage).usage;
        assert.deepEqual(tokens(usage), { inputTokens: raw.prompt_tokens, outputTokens: raw.completion_tokens, totalTokens: raw.total_tokens });
      }
      assert.notEqual(summaryRecords[0].attemptId, summaryRecords[1].attemptId);
      assert.deepEqual(lifecycle.filter(event => event.event === 'PostCompact').map(event => event.payload.trigger), ['auto', 'reactive']);
    }
    // The same runtime/sink can audit an explicit invocation; this is a separate control request.
    const controlEvents = [];
    for await (const event of native.stream({ provider: 'audit', model: 'Qwen3.5-27B', stream: true, maxOutputTokens: 16,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply OK.' }] }] },
    { invocation: { sink: countedSink, context: { workspaceId: sessionId, sessionId, turnId: 'control',
      runId: 'control', logicalCallId: `${sessionId}:control:1`, caller: 'agent' } } })) controlEvents.push(event);
    await Promise.all(captures); await Promise.all(writes);
    const receipts = (await readFile(rawPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(wire.length, summaryCount + 1); assert.equal(wire[summaryCount].status, 200); assert.equal(stage, 1); assert.equal(append, 1);
    assert.equal(receipts.length, 1); assert.equal(receipts[0].requestBody, wire[summaryCount].requestBody);
    assert.equal(receipts[0].responseBody, wire[summaryCount].responseBody); assert.equal(receipts[0].responseComplete, true);
    const live = projection(router.stats); assert.equal(live.global.totalRequests, summaryCount);
    await router.shutdown();
    reader = spawn(process.execPath, ['--import', 'tsx', self, 'cold'], { cwd: project,
      env: { ...process.env, C_COMPACTION_COLD_INPUT: JSON.stringify({ paths: [rawPath, statsPath, ...(transcriptPath ? [transcriptPath] : [])],
        statsConfigPath, live, transcriptPath, terminal: loopEvidence?.terminal,
        messages: cancelCommit || unknownCommit ? commitFacts.messages : messageContents(messages), commitFacts, unknownCommit, recoverCommit }) }, stdio: ['ignore', 'pipe', 'pipe'] });
    readerExit = exited(reader);
    let output = '', error = '';
    reader.stdout.on('data', data => { output += String(data); }); reader.stderr.on('data', data => { error += String(data); });
    const timer = setTimeout(() => reader.kill('SIGKILL'), 30000);
    let exit; try { exit = await readerExit; } finally { clearTimeout(timer); }
    assert.equal(exit.code, 0, error);
    console.log(JSON.stringify({ probe: routedCancel ? 'real-compaction-routed-post-close-abort' : emergencyCancel ? 'real-compaction-loop-emergency-after-cancel' : recoverCommit ? 'real-compaction-loop-unknown-commit-recovery' : unknownCommit ? 'real-compaction-loop-unknown-commit' : cancelCommit ? 'real-compaction-loop-cancel-commit' : cancelWaiting ? 'real-compaction-loop-cancel-waiting' : loopConsumer ? 'real-compaction-loop-consumer-post-close-abort' : 'real-compaction-accounting-post-close-abort', summaryUsage: result.result.summaryUsage,
      emergencyEvidence: emergencyCancel ? { summaryRecords, calls: observed.map(({ events, ...context }) => ({ ...context,
        usage: events.find(event => event.type === 'usage')?.usage })), postCompacts: lifecycle.filter(event => event.event === 'PostCompact').map(event => event.payload) } : undefined,
      rawUsage, summaryRecord: summaryRecords[0], postCompact: postCompact.payload, resultType: result.type, tier: result.tier,
      summaryGenerated: result.result.summaryGenerated, ownerAborted: owner.signal.aborted, evaluations,
      contextKeys: summaryObservation.keys, stageAfterSummary: 0, appendAfterSummary: 0, rawAbsentAfterSummary: true,
      control: { stage, append, receiptId: receipts[0].requestLogId, requestResponseMatches: true,
        usage: controlEvents.find(event => event.type === 'usage')?.usage }, live, cold: JSON.parse(output), coldExitCode: exit.code,
      loopEvidence: loopEvidence && { ...loopEvidence, terminal: loopEvidence.terminal && { result: loopEvidence.terminal.result,
        messages: loopEvidence.terminal.messages.length } },
      waitingEvidence,
      commitFacts: commitFacts && { ...commitFacts, messages: commitFacts.messages.length },
      scope: routedCancel
        ? 'real routed native summary after fixture prepare changes context cap; controlled budget and post-close abort, budget-preview materialization can run but Loop blocks replacement and main send; no actual provider route selection/stdio/Gateway/ACP/crash or settlement acceptance'
        : emergencyCancel
        ? 'real auto and reactive emergency summaries; fixture budget holds high until second summary, owner aborted after first native close; Loop blocks replacement and main calls, not natural overflow/remote cancellation/stdio/Gateway/ACP/crash or settlement acceptance'
        : recoverCommit
        ? 'real summary/actual JSONL snapshot and controlled unknown receipt; independent cold commitTranscript lookup restores same receipt with zero save calls and rejects payload conflicts, not default Session reconciliation/ModelInvoker settlement/stdio/Gateway/ACP/crash acceptance'
        : unknownCommit
        ? 'real summary/production Loop and actual JSONL snapshot; controlled host returns unknown after write, Loop propagates unknown without terminal/main call; cold snapshot read is not reconciliation, no Gateway/stdio/ACP/crash acceptance'
        : cancelCommit
        ? 'real summary and production Loop/JSONL compaction committed before owner abort; controlled receipt-return gate/budget/context, no Gateway/stdio/ACP/crash or billed cost acceptance'
        : cancelWaiting
        ? 'real complete summary response gated before runtime delivery; owner abort leaves Loop cleanup pending until release, then candidate blocked; controlled budget/passthrough context, no natural network or remote compute cancellation/Gateway/stdio/ACP/crash acceptance'
        : loopConsumer
        ? 'production Loop/native compaction/JSONL consumer; controlled budget, passthrough request context and post-close cancellation; no Gateway/stdio/ACP/crash/natural generation cancellation or billed cost acceptance'
        : 'native session context bundle and real unmodified summary; controlled budget and post-close cancellation; returned candidate only, no Loop persistence, Gateway, stdio, ACP, crash, natural generation cancellation or billed cost acceptance' }));
  } finally {
    releaseResponse();
    releaseCommit();
    if (loopPending) await loopPending.catch(() => {});
    bundle?.promptContributions.registry.dispose();
    await writer?.close();
    if (reader && reader.exitCode === null && reader.signalCode === null) reader.kill('SIGKILL');
    if (readerExit) await readerExit;
    await Promise.allSettled(captures); await Promise.allSettled(writes); await router?.shutdown();
    if (ssh && ssh.exitCode === null && ssh.signalCode === null) {
      ssh.kill('SIGTERM'); const timer = setTimeout(() => ssh.kill('SIGKILL'), 2000);
      try { await sshExit; } finally { clearTimeout(timer); }
    }
    await rm(root, { recursive: true, force: true });
  }
}

if (process.argv[2] === 'cold') await cold(JSON.parse(process.env.C_COMPACTION_COLD_INPUT));
else { assert.ok(process.argv.length === 2 || (process.argv.length === 3 && ['--loop-consumer', '--cancel-waiting', '--cancel-commit', '--unknown-commit', '--unknown-commit-recovery', '--emergency-after-cancel', '--routed-cancel'].includes(process.argv[2])));
  await parent(process.argv.length === 3, process.argv[2] === '--cancel-waiting', process.argv[2] === '--cancel-commit',
    ['--unknown-commit', '--unknown-commit-recovery'].includes(process.argv[2]), process.argv[2] === '--unknown-commit-recovery',
    process.argv[2] === '--emergency-after-cancel', process.argv[2] === '--routed-cancel'); }
