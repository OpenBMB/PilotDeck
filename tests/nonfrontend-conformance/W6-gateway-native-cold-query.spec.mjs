import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { experimentalEntities, GatewayTransport } from '../../packages/sdk/src/index.ts';

test('W6 independent Gateway restart SDK query preserves native source identity without replay or writes', { timeout: 35000 }, async () => {
  const input = JSON.parse(readFileSync(process.env.W6_COLD_QUERY_INPUT, 'utf8'));
  const original = readFileSync(input.historyPath);
  const entries = original.toString('utf8').trim().split('\n').map(JSON.parse);
  assert.equal(entries.filter(row => row.type === 'tool_result').length, 1);
  assert.equal(entries.filter(row => row.type === 'turn_result').length, 1);
  assert.equal(existsSync(input.historyPath + '.writer.lock'), false);
  const query = { projectId: input.root, sessionId: 'saved', sourceId: 'session.entry+session.turn', limit: 1 };
  const processes = [], histories = [];
  let previousCursor;
  for (let generation = 0; generation < 2; generation++) {
    const child = fork('tests/nonfrontend-conformance/W6-gateway-native-cold-query-worker.mjs', [JSON.stringify(input)], {
      execArgv: ['--import', 'tsx'], env: { ...process.env, NODE_OPTIONS: '' }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    let output = '', closed;
    child.stdout.on('data', data => { output += data; });
    child.stderr.on('data', data => { output += data; });
    const exit = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
    const ready = new Promise((resolve, reject) => {
      child.on('message', message => { if (message.type === 'ready') resolve(message); if (message.type === 'closed') closed = message; });
      child.once('error', reject);
      child.once('exit', code => reject(new Error('Gateway exited before ready: ' + code + '\n' + output)));
    });
    let transport;
    try {
      const address = await ready;
      assert.notEqual(address.pid, process.pid);
      transport = new GatewayTransport({ url: address.wsUrl, token: address.token });
      const entities = experimentalEntities(transport);
      const info = await transport.connect();
      assert.ok(info.capabilities.includes('entities_query_v2'));
      if (previousCursor) await assert.rejects(entities.query({ ...query, cursor: previousCursor }), { code: 'entity_cursor_unavailable' });
      const first = await entities.query(query);
      assert.ok(first.nextCursor);
      await assert.rejects(entities.query({ ...query, cursor: first.nextCursor, limit: 2 }), { code: 'entity_cursor_unavailable' });
      await assert.rejects(entities.query({ ...query, cursor: first.nextCursor, sessionId: 'foreign' }), { code: 'entity_cursor_unavailable' });
      await assert.rejects(entities.query({ ...query, projectId: join(input.root, 'foreign') }), { code: 'entity_scope_denied' });
      const pages = [first];
      while (pages.at(-1).nextCursor) {
        assert.ok(pages.length <= entries.length);
        const selection = { ...query, cursor: pages.at(-1).nextCursor };
        const page = await entities.query(selection);
        const repeated = await entities.query(selection);
        assert.deepEqual(repeated.records, page.records);
        assert.deepEqual(repeated.reasons, page.reasons);
        assert.equal(repeated.completeness, page.completeness);
        pages.push(page);
      }
      const records = pages.flatMap(page => page.records);
      const producerId = 'session-transcript:' + JSON.stringify(['[project]', 'saved']);
      assert.equal(records.length, entries.length);
      for (const [index, record] of records.entries()) {
        const entry = entries[index];
        assert.equal(record.eventId, producerId + ':entry:' + entry.entryId);
        assert.equal(record.producerId, producerId);
        assert.equal(record.producerSequence, entry.sequence);
        assert.equal(record.timestamp, entry.createdAt);
        assert.equal(record.correlation.spanId, entry.entryId);
        assert.equal(record.data.entityChange.action, entry.type);
        assert.equal(record.data.entityChange.receiptId, entry.runtimeCommit?.receiptId);
        assert.equal(record.correlation.operationId, entry.operationId ?? entry.runtimeCommit?.operationId);
      }
      for (const page of pages) {
        assert.equal(page.records.length, 1);
        assert.equal(page.durability, 'durable');
        assert.equal(page.completeness, 'complete');
        assert.deepEqual(page.reasons, []);
      }
      assert.equal(new Set(records.map(record => record.eventId)).size, records.length);
      histories.push(records);
      previousCursor = first.nextCursor;
    } finally {
      transport?.close();
      if (child.connected) child.send({ type: 'stop' });
      const outcome = await exit;
      writeFileSync(join(process.env.W6_ARTIFACT_ROOT, 'gateway-' + generation + '.log'), output);
      assert.deepEqual(outcome, { code: 0, signal: null }, output);
      assert.ok(closed);
      assert.deepEqual({ ...closed.calls, loads: 0 }, { model: 0, title: 0, restore: 0, append: 0, loads: 0, writerLocksSeen: 0 });
      assert.ok(closed.calls.loads > 0);
      assert.ok(closed.bytesUnchanged && closed.writerLockAbsent);
      processes.push(closed);
    }
    assert.deepEqual(readFileSync(input.historyPath), original);
    assert.equal(existsSync(input.historyPath + '.writer.lock'), false);
  }
  assert.notEqual(processes[0].pid, processes[1].pid);
  assert.deepEqual(histories[0], histories[1]);
  writeFileSync(join(process.env.W6_ARTIFACT_ROOT, 'evidence.json'), JSON.stringify({ input, processes,
    sourceEntries: entries.length, records: histories[0], oldCursorRefused: true, repeatedPagesEqual: true,
    freshHistoryEqualAcrossProcesses: true, sourceBytesUnchanged: true, sourceWriterLockAbsent: true,
    boundary: 'Existing original native question/tool/turn history;two sequential independent Gateway services,public source SDK over WebSocket. No package rebuild,turn submission,model/tool replay,writer restore or append. Cursor restart refusal,not durable cursor recovery;no crash/fsync/remote effect/full parent acceptance.' }, null, 2) + '\n');
});
