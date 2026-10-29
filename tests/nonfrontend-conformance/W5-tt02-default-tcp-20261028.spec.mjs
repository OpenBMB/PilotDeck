import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { once } from 'node:events';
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

test('W5 TT02 formal TCP default session fences native ACK then opens a second turn and restores the original cold receipt', async () => {
  const root = await mkdtemp(join(process.env.TMPDIR, 'w5-tt02-default-'));
  const server = fork('tests/nonfrontend-conformance/fixtures/W5-tt02-default-tcp-server-20261028.mjs', [], {
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'], env: process.env,
  });
  let serverOut = '', serverError = '';
  server.stdout.on('data', bytes => { serverOut += bytes; });
  server.stderr.on('data', bytes => { serverError += bytes; });
  const serverExit = new Promise(resolve => server.once('exit', (code, signal) => resolve({ code, signal })));
  const ack = gate(), appended = gate();
  let handle, storage, running;
  const counts = { model: 0, permission: 0, effect: 0, projectionAppends: 0 };
  try {
    const ready = await Promise.race([once(server, 'message').then(([message]) => message),
      serverExit.then(exit => { throw new Error(`TCP server exited before ready: ${JSON.stringify(exit)} ${serverError}`); })]);
    assert.equal(ready.type, 'ready');
    assert.notEqual(ready.pid, process.pid);
    process.env.PILOTDECK_AGENT_LOOP_TRANSPORT = 'tcp';
    process.env.PILOTDECK_AGENT_LOOP_TCP_HOST = ready.host;
    process.env.PILOTDECK_AGENT_LOOP_TCP_PORT = String(ready.port);
    const sessionId = 'default-session', turnId = 'default-turn';
    const projectStorage = { projectRoot: root, pilotHome: root };
    const registry = new ToolRegistry();
    registry.register({ name: 'tt02_effect', description: 'Controlled TCP effect', kind: 'custom',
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
    const created = createAgentSessionWithStorage({ sessionId, projectStorage, collectFileArtifacts: false,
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
            } else yield { type: 'text_delta', text: `completed ${counts.model}` };
            yield { type: 'message_end', finishReason: counts.model === 1 ? 'tool_call' : 'stop' };
          },
        } },
      },
    });
    ({ handle, storage } = created);
    assert.ok(storage);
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
    const events = [];
    running = (async () => {
      for await (const event of created.session.submit({ type: 'text', text: 'first TCP turn' }, {
        turnId, execution: { runId: 'tcp-run', operationId: 'tcp-operation' },
      })) events.push(event);
    })();
    const observed = running.then(() => ({ error: null }), error => ({ error }));
    const held = await Promise.race([appended.promise, observed.then(result => {
      throw result.error ?? new Error('Turn completed before native projection append');
    })]);
    const rows = (await readFile(storage.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    assert.equal(rows.at(-1).entryId, held.entryId);
    assert.equal(held.sequence, storage.transcript.snapshotState().sequence + 1);
    assert.deepEqual(counts, { model: 1, permission: 1, effect: 1, projectionAppends: 1 });
    assert.equal(events.some(event => event.type === 'tool_results_projected' || event.type === 'turn_completed'), false);
    assert.equal(created.session.snapshot().messages.some(message => message.content.some(block => block.type === 'tool_result')), false);
    ack.release();
    assert.equal((await observed).error, null);
    assert.equal(events.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(events.find(event => event.type === 'turn_completed').result.type, 'success');
    assert.deepEqual(counts, { model: 2, permission: 1, effect: 1, projectionAppends: 1 });
    const second = [];
    for await (const event of created.session.submit({ type: 'text', text: 'second TCP turn' }, {
      turnId: 'second-turn', execution: { runId: 'second-run', operationId: 'second-operation' },
    })) second.push(event);
    assert.equal(second.filter(event => event.type === 'turn_completed').length, 1);
    assert.equal(second.find(event => event.type === 'turn_completed').result.type, 'success');
    assert.deepEqual(counts, { model: 3, permission: 1, effect: 1, projectionAppends: 1 });
    const confirmed = await storage.transcript.queryCommitEntries(held.runtimeCommit.operationId);
    assert.equal(confirmed.length, 1);
    assert.equal(confirmed[0].entryId, held.entryId);
    const finalRows = (await readFile(storage.transcriptPath, 'utf8')).trim().split('\n').map(JSON.parse);
    for (const type of ['tool_result', 'tool_result_message']) assert.equal(finalRows.filter(row => row.type === type).length, 1);
    assert.equal(finalRows.filter(row => row.type === 'turn_result').length, 2);
    await handle.dispose();
    const beforeCold = await readFile(storage.transcriptPath, 'utf8');
    const input = join(root, 'cold-input.json');
    await writeFile(input, JSON.stringify({ storageOptions: { ...projectStorage, sessionId }, turnId, entry: held, parentPid: process.pid }));
    const cold = spawnSync(process.execPath, ['tests/nonfrontend-conformance/fixtures/W5-tt02-default-cold-20261028.mjs', input], {
      env: process.env, encoding: 'utf8', timeout: 15000,
    });
    await writeFile(join(root, 'cold.stdout.log'), cold.stdout ?? '');
    await writeFile(join(root, 'cold.stderr.log'), cold.stderr ?? '');
    assert.equal(cold.status, 0, `${cold.stdout}\n${cold.stderr}`);
    assert.equal(cold.signal, null);
    const recovered = JSON.parse(cold.stdout.trim().split('\n').at(-1));
    assert.notEqual(recovered.pid, process.pid);
    assert.deepEqual([recovered.appends, recovered.saves], [0, 0]);
    assert.deepEqual(recovered.receipt.entries, [{ entryId: held.entryId, sequence: held.sequence, recordKind: held.type }]);
    assert.equal(await readFile(storage.transcriptPath, 'utf8'), beforeCold);
    server.send({ type: 'close' });
    const exit = await serverExit;
    assert.deepEqual(exit, { code: 0, signal: null });
    await writeFile(process.env.W5_TT02_DEFAULT_REPORT, JSON.stringify({ counts, parentPid: process.pid,
      server: { ...ready, ...exit }, cold: recovered, terminalCount: 2,
      heldEntry: { entryId: held.entryId, sequence: held.sequence, operationId: held.runtimeCommit.operationId },
      formalSelection: 'TCP environment selector, separate production server/default factory, projectStorage/native ToolRuntime/TurnRunner persistence',
      limits: 'Two completed turns; no interrupted reconnect, ACK-loss retry, cold resumed turn, crash/fsync or full host graph.' }, null, 2));
  } finally {
    ack.release();
    await running?.catch(() => undefined);
    await handle?.dispose().catch(() => undefined);
    if (server.exitCode === null && server.signalCode === null) {
      if (server.connected) server.send({ type: 'close' });
      else server.kill();
      await serverExit;
    }
    await writeFile(join(root, 'server.stdout.log'), serverOut);
    await writeFile(join(root, 'server.stderr.log'), serverError);
    for (const name of ['PILOTDECK_AGENT_LOOP_TRANSPORT', 'PILOTDECK_AGENT_LOOP_TCP_HOST', 'PILOTDECK_AGENT_LOOP_TCP_PORT']) delete process.env[name];
  }
});
