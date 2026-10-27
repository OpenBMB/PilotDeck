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
async function bounded(promise: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { await Promise.race([promise, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Two native project discoveries did not reach tools')), 5000); })]); }
  finally { clearTimeout(timer); }
}

test('W5 public AO native two-project timers isolate same session run and chat alias through shared actual ToolRuntime', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'native-chat-projects-'));
  const now = new Date('2026-10-25T00:00:00Z'), sessionId = 'same-native-chat', runId = 'same-parent';
  const provider = createNativeAlwaysOnProjectStorageProvider();
  const projects: Array<{ projectKey: string; title: string; text: string; path: string;
    before: { bytes: Buffer; mtime: bigint }; storage: ReturnType<typeof provider.create> }> = [];
  for (const label of ['first', 'second']) {
    const projectKey = join(home, label); await mkdir(projectKey);
    const title = label + ' original title', text = label + ' original native user request';
    const history = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId, now: () => now });
    await history.events.append(sessionId, 'same-original-turn', { type: 'session_metadata', metadata: { title } });
    await history.events.append(sessionId, 'same-original-turn', { type: 'accepted_input', messages: [{ role: 'user', content: [{ type: 'text', text }] }] });
    await history.flush(); await history.dispose();
    projects.push({ projectKey, title, text, path: history.transcriptPath,
      before: { bytes: await readFile(history.transcriptPath), mtime: (await stat(history.transcriptPath, { bigint: true })).mtimeNs },
      storage: provider.create({ pilotHome: home, projectKey }) });
  }
  const diagnostics: PilotConfigDiagnostic[] = [], config = parseAlwaysOnConfig({ trigger: { tickIntervalMinutes: 0.001, dailyBudget: 1, cooldownMinutes: 0 },
    projects: Object.fromEntries(projects.map(project => [project.projectKey, { enabled: true }])) }, diagnostics);
  assert.ok(config); assert.deepEqual(diagnostics, []);
  const manager = createAlwaysOnManager({ config, pilotHome: home, now: () => now, uuid: () => runId,
    alwaysOnStorageProvider: { create(input) { const project = projects.find(value => value.projectKey === input.projectKey); assert.ok(project); return project.storage; } },
    logger: { info() {}, warn() {} } });
  const registry = new ToolRegistry(); for (const tool of manager.getTools()) registry.register(tool);
  let decisions = 0;
  const tools = new ToolRuntime(registry, { async decide() { decisions++; return { type: 'allow', reason: { type: 'runtime', message: 'controlled native project history' } }; } });
  const bothRead = gate(), release = gate(), contexts = new Map<string, PilotDeckToolRuntimeContext>(), closes: string[] = [];
  const outputs = new Map<string, AlwaysOnChatHistoryOutput>(); let submitFailure: unknown;
  manager.bindAgentGateway({ async *submitTurn(input) {
    try {
      const project = projects.find(value => input.sessionKey === 'always-on/discovery:project=' + value.projectKey + ':run=' + runId);
      assert.ok(project); assert.equal(input.runId, runId + '.discovery');
      assert.equal(contexts.has(project.projectKey), false); assert.ok(input.message.includes(project.title)); assert.ok(input.message.includes(project.text));
      const foreign = projects.find(value => value !== project); assert.ok(foreign);
      assert.equal(input.message.includes(foreign.title), false); assert.equal(input.message.includes(foreign.text), false);
      const context: PilotDeckToolRuntimeContext = { sessionId: input.sessionKey, turnId: input.runId, cwd: project.projectKey,
        permissionMode: 'bypassPermissions', now: () => now,
        permissionContext: createDefaultPermissionContext({ cwd: project.projectKey, mode: 'bypassPermissions', bypassAvailable: true }) };
      contexts.set(project.projectKey, context);
      const result = await tools.execute({ id: project.projectKey + '-history', name: 'AlwaysOnReadChatHistory', input: { sessionId: 'chat_1' } }, context);
      assert.equal(result.type, 'success'); if (result.type !== 'success') assert.fail('Expected scoped native history');
      assert.equal(result.toolCallId, project.projectKey + '-history'); assert.equal(result.toolName, 'always_on_read_chat_history');
      assert.deepEqual(result.metadata, { runId });
      const output = result.data as AlwaysOnChatHistoryOutput;
      assert.deepEqual(output, { sessionId, title: project.title, messageCount: 1, conversation: [{ role: 'user', text: project.text, createdAt: '' }] });
      outputs.set(project.projectKey, output); if (outputs.size === 2) bothRead.resolve();
      await release.promise;
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    } catch (error) { submitFailure = error; bothRead.resolve(); throw error; }
  }, async abortTurn() { assert.fail('No abort'); }, async closeSession(input) { closes.push(input.sessionKey); } });
  try {
    await manager.start(); await bounded(bothRead.promise); if (submitFailure) throw submitFailure;
    assert.equal(outputs.size, 2); assert.equal(contexts.size, 2); assert.equal(decisions, 2);
    assert.equal(new Set([...contexts.values()].map(context => context.sessionId)).size, 2);
    for (const project of projects) assert.equal(existsSync(project.storage.paths.discoveryLockFile), true);
    const stopping = manager.stop(); assert.equal(manager.stop(), stopping); release.resolve(); await stopping;
    assert.equal(closes.length, 2); assert.equal(new Set(closes).size, 2);
    for (const project of projects) {
      const context = contexts.get(project.projectKey); assert.ok(context);
      assert.equal(manager.getSessionOverrides().get(context.sessionId), undefined); assert.equal(existsSync(project.storage.paths.discoveryLockFile), false);
      const state = await project.storage.stateStore.read(now); assert.equal(state.lastRunId, runId); assert.equal(state.lastFireOutcome, 'no_plan'); assert.equal(state.todayRunCount, 1);
      const runs = (await readFile(project.storage.paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
      assert.equal(runs.length, 1); assert.equal(runs[0].runId, runId); assert.equal(runs[0].outcome, 'no_plan');
      assert.deepEqual({ bytes: await readFile(project.path), mtime: (await stat(project.path, { bigint: true })).mtimeNs }, project.before);
    }
    t.diagnostic(JSON.stringify({ actualTimers: 2, defaultNativeReaders: true, sameSessionId: true, sameParentRunId: true, sameAlias: 'chat_1',
      scopedNativeResults: outputs.size, distinctDiscoverySessions: contexts.size, decisions, closes: closes.length,
      nativeHistoryPerProject: 1, originalBytesAndNsMtimePreserved: true, modelCalls: 0 }));
  } finally { release.resolve(); await manager.stop(); registry.dispose(); }
});
