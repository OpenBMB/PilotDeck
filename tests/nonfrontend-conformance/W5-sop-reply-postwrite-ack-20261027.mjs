import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import test from 'node:test';

const candidate = process.env.W6_CANDIDATE_ROOT;
const artifacts = process.env.W6_ARTIFACT_ROOT;
assert.ok(candidate); assert.ok(artifacts);
const load = p => import(pathToFileURL(path.join(candidate, 'dist/src', p)));
const { SopStateStore } = await load('sop/staffdeck/SopStateStore.js');
const { PortableSopRuntimeClient, PortableSopHostClient } = await load('sop/staffdeck/PortableSopRuntimeClient.js');

if (process.argv[2] === 'cold') {
  const [root, sessionId, endpoint, output] = process.argv.slice(3);
  const file = path.join(root, Buffer.from(sessionId).toString('base64url') + '.json');
  const bytes = fs.readFileSync(file), before = fs.statSync(file, { bigint: true });
  const writes = [];
  const nativeRename = fs.promises.rename;
  fs.promises.rename = async (...args) => { writes.push(args.map(String)); return nativeRename(...args); };
  syncBuiltinESMExports();
  try {
    // Read the host journal directly. Remote-backed store reads refresh its projection and change updatedAt.
    const cold = new SopStateStore(root);
    const delivery = await cold.replyDelivery(sessionId), status = await cold.status(sessionId);
    const remote = await new PortableSopRuntimeClient(endpoint, { timeoutMs: 5000 }).session(sessionId);
    assert.ok(fs.readFileSync(file).equals(bytes));
    assert.equal(fs.statSync(file, { bigint: true }).mtimeNs, before.mtimeNs);
    assert.deepEqual(writes, []);
    fs.writeFileSync(output, JSON.stringify({ pid: process.pid, delivery, status, remote,
      bytesUnchanged: true, mtimeNsUnchanged: true, hostRenames: writes, remoteMutations: 0 }, null, 2));
  } finally { fs.promises.rename = nativeRename; syncBuiltinESMExports(); }
} else {
  test('SOP host reply journal physical commit then ACK refusal cold reads original delivery without second submit or business transition', async () => {
    const sessionId = 'session/original-reply', turnId = 'original-reply-turn';
    const home = path.join(artifacts, 'host-journal'); fs.mkdirSync(home);
    const file = path.join(home, Buffer.from(sessionId).toString('base64url') + '.json');
    const definition = { sop_id: 'original-sop', version: 'pinned-1', content: { nodes: [{ node_id: 'finish' }] } };
    let state = { session_id: sessionId, sop_id: 'original-sop', sop_version: 'pinned-1',
      active_node_id: 'finish', slots: { original: true }, pending_wait: null,
      status: 'active', revision: 7, metadata: { original: 'remote-owner' } };
    const initialRemote = structuredClone(state), requests = [], serverErrors = [];
    const server = createServer(async (req, res) => {
      try {
        const chunks = []; for await (const chunk of req) chunks.push(chunk);
        const body = chunks.length ? JSON.parse(Buffer.concat(chunks)) : undefined;
        requests.push({ method: req.method, url: req.url, body });
        res.setHeader('content-type', 'application/json');
        if (req.method === 'GET' && req.url === '/v1/sessions/' + encodeURIComponent(sessionId)) {
          res.end(JSON.stringify({ ok: true, state, definition })); return;
        }
        assert.equal(req.method, 'POST');
        assert.equal(req.url, '/v1/sessions/' + encodeURIComponent(sessionId) + '/submit');
        assert.equal(requests.filter(x => x.method === 'POST').length, 1);
        assert.equal(body.expectedRevision, 7); assert.equal(body.requestId, 'original-submit');
        state = { ...state, status: 'completed', active_node_id: null, revision: 8 };
        res.end(JSON.stringify({ protocolVersion: '3.0', requestId: body.requestId, ok: true,
          payload: { state, result: { reply: 'Original committed reply', structuredResult: { original: true } } } }));
      } catch (error) { serverErrors.push(error.stack); res.statusCode = 500; res.end(JSON.stringify({ error: error.message })); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const endpoint = `http://127.0.0.1:${server.address().port}`;
    const nativeRename = fs.promises.rename;
    try {
      const runtime = new PortableSopRuntimeClient(endpoint, { timeoutMs: 5000 });
      const client = new PortableSopHostClient(runtime), store = new SopStateStore(home, runtime);
      const initial = await store.status(sessionId);
      assert.equal(initial.revision, 7);
      fs.copyFileSync(file, path.join(artifacts, 'before-submit-original.json'));
      const bundle = { sops: [{ id: state.sop_id, version: state.sop_version, content: definition.content }] };
      const submitted = await client.submit({ bundle, state: initial.state, proposal: {
        status: 'completed', replyFragment: 'Original committed reply', slotUpdates: {} }, successfulToolNames: [],
        context: { runId: 'original-run', operationId: 'original-operation', requestId: 'original-submit',
          sessionId, turnId, expectedRevision: 7, idempotencyKey: 'original-submit' } });
      const committedRemote = structuredClone(state), sentinel = new Error('ORIGINAL_REPLY_JOURNAL_ACK_LOST_AFTER_NATIVE_RENAME');
      let renames = 0, nativePhysicalCommit = false, physicalBytes;
      fs.promises.rename = async (from, to) => {
        await nativeRename(from, to);
        if (String(to) === file) {
          renames++; nativePhysicalCommit = true; physicalBytes = fs.readFileSync(file);
          assert.equal(JSON.parse(physicalBytes).replyDelivery.turnId, turnId);
          throw sentinel;
        }
      };
      syncBuiltinESMExports();
      let rejected;
      try { await store.commitSubmission(sessionId, bundle, submitted.state, 7, turnId, submitted.result); }
      catch (error) { rejected = error; }
      finally { fs.promises.rename = nativeRename; syncBuiltinESMExports(); }
      assert.ok(rejected); assert.match(rejected.message, /ORIGINAL_REPLY_JOURNAL_ACK_LOST_AFTER_NATIVE_RENAME/);
      assert.equal(nativePhysicalCommit, true); assert.equal(renames, 1);
      assert.ok(fs.readFileSync(file).equals(physicalBytes));
      const saved = JSON.parse(physicalBytes), delivery = saved.replyDelivery;
      assert.equal(saved.sessionId, sessionId); assert.equal(saved.revision, 8);
      assert.equal(saved.state.status, 'completed'); assert.equal(saved.state.active_step_id, undefined);
      assert.deepEqual(saved.state.slots_json, initialRemote.slots);
      assert.deepEqual(saved.state.metadata, initialRemote.metadata);
      assert.equal(delivery.phase, 'pending'); assert.equal(delivery.turnId, turnId);
      assert.deepEqual(delivery.result, submitted.result); assert.ok(delivery.committedAt);
      const savedStat = fs.statSync(file, { bigint: true });
      fs.writeFileSync(path.join(artifacts, 'postcommit-original.json'), physicalBytes);
      const coldRuns = [];
      for (const index of [1, 2]) {
        const output = path.join(artifacts, `cold-${index}.json`);
        const argv = [new URL(import.meta.url).pathname, 'cold', home, sessionId, endpoint, output];
        const child = spawn(process.execPath, argv, { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '', stderr = '';
        child.stdout.on('data', x => { stdout += x; }); child.stderr.on('data', x => { stderr += x; });
        const exit = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', (code, signal) => resolve({ code, signal })); });
        fs.writeFileSync(path.join(artifacts, `cold-${index}-stdout.log`), stdout);
        fs.writeFileSync(path.join(artifacts, `cold-${index}-stderr.log`), stderr);
        coldRuns.push({ pid: child.pid, argv: [process.execPath, ...argv], ...exit, output });
        assert.deepEqual(exit, { code: 0, signal: null }, stderr);
        const cold = JSON.parse(fs.readFileSync(output));
        assert.deepEqual(cold.delivery, delivery); assert.equal(cold.status.revision, 8);
        assert.equal(cold.status.state.status, 'completed'); assert.deepEqual(cold.remote.state, committedRemote);
        assert.equal(cold.bytesUnchanged, true); assert.equal(cold.mtimeNsUnchanged, true);
      }
      assert.ok(fs.readFileSync(file).equals(physicalBytes));
      assert.equal(fs.statSync(file, { bigint: true }).mtimeNs, savedStat.mtimeNs);
      assert.deepEqual(state, committedRemote); assert.equal(requests.filter(x => x.method === 'POST').length, 1);
      assert.deepEqual(serverErrors, []);
      assert.deepEqual(fs.readdirSync(home), [path.basename(file)]);
      fs.writeFileSync(path.join(artifacts, 'observations.json'), JSON.stringify({
        candidate: process.env.W6_CANDIDATE_COMMIT, scenario: 'sop-reply-journal-postwrite-ack',
        originalIds: ['sop/PERSIST/BEHAVIOR', 'sop/CALL/BEHAVIOR'],
        initialRemote, committedRemote, nativePhysicalCommit, originalRenameCalls: renames,
        error: { name: rejected.name, message: rejected.message, originalErrorObjectPreserved: rejected === sentinel,
          boundary: 'Original SopStateStore wraps native rename error; original message retained.' },
        originalFile: file, delivery, originalBytes: path.join(artifacts, 'postcommit-original.json'),
        sourceBytesAndMtimeNsUnchangedAfterCold: true, coldRuns, requests, remoteSubmits: 1,
        automaticResubmit: 0, coldHostRenames: 0, additionalLocalBusinessTransitions: 0,
        limits: ['Loopback HTTP controlled Runtime v3, not deployed StaffDeck', 'Independent cold processes read host-owned journal; no SopAgentLoop delivery/transcript replay or channel send',
          'No process-kill, fsync/power-loss, multiwriter SOP or aggregate atomic transaction guarantee', 'Cold remote status queried directly; remote-backed store projection refresh is outside byte-stability claim'],
      }, null, 2));
    } finally {
      fs.promises.rename = nativeRename; syncBuiltinESMExports();
      server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    }
  });
}
