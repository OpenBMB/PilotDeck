import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { AlwaysOnChatHistoryOutput } from '../../src/always-on/tool/AlwaysOnChatHistoryTool.js';
import { createProjectSessionReadSideBundle } from '../../src/session/history/ProjectSessionReadSideBundle.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };
async function bounded<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Native history stop gate timed out')), 5000); })]); }
  finally { clearTimeout(timer); }
}

test('W5 public AO stop completes before detached admitted native history read then retained alias returns original result', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'history-stop-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const now = new Date('2026-10-25T00:00:00Z'), sessionId = 'history-stop-chat';
  const history = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId, now: () => now });
  await history.events.append(sessionId, 'original-turn', { type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text: 'Original native history after stop' }] }] });
  await history.flush(); await history.dispose();
  const before = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
  const native = createProjectSessionReadSideBundle(), readEntered = gate(), readRelease = gate();
  let reads = 0, catalogs = 0, decisions = 0, submits = 0;
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [], config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'history-stop-parent',
    alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} },
    sessionCatalog: { async list(input) { catalogs++; return native.catalog.list(input); } },
    sessionTranscriptReader: {
      async read(input) {
        reads++; assert.deepEqual(input, { projectRoot: projectKey, pilotHome: home, sessionId });
        readEntered.resolve(); await readRelease.promise; return native.transcriptReader.read(input);
      },
      readUserPromptDigest: input => native.transcriptReader.readUserPromptDigest(input),
    } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  const tools = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled history read' } }; } });
  const turnEntered = gate(), turnRelease = gate(), closes: string[] = [];
  let context: PilotDeckToolRuntimeContext | undefined;
  manager.bindAgentGateway({ async *submitTurn(input) {
    submits++; context = { sessionId: input.sessionKey, turnId: input.runId, cwd: projectKey, permissionMode: 'bypassPermissions', now: () => now,
      permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
    turnEntered.resolve(); await turnRelease.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  let reading: ReturnType<ToolRuntime['execute']> | undefined;
  try {
    await manager.start(); await bounded(turnEntered.promise); assert.ok(context);
    // The public caller owns this read independently of the controlled Gateway turn.
    reading = tools.execute({ id: 'held-native-history', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    let readSettled = false; void reading.then(() => { readSettled = true; });
    await bounded(readEntered.promise); const stopping = manager.stop(); assert.equal(manager.stop(), stopping);
    turnRelease.resolve(); await bounded(stopping);
    assert.equal(readSettled, false); assert.equal(reads, 1); assert.equal(catalogs, 1);
    assert.equal(closes.length, 1); assert.equal(manager.getSessionOverrides().get(context.sessionId), undefined);
    assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    const terminal = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(terminal.length, 1); assert.equal(terminal[0].outcome, 'no_plan');
    const retired = await tools.execute({ id: 'retired-native-history', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    assert.equal(retired.type, 'error'); if (retired.type === 'error') assert.match(retired.error.message, /only available during Always-On discovery/);
    assert.equal(reads, 1); assert.equal(catalogs, 1);
    readRelease.resolve(); const result = await bounded(reading);
    assert.equal(result.type, 'success'); if (result.type !== 'success') assert.fail('Expected admitted read result');
    assert.equal(result.toolCallId, 'held-native-history'); assert.equal(result.toolName, 'always_on_read_chat_history');
    assert.deepEqual(result.metadata, { runId: 'history-stop-parent' });
    assert.deepEqual(result.data as AlwaysOnChatHistoryOutput, { sessionId, title: 'Original native history after stop', messageCount: 1,
      conversation: [{ role: 'user', text: 'Original native history after stop', createdAt: '' }] });
    assert.equal(readSettled, true); assert.equal(catalogs, 2); assert.equal(decisions, 2); assert.equal(submits, 1);
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, before);
    t.diagnostic(JSON.stringify({ actualTimer: true, delegatedNativeReader: true, detachedPublicToolCall: true,
      stopCompletedBeforeRead: true, retiredNewReadRefused: true, admittedReadCompletedAfterStop: true,
      reads, catalogs, decisions, submits, closes: closes.length, terminalHistory: terminal.length, originalBytesAndNsMtimePreserved: true, modelCalls: 0 }));
  } finally { turnRelease.resolve(); readRelease.resolve(); if (reading) await reading; await manager.stop(); registry.dispose(); }
});
