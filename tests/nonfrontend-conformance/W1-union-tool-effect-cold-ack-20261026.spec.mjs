import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createAgentProjectSessionStorage } from '../../src/session/storage/ProjectSessionStorage.js';
import { AgentSessionEventRecorder } from '../../src/agent/session/AgentSessionEventRecorder.js';
import { createDurableToolPort } from '../../src/agent/modules/capability/durableToolPort.js';
import { ToolRegistry, ToolRuntime, SequentialToolScheduler } from '../../src/tool/index.js';
import { validateAgentProjectSessionRecovery } from '../../src/session/storage/ProjectSessionStorage.js';

const base = process.env.W1_ARTIFACT_ROOT;
assert.ok(base);

test('W1 physical tool effect survives lost result ACK and cold recovery without replay', async () => {
  const home = await mkdtemp(join(base, 'tool-effect-'));
  const options = { projectRoot: home, pilotHome: home, sessionId: 's' };
  const identity = { sessionId: 's', turnId: 't', runId: 'r', operationId: 'o', idempotencyKey: 'k' };
  const effectPath = join(home, 'effect.txt');
  const original = Object.assign(new Error('original tool-result append ACK lost'), { code: 'RESULT_UNKNOWN' });
  let effects = 0;
  let appendAttempts = 0;
  const storage = createAgentProjectSessionStorage(options);
  const transcriptPath = storage.transcriptPath;
  try {
    await storage.restore();
    const append = storage.persistence.append.bind(storage.persistence);
    storage.persistence.append = async entry => {
      await append(entry);
      if (entry.type === 'tool_result') {
        appendAttempts++;
        throw original;
      }
    };
    const recorder = new AgentSessionEventRecorder(storage.transcript);
    await recorder.startTurn('s', 't');
    await recorder.recordModelRequest('s', 't', { request: { provider: 'fixture', model: 'none', messages: [] } });
    const registry = new ToolRegistry();
    registry.register({
      name: 'effect_once', description: 'controlled physical effect', kind: 'custom',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      isReadOnly: () => false, isConcurrencySafe: () => false,
      async execute() {
        effects++;
        await writeFile(effectPath, 'one effect\n', { flag: 'wx' });
        return { content: [{ type: 'text', text: 'effect committed' }] };
      },
    });
    const runtime = new ToolRuntime(registry, { async decide() {
      return { type: 'allow', reason: { type: 'runtime', message: 'controlled fixture' } };
    } });
    const port = createDurableToolPort(
      { list: () => registry.list(), executeAll: (calls, context) => new SequentialToolScheduler(runtime).executeAll(calls, context) },
      recorder,
    );
    const call = { id: 'call-1', name: 'effect_once', input: {} };
    const context = {
      sessionId: 's', turnId: 't', cwd: home, permissionMode: 'bypassPermissions',
      permissionContext: { mode: 'bypassPermissions', rules: { allow: [], deny: [], ask: [] }, cwd: home,
        additionalWorkingDirectories: [], canPrompt: false, bypassAvailable: true },
    };
    await assert.rejects(port.executeAll([call], context, identity), error =>
      error?.code === 'AGENT_LOOP_RESULT_UNKNOWN' && error?.cause === original);
    assert.deepEqual({ effects, appendAttempts }, { effects: 1, appendAttempts: 1 });
    registry.dispose();
  } finally {
    await storage.dispose().catch(() => {});
  }

  const rows = (await readFile(transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
  assert.equal(rows.filter(row => row.type === 'tool_result').length, 1);
  assert.equal(rows.filter(row => row.type === 'step_completed').length, 0);
  assert.equal(await readFile(effectPath, 'utf8'), 'one effect\n');

  const cold = createAgentProjectSessionStorage(options);
  try {
    const restored = await cold.restore();
    const coldRecorder = new AgentSessionEventRecorder(cold.transcript, { restoredEntries: restored.entries });
    const result = rows.find(row => row.type === 'tool_result').result;
    await coldRecorder.recordToolResults('s', 't', [result]);
    const after = (await readFile(transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(after.filter(row => row.type === 'tool_result').length, 1);
    assert.equal(after.filter(row => row.type === 'step_completed').length, 1);
    assert.equal(await readFile(effectPath, 'utf8'), 'one effect\n');
    console.log(JSON.stringify({ effects: 1, appendAttempts: 1, toolResultRows: 1,
      stepCompletedRows: 1, recovery: 'confirmed_saved_commit', originalCode: original.code }));
  } finally {
    await cold.dispose();
  }
});

test('W1 queued cold recovery requires exact owner authorization and one FIFO admission', async () => {
  const home = await mkdtemp(join(base, 'queued-recovery-'));
  const storage = createAgentProjectSessionStorage({ projectRoot: home, pilotHome: home, sessionId: 's' });
  const recorder = new AgentSessionEventRecorder(storage.transcript);
  await recorder.recordTurnEnqueued('s', 't', { itemId: 'item', input: { type: 'text', text: 'resume' }, submitOptions: { metadata: { subagentResultReference: { childSessionId: 'child', turnId: 'ct', entryId: 'e', sequence: 1 } } } });
  const loaded = await storage.restore();
  const recovery = validateAgentProjectSessionRecovery(loaded, storage.transcript, 's');
  assert.equal(recovery.canContinue, false);
  assert.deepEqual(recovery.unresolved, [{ kind: 'queued_input', id: 'item', state: 'incomplete' }]);
  await storage.dispose();
});
