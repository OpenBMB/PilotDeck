import assert from 'node:assert/strict';
import { appendFile, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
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
async function bounded(promise: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Original native discovery did not submit')), 5000); })]); }
  finally { clearTimeout(timer); }
}

test('W5 public AO native history ToolRuntime refuses post-discovery damaged log and explicit same-context repair recovers', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-history-refusal-')), projectKey = join(home, 'project');
  await mkdir(projectKey); const now = new Date('2026-10-25T00:00:00Z'), sessionId = 'original-history-refusal-chat';
  const text = 'Original discovered native request', title = 'Original discovered title';
  const history = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId, now: () => now });
  await history.events.append(sessionId, 'original-turn', { type: 'session_metadata', metadata: { title } });
  await history.events.append(sessionId, 'original-turn', { type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text }] }] });
  await history.flush(); await history.dispose();
  const valid = await readFile(history.transcriptPath), storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const diagnostics: PilotConfigDiagnostic[] = [], config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: { [projectKey]: { enabled: true } } }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => 'history-refusal-parent',
    alwaysOnStorageProvider: { create: () => storage }, logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  let decisions = 0, submits = 0;
  const tools = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled native reader' } }; } });
  const entered = gate(), release = gate(), closes: string[] = []; let context: PilotDeckToolRuntimeContext | undefined, prompt = '';
  manager.bindAgentGateway({ async *submitTurn(input) {
    submits++; prompt = input.message;
    context = { sessionId: input.sessionKey, turnId: input.runId, cwd: projectKey, permissionMode: 'bypassPermissions', now: () => now,
      permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
    entered.resolve(); await release.promise;
    yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await manager.start(); await bounded(entered.promise); assert.ok(context); assert.ok(prompt.includes(title)); assert.ok(prompt.includes(text));
    await appendFile(history.transcriptPath, '{post-discovery-malformed-json\n');
    const damaged = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
    const refused = await tools.execute({ id: 'native-refusal', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    assert.equal(refused.type, 'error'); assert.equal(refused.toolCallId, 'native-refusal'); assert.equal(refused.toolName, 'always_on_read_chat_history');
    if (refused.type === 'error') { assert.equal(refused.error.code, 'tool_execution_failed'); assert.equal(refused.error.message, 'Session transcript has error diagnostics; recovery refused'); }
    assert.equal(decisions, 1); assert.equal(submits, 1); assert.equal(closes.length, 0);
    assert.ok(manager.getSessionOverrides().get(context.sessionId));
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, damaged);
    await writeFile(history.transcriptPath, valid);
    const restored = { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs };
    const recovered = await tools.execute({ id: 'native-recovered', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
    assert.equal(recovered.type, 'success'); if (recovered.type !== 'success') assert.fail('Expected explicit repair recovery');
    assert.equal(recovered.toolCallId, 'native-recovered'); assert.deepEqual(recovered.metadata, { runId: 'history-refusal-parent' });
    assert.deepEqual(recovered.data as AlwaysOnChatHistoryOutput, { sessionId, title, messageCount: 1,
      conversation: [{ role: 'user', text, createdAt: '' }] });
    const stopping = manager.stop(); release.resolve(); await stopping;
    assert.equal(decisions, 2); assert.equal(submits, 1); assert.equal(closes.length, 1);
    assert.deepEqual({ bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs }, restored);
    const runs = (await readFile(storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.equal(runs.length, 1); assert.equal(runs[0].outcome, 'no_plan');
    t.diagnostic(JSON.stringify({ actualTimer: true, defaultNativeReader: true, actualToolRuntime: true, postDiscoveryCorruptionRefused: true,
      explicitFixtureRepair: true, sameDiscoveryAliasRecovered: true, damagedAndRestoredBytesAndNsMtimePreserved: true,
      decisions, submits, closes: closes.length, nativeTerminalHistory: runs.length, modelCalls: 0 }));
  } finally { release.resolve(); await manager.stop(); registry.dispose(); }
});
