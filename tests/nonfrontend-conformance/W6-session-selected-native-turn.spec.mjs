import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import test from 'node:test';
import { createAgentSessionWithStorageAsync } from '../../src/agent/session/createAgentSession.ts';
import { createAgentProjectSessionStorage, initializeAgentProjectSessionScope,
  readAgentProjectSessionPersistence } from '../../src/session/storage/ProjectSessionStorage.ts';
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from '../../src/agent/modules/transport/AgentLoopDeploymentProfile.ts';
import { MODULE_SLOT_CONTRACTS } from '../../src/composition/types.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';
import { JsonlSessionPersistence } from '../../src/session/persistence/JsonlSessionPersistence.ts';

const coldResume = process.env.W6_SESSION_COLD_RESUME === '1';
const formatUpgrade = process.env.W6_SESSION_FORMAT_UPGRADE === '1';
const migrationFailure = process.env.W6_SESSION_MIGRATION_FAILURE === '1';

test((migrationFailure ? 'migration failure reopen: ' : formatUpgrade ? 'explicit format upgrade: ' : coldResume ? 'cross-process resume: ' : '') + 'W6 actual Session default native sidecar completes selected HTTP model tool context turn with saved receipts', async t => {
  const root = join(process.env.W6_ARTIFACT_ROOT, 'selected-native-turn');
  mkdirSync(root, { recursive: true });
  const sessionId = 'selected-native-turn-session', turnId = 'selected-native-turn';
  const runId = 'selected-native-turn-run', operationId = 'selected-native-turn-operation';
  const toolId = 'selected-native-identity';
  const descriptor = { name: 'selected_identity', description: 'Read selected local identity',
    inputSchema: { type: 'object', properties: { marker: { type: 'string' } }, required: ['marker'] } };
  const methods = { modelProvider: ['prepare', 'stream'], tools: ['execute'],
    context: ['prepare_for_model', 'apply_tool_results'] };
  const discoveries = [], posts = [], failures = [], observations = [], fallback = [];
  const server = createServer((request, response) => {
    void (async () => {
      const slot = request.url.split('/').at(-1);
      if (request.method === 'GET') {
        discoveries.push(slot);
        response.end(JSON.stringify({ protocolVersion: '2.0', implementationId: 'selected-' + slot,
          contract: MODULE_SLOT_CONTRACTS[slot], transport: 'module-http-v2', methods: methods[slot] }));
        return;
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      posts.push({ slot, body });
      const payload = body.payload;
      let result;
      if (slot === 'modelProvider' && payload.operation === 'prepare') {
        result = { prepared: { request: payload.request, provider: 'selected-provider', model: 'selected-model' } };
      } else if (slot === 'modelProvider') {
        const previous = payload.request.messages.flatMap(message => message.content)
          .find(block => block.type === 'tool_result' && block.toolCallId === toolId);
        assert.ok(payload.request.tools.some(tool => tool.name === descriptor.name));
        assert.ok(payload.request.systemPrompt.includes('selected-context-prompt'));
        result = { events: [{ type: 'request_started', provider: 'selected-provider', model: 'selected-model' },
          { type: 'message_start', role: 'assistant' },
          ...(previous ? [{ type: 'text_delta', text: 'selected-turn-complete' }]
            : [{ type: 'tool_call_start', id: toolId, name: descriptor.name },
              { type: 'tool_call_end', toolCall: { id: toolId, name: descriptor.name, input: { marker: 'original-turn-input' } } }]),
          { type: 'message_end', finishReason: previous ? 'stop' : 'tool_call' }] };
      } else if (slot === 'tools') {
        assert.equal(payload.name, descriptor.name);
        assert.equal(payload.arguments.marker, 'original-turn-input');
        result = { type: 'success', toolCallId: payload.toolCallId, toolName: payload.name,
          content: [{ type: 'text', text: 'selected-native-tool-result' }],
          startedAt: '2026-10-25T00:00:00Z', completedAt: '2026-10-25T00:00:01Z' };
      } else if (payload.operation === 'apply_tool_results') {
        const appendedMessages = [payload.input.toolResultMessage, ...(payload.input.supplementalMessages ?? [])];
        result = { result: { messages: [...payload.input.messages, ...appendedMessages], appendedMessages, diagnostics: [] } };
      } else {
        result = { result: { messages: payload.input.messages, tools: [descriptor],
          systemPrompt: 'selected-context-prompt', systemPromptParts: ['selected-context-prompt'], diagnostics: [], boundaries: [] } };
      }
      response.end(JSON.stringify({ kind: 'response', messageId: 'response-' + body.messageId,
        inReplyTo: body.messageId, requestId: body.requestId, ok: true, payload: result }));
    })().catch(error => { failures.push(error); response.destroy(); });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const moduleBindings = Object.fromEntries(Object.keys(methods).map(slot => [slot, {
    enabled: true, implementationId: 'selected-' + slot, contract: MODULE_SLOT_CONTRACTS[slot],
    transport: 'module-http-v2', endpoint, manifestPath: '/manifest/' + slot, callPath: '/call/' + slot,
    timeoutMs: 5000, methods: methods[slot],
    ...(slot === 'tools' ? { tools: [{ ...descriptor, readOnly: true, concurrencySafe: true }] } : {}),
  }]));
  const storageOptions = { projectRoot: root, pilotHome: root, sessionId };
  const storage = createAgentProjectSessionStorage(storageOptions);
  const registry = new ToolRegistry();
  const forbid = name => () => { fallback.push(name); throw new Error('Unexpected fallback ' + name); };
  let created, selected;
  try {
    await initializeAgentProjectSessionScope(storage, { sessionId, projectRoot: root, workspaceCwd: root });
    const profile = resolveAgentLoopDeploymentProfile({ cwd: root,
      env: { ...process.env, NODE_OPTIONS: '', PILOTDECK_AGENT_LOOP_TRANSPORT: 'stdio',
        PILOTDECK_AGENT_LOOP_SIDECAR_PATH: undefined, PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND: undefined,
        PILOTDECK_AGENT_LOOP_FACTORY: undefined, PILOTDECK_TELEMETRY_DISABLED: '1' } });
    created = await createAgentSessionWithStorageAsync({ sessionId, storage, collectFileArtifacts: false,
      config: { provider: 'selected-provider', model: 'selected-model', cwd: root, maxContextTokens: 32768,
        maxOutputTokens: 1024, permissionMode: 'bypassPermissions',
        permissionContext: { mode: 'bypassPermissions', cwd: root, additionalWorkingDirectories: [],
          canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } }, moduleBindings },
      agentLoopFactory: createAgentLoopDeploymentFactory(profile, { transportObserver: { observe(row) { observations.push(row); } } }),
      dependencies: { router: {}, tools: { registry }, context: { prepareForModel: forbid('context') },
        ports: { model: { prepare: forbid('model.prepare'), stream: forbid('model.stream') },
          tools: { list: () => [], executeAll: forbid('tools') } } },
      onSelectedPortAssembly(records) { selected = records; } });
    assert.deepEqual(discoveries, []);
    const events = [];
    for await (const event of created.handle.submit({ type: 'text', text: 'selected-native-input' },
      { turnId, execution: { runId, operationId }, maxTurns: 3 })) events.push(event);
    assert.equal(events.filter(event => event.type === 'turn_completed' && event.result.type === 'success').length, 1,
      JSON.stringify({ events, failures: failures.map(error => error.message), posts }));
    assert.equal(posts.filter(row => row.slot === 'tools').length, 1);
    assert.equal(posts.filter(row => row.slot === 'modelProvider' && row.body.payload.operation === 'stream').length, 2);
    assert.equal(posts.filter(row => row.slot === 'context' && row.body.payload.operation === 'apply_tool_results').length, 1);
    assert.ok(observations.some(row => row.type === 'handshake_completed'));
    assert.deepEqual(new Set(discoveries), new Set(['modelProvider', 'tools', 'context']));
    assert.equal(discoveries.length, 3);
    assert.deepEqual(fallback, []);
    assert.deepEqual(failures, []);
    await created.handle.dispose();
    assert.equal(created.handle.state, 'disposed');
    const saved = await readAgentProjectSessionPersistence(storageOptions);
    const entries = saved.entries.filter(entry => entry.turnId === turnId);
    assert.equal(entries.filter(entry => entry.type === 'accepted_input').length, 1);
    const tool = entries.filter(entry => entry.type === 'tool_result');
    assert.equal(tool.length, 1);
    assert.equal(tool[0].result.toolCallId, toolId);
    assert.ok(JSON.stringify(tool[0]).includes('selected-native-tool-result'));
    assert.ok(tool[0].runtimeCommit?.receiptId);
    const terminal = entries.filter(entry => entry.type === 'turn_result');
    assert.equal(terminal.length, 1);
    assert.equal(terminal[0].result.type, 'success');
    assert.ok(terminal[0].runtimeCommit?.receiptId);
    assert.notEqual(terminal[0].runtimeCommit.receiptId, tool[0].runtimeCommit.receiptId);
    assert.equal(entries.filter(entry => entry.type === 'model_request').length, 2);
    if (formatUpgrade) {
      assert.equal(coldResume, true);
      const path = storage.transcriptPath;
      const currentBytes = readFileSync(path, 'utf8');
      writeFileSync(join(root, 'original-format1.jsonl'), currentBytes);
      const encoded = currentBytes.trim().split('\n').map(JSON.parse);
      const future = structuredClone(encoded);
      future.at(-1).transcriptFormatVersion = 2;
      const futureBytes = future.map(JSON.stringify).join('\n') + '\n';
      writeFileSync(join(root, 'unsupported-format2.jsonl'), futureBytes);
      writeFileSync(path, futureBytes);
      const unsupported = new JsonlSessionPersistence({ path });
      let refusalDiagnostics;
      try {
        const rejectedHistory = await unsupported.load();
        refusalDiagnostics = rejectedHistory.diagnostics;
        assert.deepEqual(rejectedHistory.entries, []);
        assert.ok(refusalDiagnostics.some(row => row.code === 'transcript_format_unsupported' && row.severity === 'error'));
        const last = saved.entries.at(-1);
        await assert.rejects(unsupported.append({ ...last, sequence: last.sequence + 1,
          entryId: 'future-refused-append', parentEntryId: last.entryId }), /invalid session transcript/);
        await assert.rejects(unsupported.upgradeFormat(), /invalid session transcript/);
        assert.equal(readFileSync(path, 'utf8'), futureBytes);
      } finally { await unsupported.close(); }
      // Exercise the shipped legacy envelope around actual owner-generated facts.
      const legacyBytes = encoded.map((row, index) => {
        const { transcriptFormatVersion, ...entry } = row;
        return JSON.stringify(index % 2 ? { ...entry, transcriptFormatVersion: 0 } : entry);
      }).join('\n') + '\n';
      writeFileSync(path, legacyBytes);
      if (migrationFailure) {
        const observations = [];
        for (const stage of ['partial-temporary-write', 'publish-rename']) {
          const failedOwner = new JsonlSessionPersistence({ path });
          const failure = new Error('controlled migration refusal: ' + stage);
          const originalWrite = fs.writeFile;
          let injected = 0, temporaryPath;
          const mock = stage === 'partial-temporary-write'
            ? t.mock.method(fs, 'writeFile', async (target, body, options) => {
              if (String(target).startsWith(path + '.') && String(target).endsWith('.upgrade.tmp')) {
                injected++; temporaryPath = String(target);
                await originalWrite(target, String(body).slice(0, 19), options);
                assert.equal(readFileSync(path, 'utf8'), legacyBytes);
                assert.equal(readFileSync(temporaryPath, 'utf8').length, 19);
                throw failure;
              }
              return originalWrite(target, body, options);
            })
            : t.mock.method(fs, 'rename', async (source, destination) => {
              assert.equal(destination, path);
              injected++; temporaryPath = String(source);
              const staged = readFileSync(temporaryPath, 'utf8').trim().split('\n').map(JSON.parse);
              assert.equal(staged.length, saved.entries.length);
              assert.ok(staged.every(row => row.transcriptFormatVersion === 1));
              assert.equal(readFileSync(path, 'utf8'), legacyBytes);
              throw failure;
            });
          syncBuiltinESMExports();
          try {
            await assert.rejects(failedOwner.upgradeFormat(), error => error === failure);
            assert.equal(injected, 1);
            assert.equal(readFileSync(path, 'utf8'), legacyBytes);
            assert.equal(existsSync(temporaryPath), false);
            assert.equal(existsSync(path + '.writer.lock'), true);
          } finally {
            mock.mock.restore(); syncBuiltinESMExports(); await failedOwner.close();
          }
          assert.equal(existsSync(path + '.writer.lock'), false);
          const reader = new JsonlSessionPersistence({ path });
          try {
            assert.deepEqual((await reader.load()).entries, saved.entries);
            assert.equal(readFileSync(path, 'utf8'), legacyBytes);
          } finally { await reader.close(); }
          const transcriptDirectory = path.slice(0, path.lastIndexOf('/'));
          const actualBackups = readdirSync(transcriptDirectory).filter(name => name.startsWith(path.split('/').at(-1) + '.') && name.endsWith('.format-0.backup'));
          assert.equal(actualBackups.length, observations.length + 1);
          assert.ok(actualBackups.every(name => readFileSync(join(transcriptDirectory, name), 'utf8') === legacyBytes));
          observations.push({ stage, originalErrorPreserved: true, injected, originalBytesUnchanged: true,
            temporaryCleaned: true, lockReleased: true, reopenedLogicalEntries: saved.entries.length,
            backups: actualBackups.map(name => join(transcriptDirectory, name)) });
        }
        const failureEvidence = { observations, entries: saved.entries.length,
          toolReceipt: tool[0].runtimeCommit.receiptId, turnReceipt: terminal[0].runtimeCommit.receiptId,
          boundary: 'Actual complete selected Session facts;controlled fs temporary-write/rename refusal,graceful close/reopen. Not OS crash,fsync failure,cleanup refusal,business schema migration or remote effect.' };
        writeFileSync(join(root, 'migration-failure-evidence.json'), JSON.stringify(failureEvidence, null, 2) + '\n');
        console.log('W6_SESSION_SELECTED_MIGRATION_FAILURE ' + JSON.stringify(failureEvidence));
      }
      const migrating = new JsonlSessionPersistence({ path });
      let upgrade;
      try {
        assert.deepEqual((await migrating.load()).entries, saved.entries);
        assert.equal(readFileSync(path, 'utf8'), legacyBytes, 'read must not migrate history');
        upgrade = await migrating.upgradeFormat();
        assert.deepEqual([upgrade.status, upgrade.fromVersion, upgrade.toVersion], ['upgraded', 0, 1]);
        assert.equal(readFileSync(upgrade.backupPath, 'utf8'), legacyBytes);
        assert.deepEqual((await migrating.load()).entries, saved.entries);
        assert.equal((await migrating.upgradeFormat()).status, 'unchanged');
        assert.ok(readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse).every(row => row.transcriptFormatVersion === 1));
      } finally { await migrating.close(); }
      const evidence = { upgrade, refusalDiagnostics, futureBytesPreserved: true, legacyBackupExact: true,
        logicalHistoryUnchanged: true, entries: saved.entries.length,
        watermark: { sequence: saved.entries.at(-1).sequence, entryId: saved.entries.at(-1).entryId },
        toolReceipt: tool[0].runtimeCommit.receiptId, turnReceipt: terminal[0].runtimeCommit.receiptId,
        boundary: 'Actual generated native Session facts wrapped in shipped legacy envelope versions absent/0. Only transcriptFormatVersion migrates;business schema untouched. Future2 refuses whole history/append/upgrade. No released historical business-schema or crash/fsync claim.' };
      writeFileSync(join(root, 'format-upgrade-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_SESSION_SELECTED_FORMAT_UPGRADE ' + JSON.stringify(evidence));
    }
    if (coldResume) {
      const originalEntries = structuredClone(saved.entries);
      const beforePosts = posts.length, beforeDiscoveries = discoveries.length;
      const inputPath = join(root, 'resume-input.json'), outputPath = join(root, 'resume-output.json');
      writeFileSync(inputPath, JSON.stringify({ config: { provider: 'selected-provider', model: 'selected-model',
        cwd: root, maxContextTokens: 32768, maxOutputTokens: 1024, permissionMode: 'bypassPermissions',
        permissionContext: { mode: 'bypassPermissions', cwd: root, additionalWorkingDirectories: [],
          canPrompt: false, bypassAvailable: true, rules: { allow: [], deny: [], ask: [] } }, moduleBindings },
        sessionId, projectStorage: { projectRoot: root, pilotHome: root } }, null, 2) + '\n');
      const worker = fileURLToPath(new URL('./W6-session-selected-cold-resume-worker.mjs', import.meta.url));
      const child = spawn(process.execPath, ['--import', 'tsx', worker, inputPath, outputPath],
        { env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
      let output = '';
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.on('data', chunk => { output += chunk; });
      const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
      const exit = await new Promise((resolve, reject) => {
        child.once('error', reject); child.once('close', (code, signal) => resolve({ code, signal }));
      }).finally(() => clearTimeout(timer));
      writeFileSync(join(root, 'resume-worker.log'), output);
      assert.deepEqual(exit, { code: 0, signal: null }, output);
      const resumed = JSON.parse(readFileSync(outputPath, 'utf8'));
      assert.notEqual(resumed.pid, process.pid);
      assert.equal(resumed.pid, child.pid);
      assert.throws(() => process.kill(resumed.pid, 0), error => error.code === 'ESRCH');
      assert.equal(posts.filter(row => row.slot === 'tools').length, 1, 'completed tool must not be replayed after resume');
      const laterPosts = posts.slice(beforePosts);
      assert.deepEqual(laterPosts.map(row => [row.slot, row.body.payload.operation]),
        [['context', 'prepare_for_model'], ['modelProvider', 'prepare'], ['modelProvider', 'stream']]);
      assert.equal(discoveries.length - beforeDiscoveries, 2, 'only used model/context peers rediscovered by new Session');
      const laterModel = laterPosts.find(row => row.body.payload.operation === 'stream');
      assert.ok(laterModel.body.payload.request.messages.some(message => message.content.some(block =>
        block.type === 'text' && block.text === 'selected-native-followup')));
      assert.ok(laterModel.body.payload.request.messages.some(message => message.content.some(block =>
        block.type === 'tool_result' && block.toolCallId === toolId)));
      const recovered = await readAgentProjectSessionPersistence(storageOptions);
      assert.deepEqual(recovered.entries.slice(0, originalEntries.length), originalEntries);
      assert.equal(recovered.entries.filter(entry => entry.type === 'accepted_input').length, 2);
      assert.equal(recovered.entries.filter(entry => entry.type === 'tool_result').length, 1);
      assert.equal(recovered.entries.filter(entry => entry.type === 'model_request').length, 3);
      assert.equal(recovered.entries.filter(entry => entry.type === 'turn_result').length, 2);
      const followup = recovered.entries.find(entry => entry.turnId === 'selected-native-followup-turn' && entry.type === 'turn_result');
      assert.equal(followup.result.type, 'success');
      assert.ok(followup.runtimeCommit?.receiptId);
      assert.notEqual(followup.runtimeCommit.receiptId, terminal[0].runtimeCommit.receiptId);
      assert.ok(resumed.selected.every(row => !selected.some(previous => previous.instanceId === row.instanceId)));
      const recoveryEvidence = { parentPid: process.pid, resumedPid: resumed.pid, resumedProcessExited: true,
        resumed, originalPrefixUnchanged: true, originalEntries: originalEntries.length,
        originalToolReceipt: tool[0].runtimeCommit.receiptId, originalTurnReceipt: terminal[0].runtimeCommit.receiptId,
        followupReceipt: followup.runtimeCommit.receiptId, acceptedInputs: 2, toolResults: 1, modelRequests: 3, turnResults: 2,
        newDiscoveries: discoveries.slice(beforeDiscoveries), newPosts: laterPosts.map(row => ({ slot: row.slot,
          operation: row.body.payload.operation, runId: row.body.runId, operationId: row.body.operationId })),
        boundary: 'Separate Node process resumes exact closed native JSONL via requireExisting scope and default sidecar. Original local HTTP peers stay in parent;graceful shutdown,not crash/power loss or remote-effect recovery. Completed tool is not dispatched again.' };
      writeFileSync(join(root, 'recovery-evidence.json'), JSON.stringify(recoveryEvidence, null, 2) + '\n');
      console.log('W6_SESSION_SELECTED_COLD_RESUME ' + JSON.stringify(recoveryEvidence));
    }
    const evidence = { selected: selected.map(row => ({ moduleId: row.moduleId, instanceId: row.instanceId })),
      discoveries: discoveries.slice(0, 3), posts: posts.slice(0, 8).map(row => ({ slot: row.slot, operation: row.body.payload.operation,
        runId: row.body.runId, operationId: row.body.operationId })), observations,
      acceptedInputs: 1, toolResults: 1, modelRequests: 2, turnResults: 1,
      originalToolReceipt: tool[0].runtimeCommit.receiptId, originalTurnReceipt: terminal[0].runtimeCommit.receiptId,
      entryTypes: entries.map(entry => entry.type), handleState: created.handle.state,
      boundary: 'Actual default stdio sidecar/AgentLoop,Session/Handle and JSONL persistence with three controlled native HTTP peers. No manual recorder facts,synthetic loop,real deployed provider,remote business mutation,OS crash or full capability/schema/lifecycle authority.' };
    writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_SESSION_SELECTED_NATIVE_TURN ' + JSON.stringify(evidence));
  } finally {
    try { if (created) await created.handle.dispose(); else await storage.dispose(); }
    finally { registry.dispose(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  }
});
