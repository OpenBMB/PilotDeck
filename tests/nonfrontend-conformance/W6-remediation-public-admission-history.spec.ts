import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.js';
import { readNativeSessionAdmission } from '../../src/composition/nativeApprovalSessionResolver.js';
import { createAgentProjectSessionStorage } from '../../src/session/index.js';

test('W6 public admission persists only fresh authenticated history and preserves corrupt original bytes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'public-admission-history-'));
  const db = new DatabaseSync(join(root, 'auth.db'));
  db.exec('CREATE TABLE users (id INTEGER, is_active INTEGER); INSERT INTO users VALUES (1, 1)');
  const key = 'controlled-key-prefix-api-key';
  let revoked = false;
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/auth/me' && req.headers.authorization === 'Bearer actor-token') {
      res.end(JSON.stringify({ id: 'actor', tenant_id: 'tenant', source: 'web', disabled: false }));
    } else if (req.url === '/api/auth/me/api-credentials' && req.headers.authorization === 'Bearer actor-token') {
      res.end(JSON.stringify([{ id: 'credential', user_id: 'actor', access: 'user_full_access',
        status: revoked ? 'revoked' : 'active', key_prefix: key.slice(0, 20) + '\u2026' }]));
    } else if (req.url === '/api/v1/agents/target' && req.headers.authorization === `Bearer ${key}` && !revoked) {
      res.end(JSON.stringify({ id: 'target', status: 'active', is_overall: false }));
    } else { res.statusCode = 401; res.end('{}'); }
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  let local: ReturnType<typeof createLocalGateway> | undefined;
  try {
    await writeFile(join(root, 'pilotdeck.yaml'), `schemaVersion: 1
agent: { model: test/test }
model:
  providers:
    test:
      protocol: openai
      url: http://127.0.0.1:1
      apiKey: controlled-test
      models:
        test:
          capabilities: { supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024 }
modules:
  sop:
    enabled: true
    provider: staffdeck
    endpoint: http://127.0.0.1:1
    definitionsPath: bundle.yaml
    defaultSopId: approval
    discoveryEndpoint: ${origin}/api/v1
    discoveryAgentId: target
    discoveryApiKey: ${key}
`);
    await writeFile(join(root, 'bundle.yaml'), 'sops: [{ id: approval, version: "1", content: { nodes: [{ node_id: start }] } }]');
    const old = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: 'old' });
    await old.restore();
    await old.transcript.recordSessionMetadata('old', 'original-metadata', { title: 'Existing history' });
    await old.dispose();
    const originalOld = await readFile(old.transcriptPath);
    const broken = createAgentProjectSessionStorage({ projectRoot: root, pilotHome: root, sessionId: 'broken' });
    const corruptBytes = Buffer.from('invalid original transcript');
    await writeFile(broken.transcriptPath, corruptBytes);
    await broken.dispose();
    local = createLocalGateway({ projectRoot: root, pilotHome: root, env: { ...process.env,
      STAFFDECK_COPY_TENANT_ID: 'tenant', STAFFDECK_COPY_TARGET_AGENT_ID: 'target', STAFFDECK_COPY_PILOTDECK_USER_ID: '1',
      STAFFDECK_COPY_ACTOR_USER_ID: 'actor', STAFFDECK_SOP_MANAGEMENT_CREDENTIAL_ID: 'credential',
      STAFFDECK_COPY_USER_TOKEN: 'actor-token', STAFFDECK_FORMAL_API_ORIGIN: origin } });
    const create = async (sessionKey: string) => {
      const handle = await local!.registry.createSession({ sessionKey, projectKey: root, channelKey: 'test' });
      await handle.dispose?.();
    };
    const admissions = async (sessionKey: string) => {
      const storage = local!.registry.createPersistentSessionStorage(root, sessionKey);
      try { return (await storage.persistence.load()).entries.filter(entry =>
        entry.type === 'session_metadata' && entry.metadata.staffDeckAdmission); }
      finally { await storage.dispose(); }
    };
    await create('fresh');
    await create('fresh');
    const fresh = await admissions('fresh');
    assert.equal(fresh.length, 1);
    assert.deepEqual(readNativeSessionAdmission(fresh, 'fresh'), {
      tenantId: 'tenant', agentId: 'target', pilotDeckUserId: '1', projectKey: root,
      actorUserId: 'actor', credentialId: 'credential', staffDeckOrigin: origin,
    });
    assert.equal(JSON.stringify(fresh).includes(key), false);
    await create('old');
    assert.deepEqual(await admissions('old'), []);
    assert.deepEqual(await readFile(old.transcriptPath), originalOld);
    await assert.rejects(create('broken'), /Session transcript has error diagnostics; recovery refused/);
    assert.deepEqual(await readFile(broken.transcriptPath), corruptBytes);
    revoked = true;
    await create('revoked');
    assert.deepEqual(await admissions('revoked'), []);
  } finally {
    try { await local?.dispose(); }
    finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      db.close();
      await rm(root, { recursive: true, force: true });
    }
  }
});
