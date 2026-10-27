import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import type { AlwaysOnChatHistoryOutput } from '../../src/always-on/tool/AlwaysOnChatHistoryTool.js';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const gate = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 public AO timer native chat digest alias expands through actual ToolRuntime without rewriting original history', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-chat-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const now = new Date('2026-10-25T00:00:00Z'), sessionId = 'native-user-chat';
  const userText = 'Original user request ' + 'u'.repeat(600), assistantText = 'a'.repeat(301);
  const history = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId, now: () => now });
  await history.events.append(sessionId, 'original-turn', { type: 'session_metadata', metadata: { title: 'Original native chat title' } });
  await history.events.append(sessionId, 'original-turn', { type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }] });
  await history.events.append(sessionId, 'original-turn', { type: 'assistant_message', message: { role: 'assistant', content: [{ type: 'text', text: assistantText }] } });
  await history.events.append(sessionId, 'original-turn', { type: 'turn_result', result: {
    type: 'success', sessionId, turnId: 'original-turn', stopReason: 'completed', usage: { inputTokens: 0, outputTokens: 0 },
    permissionDenials: [], turns: 1, startedAt: now.toISOString(), completedAt: now.toISOString(),
  } });
  await history.flush(); await history.dispose();
  const before = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [];
  const config = parseAlwaysOnConfig({ language: 'en', trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'native-chat-parent',
    alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  let decisions = 0, calls = 0, context: PilotDeckToolRuntimeContext | undefined, output: AlwaysOnChatHistoryOutput | undefined;
  const toolRuntime = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled history read' } }; } });
  const entered = gate(), release = gate(), closes: string[] = [];
  let submitFailure: unknown;
  manager.bindAgentGateway({ async *submitTurn(input) {
    try {
    calls++; assert.equal(input.runId, 'native-chat-parent.discovery');
    assert.ok(input.message.includes('Original native chat title')); assert.ok(input.message.includes('chat_1'));
    assert.ok(input.message.includes(userText.slice(0, 500) + '...')); assert.equal(input.message.includes(userText), false);
    assert.ok(manager.getSessionOverrides().get(input.sessionKey)); assert.equal(existsSync(storage.paths.discoveryLockFile), true);
    context = { sessionId: input.sessionKey, turnId: input.runId, cwd: projectKey, permissionMode: 'bypassPermissions', now: () => now,
      permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
    const result = await toolRuntime.execute({ id: 'native-history-call', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    assert.equal(result.type, 'success'); if (result.type !== 'success') assert.fail('Expected original native chat');
    assert.equal(result.toolCallId, 'native-history-call'); assert.equal(result.toolName, 'always_on_read_chat_history');
    assert.deepEqual(result.metadata, { runId: 'native-chat-parent' }); output = result.data as AlwaysOnChatHistoryOutput;
    assert.deepEqual(output, { sessionId, title: 'Original native chat title', messageCount: 2,
      conversation: [{ role: 'user', text: userText, createdAt: '' }, { role: 'assistant', text: 'a'.repeat(300) + '...', createdAt: '' }] });
    entered.resolve(); await release.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    } catch (error) { submitFailure = error; entered.resolve(); throw error; }
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await manager.start();
    await Promise.race([entered.promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Native chat discovery did not reach tool')), 5000); })]);
    clearTimeout(timer); if (submitFailure) throw submitFailure; assert.equal(decisions, 1); assert.equal(calls, 1);
    const stopping = manager.stop(); release.resolve(); await stopping; assert.ok(context);
    const retired = await toolRuntime.execute({ id: 'retired-history', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    assert.equal(retired.type, 'error'); if (retired.type === 'error') { assert.equal(retired.error.code, 'tool_execution_failed'); assert.match(retired.error.message, /only available during Always-On discovery/); }
    assert.equal(decisions, 2); assert.equal(calls, 1); assert.equal(closes.length, 1);
    assert.equal(manager.getSessionOverrides().get(context.sessionId), undefined); assert.equal(existsSync(storage.paths.discoveryLockFile), false);
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, before);
    const state = await storage.stateStore.read(now); assert.equal(state.lastRunId, 'native-chat-parent'); assert.equal(state.lastFireOutcome, 'no_plan'); assert.ok(state.dormant?.since);
    const runs = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(runs.length, 1); assert.equal(runs[0].outcome, 'no_plan');
    t.diagnostic(JSON.stringify({ actualTimer: true, defaultNativeCatalogAndReader: true, actualToolRuntimeAlias: true,
      resolvedSession: output?.sessionId, userLength: output?.conversation[0].text.length, assistantLength: output?.conversation[1].text.length,
      originalBytesAndNsMtimePreserved: true, retiredContextRefused: true, calls, decisions, nativeHistory: runs.length, modelCalls: 0 }));
  } finally { clearTimeout(timer); release.resolve(); await manager.stop(); registry.dispose(); }
});
