import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { createAgentSessionWithStorage } from '../../src/agent/session/createAgentSession.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

test('W5 TT02 default stdio session holds native tool projection ACK before the next model and cold receipt recovery', async () => {
  for (const name of ['PILOTDECK_AGENT_LOOP_FACTORY', 'PILOTDECK_AGENT_LOOP_SIDECAR_PATH',
    'PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND', 'PILOTDECK_AGENT_LOOP_TRANSPORT']) {
    assert.equal(process.env[name], undefined);
  }
  const root = await mkdtemp(join(process.env.TMPDIR, 'w5-tt02-default-'));
  const sessionId = 'default-session', turnId = 'default-turn';
  const projectStorage = { projectRoot: root, pilotHome: root };
  const appended = gate(), ack = gate();
  const counts = { model: 0, permission: 0, effect: 0, projectionAppends: 0 };
  const registry = new ToolRegistry();
  registry.register({ name: 'tt02_effect', description: 'Controlled TT02 effect', kind: 'custom',
    inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] },
    isReadOnly: () => false, isConcurrencySafe: () => false,
    async execute(input, context) {
      counts.effect++;
      assert.deepEqual(input, { value: 'original' });
      assert.equal(context.sessionId, sessionId);
      assert.equal(context.turnId, turnId);
      return { content: [{ type: 'text', text: 'effect once' }] };
    },
  });
  const created = createAgentSessionWithStorage({ sessionId, projectStorage,
    collectFileArtifacts: false,
    config: { provider: 'fixture', model: 'fixture', cwd: root, agentLoop: { preset: 'minimal' },
      permissionMode: 'default', permissionContext: createDefaultPermissionContext({ cwd: root, canPrompt: false }) },
    dependencies: { router: {}, tools: { registry },
      permission: { async decide() {
        counts.permission++;
        return { type: 'allow', reason: { type: 'runtime', message: 'controlled permission' } };
      } },
      ports: { model: {
        async prepare({ request }) { return { request, provider: 'fixture', model: 'fixture' }; },
        async *stream() {
          counts.model++;
          if (counts.model === 1) {
            yield { type: 'tool_call_end', toolCall: { id: 'original-call', name: 'tt02_effect', input: { value: 'original' } } };
          } else {
            assert.equal(counts.model, 2);
            yield { type: 'text_delta', text: 'completed once' };
          }
          yield { type: 'message_end', finishReason: counts.model === 1 ? 'tool_call' : 'stop' };
        },
      } },
    },
  });
  const { storage, session, handle } = created;
  const events = [];
  let running;
  try {
    assert.ok(storage, 'projectStorage selects the native storage without an injected storage or transcript');
    await storage.restore();
    const append = storage.persistence.append.bind(storage.persistence);
    storage.persistence.append = async entry => {
      await append(entry);
      if (entry.type === 'tool_result_message') {
        counts.projectionAppends++;
        appended.release(entry);
        await ack.promise;
      }
    };
    running = (async () => {
      for await (const event of session.submit({ type: 'text', text: 'run controlled tool' }, {
        turnId, execution: { runId: 'default-run', operationId: 'default-operation' },
      })) events.push(event);
    })();
    const observed = running.then(() => ({ error: null }), error => ({ error }));
    const held = await Promise.race([appended.promise, observed.then(result => {
      throw result.error ?? new Error('Session completed before native tool projection append');
    })]);
    const rows = (await readFile(storage.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows.at(-1).entryId, held.entryId);
    assert.equal(held.sequence, storage.transcript.snapshotState().sequence + 1);
    assert.ok(held.runtimeCommit.operationId);
    assert.equal(rows.filter(row => row.type === 'tool_result').length, 1);
    assert.deepEqual(counts, { model: 1, permission: 1, effect: 1, projectionAppends: 1 });
    assert.equal(events.some(event => event.type === 'tool_results_projected'), false);
    assert.equal(events.some(event => event.type === 'turn_completed'), false);
    assert.equal(session.snapshot().messages.some(message => message.content.some(block => block.type === 'tool_result')), false);
    ack.release();
    assert.equal((await observed).error, null);
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(events.find(event => event.type === 'turn_completed').result.type, 'success');
    assert.deepEqual(counts, { model: 2, permission: 1, effect: 1, projectionAppends: 1 });
    const confirmed = await storage.transcript.queryCommitEntries(held.runtimeCommit.operationId);
    assert.equal(confirmed.length, 1);
    assert.equal(confirmed[0].entryId, held.entryId);
    const finalRows = (await readFile(storage.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(finalRows.filter(row => row.type === 'tool_result_message').length, 1);
    assert.equal(finalRows.filter(row => row.type === 'tool_result').length, 1);
    assert.equal(finalRows.filter(row => row.type === 'turn_result').length, 1);
    await handle.dispose();
    const beforeCold = await readFile(storage.transcriptPath, 'utf8');
    const evidenceFile = join(root, 'cold-input.json');
    await writeFile(evidenceFile, JSON.stringify({ storageOptions: { ...projectStorage, sessionId },
      turnId, entry: held, parentPid: process.pid }));
    const cold = spawnSync(process.execPath, ['tests/nonfrontend-conformance/fixtures/W5-tt02-default-cold-20261028.mjs', evidenceFile], {
      env: process.env, encoding: 'utf8', timeout: 15000, maxBuffer: 2 * 1024 ** 2,
    });
    await writeFile(join(root, 'cold.stdout.log'), cold.stdout ?? '');
    await writeFile(join(root, 'cold.stderr.log'), cold.stderr ?? '');
    assert.equal(cold.status, 0, `${cold.stdout}\n${cold.stderr}`);
    assert.equal(cold.signal, null);
    const recovered = JSON.parse(cold.stdout.trim().split('\n').at(-1));
    assert.notEqual(recovered.pid, process.pid);
    assert.deepEqual([recovered.appends, recovered.saves, recovered.receipt.confirmation], [0, 0, 'entries']);
    assert.deepEqual(recovered.receipt.entries, [{ entryId: held.entryId, sequence: held.sequence, recordKind: held.type }]);
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), beforeCold);
    await writeFile(process.env.W5_TT02_DEFAULT_REPORT, JSON.stringify({ counts, parentPid: process.pid,
      heldEntry: { entryId: held.entryId, sequence: held.sequence, operationId: held.runtimeCommit.operationId },
      cold: recovered, terminalCount: 1, defaultSelection: 'createAgentSession projectStorage + default stdio sidecar + native ToolRuntime/scheduler + TurnRunner persistence',
      limits: 'Controlled model/permission/tool; graceful disposal then distinct-process read-only receipt recovery, no cold turn execution, ACK-loss replay, crash/fsync or full host graph claim.' }, null, 2));
  } finally {
    ack.release();
    await running?.catch(() => undefined);
    await handle.dispose().catch(() => undefined);
  }
});
