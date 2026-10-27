import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { createProjectSessionDataPlane } from '../../src/session/storage/ProjectSessionDataPlane.ts';
import { nodeProjectSessionStorageProvider } from '../../src/session/storage/ProjectSessionStorageProvider.ts';
import { ChainModel, createChainFixture, gate, textResponse, toolResponse } from '../sdk/E-phase2-chain-fixture.ts';

for (const outcome of ['confirmed', 'refused']) test(`W6 SDK native final ${outcome} confirmation blocks completion without replay`, { timeout: 30000 }, async () => {
  const entered = gate(), release = gate();
  const refusal = new Error('W6 original native final confirmation refused after append');
  let path, finalEntry, finalAppends = 0, settled = false;
  const native = createProjectSessionDataPlane();
  const sessionDataPlane = { ...native, persistence: {
    create(input) {
      const backend = nodeProjectSessionStorageProvider.create(input);
      const append = backend.persistence.append.bind(backend.persistence);
      backend.persistence.append = async entry => {
        await append(entry);
        if (entry.type === 'turn_result') {
          finalAppends++; path = input.transcriptPath; finalEntry = entry;
          entered.resolve(); await release.promise;
          if (outcome === 'refused') throw refusal;
        }
      };
      return backend;
    },
  } };
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse('write_file', { file_path: 'barrier.txt', content: 'W6 SDK final barrier\n' });
    else yield* textResponse('W6 SDK final complete');
  });
  const f = await createChainFixture('native-final-' + outcome, model, true, { sessionDataPlane });
  let consuming;
  try {
    const client = f.client(), session = await client.sessions.create();
    const query = client.query('Write barrier.txt exactly once.', { sessionId: session.id,
      tools: ['write_file'], maxTurns: 3, permissionMode: 'default', canUseTool: () => ({ behavior: 'allow' }) });
    const events = [];
    consuming = (async () => {
      try { for await (const event of query) events.push(event); return { status: 'fulfilled' }; }
      catch (error) { return { status: 'rejected', name: error.name, code: error.code, message: error.message }; }
      finally { settled = true; }
    })();
    await Promise.race([entered.promise, consuming.then(result => { throw new Error('SDK settled before final barrier:' + JSON.stringify(result)); })]);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    assert.equal(events.some(event => event.type === 'result'), false);
    assert.equal(f.effects.writes, 1); assert.equal(model.requests.length, 2); assert.equal(finalAppends, 1);
    const saved = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
    const tool = saved.find(entry => entry.type === 'tool_result');
    const terminal = saved.find(entry => entry.type === 'turn_result');
    assert.ok(tool.runtimeCommit?.receiptId); assert.equal(terminal.runtimeCommit.receiptId, finalEntry.runtimeCommit.receiptId);
    assert.equal(terminal.result.type, 'success');
    const before = { settled, results: events.filter(event => event.type === 'result').length,
      writes: f.effects.writes, requests: model.requests.length, finalAppends,
      toolReceipt: tool.runtimeCommit.receiptId, finalReceipt: terminal.runtimeCommit.receiptId };
    release.resolve();
    const consumed = await consuming, result = await query.result();
    const evidence = { outcome, before, consumed, result, events, finalEntry, effects: { ...f.effects }, requests: model.requests.length };
    mkdirSync(process.env.W6_ARTIFACT_ROOT, { recursive: true });
    writeFileSync(join(process.env.W6_ARTIFACT_ROOT, outcome + '.json'), JSON.stringify(evidence, null, 2) + '\n');
    if (outcome === 'confirmed') {
      assert.equal(result.status, 'completed'); assert.equal(events.filter(event => event.type === 'result').length, 1);
    } else {
      assert.equal(result.status, 'result_unknown');
      assert.equal(events.filter(event => event.type === 'result' && event.result?.status === 'completed').length, 0);
    }
    assert.equal(f.effects.writes, 1); assert.equal(model.requests.length, 2); assert.equal(finalAppends, 1);
    await query.close();
  } finally { release.resolve(); await consuming; await f.dispose(); }
});
