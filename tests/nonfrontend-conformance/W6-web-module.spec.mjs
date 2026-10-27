import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'node:http';
import test from 'node:test';

test('W6 native Web module boundary preserves original response, scope and stream abort', { timeout: 20000 }, async t => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'web-module-'));
  process.env.DATABASE_PATH = join(root, 'auth.db');
  process.env.PILOT_HOME = root;
  process.env.W6_WEB_LOGIN = 'controlled-login';
  process.env.W6_WEB_KEY = 'sdak_W6_owned_account_123456789';
  const requireUi = createRequire(join(process.cwd(), 'ui/package.json'));
  const express = requireUi('express');
  const { createModuleRuntimeRouter } = await import('../../ui/server/routes/modules.js');
  const { db } = await import('../../ui/server/database/db.js');
  const servers = [];
  t.after(async () => {
    for (const server of servers) {
      server.closeAllConnections();
      await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
    db.close();
  });
  const listen = async app => {
    const server = createServer(app); servers.push(server);
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    return `http://127.0.0.1:${server.address().port}`;
  };
  const business = [];
  let closed;
  const closedPromise = new Promise(resolve => { closed = resolve; });
  const raw = ': heartbeat\r\nid: 7\r\nevent: token\r\ndata: {"text":"W6","seq":9}\r\n\r\n';
  const native = express(); native.disable('etag'); native.use(express.json());
  native.get('/api/auth/me', (_req, res) => res.json({ id: 'actor', tenant_id: 'tenant' }));
  native.get('/api/auth/me/api-credentials', (_req, res) => res.json([{ id: 'owned', user_id: 'actor',
    key_prefix: process.env.W6_WEB_KEY.slice(0, 20) + '\u2026', access: 'user_full_access', status: 'active', scopes: ['sops:read', 'sops:write', 'sops:publish', 'knowledge:read'] }]));
  native.use('/api/v1', (req, res) => {
    business.push({ url: req.url, method: req.method, body: req.body, cursor: req.get('Last-Event-ID') });
    if (req.url === '/agents/target/sop-preview-jobs/held/events') {
      res.type('text/event-stream').flushHeaders(); res.write('data: {"seq":1}\n\n');
      res.once('close', () => closed(res.writableFinished)); return;
    }
    if (req.url.startsWith('/jobs/job/events')) { res.type('text/event-stream').end(raw); return; }
    res.status(202).set('ETag', 'W6-original-etag').type('json').end('{ "job_id": "W6-preview" }');
  });
  const origin = await listen(native);
  const config = {
    webui: { staffdeckCopy: { enabled: true, contract: 'staffdeck.enterprise-copy/v1', endpoint: origin,
      tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'target', pilotDeckUserId: 'local', userTokenEnv: 'W6_WEB_LOGIN' } },
    modules: { sop: { enabled: true, management: { enabled: true, endpoint: origin + '/api/v1/',
      apiKeyEnv: 'W6_WEB_KEY', credentialId: 'owned', agentId: 'target', methods: ['list'] } } },
  };
  const app = express(); app.use(express.json()); app.use((req, _res, next) => { req.user = { id: 'local' }; next(); });
  app.use('/api/modules', createModuleRuntimeRouter({ loadConfig: () => config, getGateway: async () => { throw new Error('No host fallback'); } }));
  const local = await listen(app);
  const call = (operation, input, scope) => fetch(local + '/api/modules/staffdeck-sdk/call', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation, input, scope }),
  });
  const response = await call('preview_generate_sop', { body: { title: 'W6', raw_content: 'original' } }, { kind: 'agent', agentId: 'target' });
  assert.equal(response.status, 202); assert.equal(response.headers.get('etag'), 'W6-original-etag');
  assert.equal(await response.text(), '{ "job_id": "W6-preview" }');
  const excluded = await call('list_knowledge_bases', {}, { kind: 'agent', agentId: 'foreign' });
  assert.equal(excluded.status, 403);
  assert.equal((await excluded.json()).error.code, 'PUBLIC_FIXED_TARGET_SCOPE_MISMATCH');
  assert.equal(business.length, 1);
  const stream = await fetch(local + '/api/modules/staffdeck-sdk/events?operation=job_events&jobId=job&lastEventId=2', { headers: { 'Last-Event-ID': '7' } });
  assert.equal(stream.status, 200); assert.equal(await stream.text(), raw);
  assert.equal(business[1].cursor, '7');
  const controller = new AbortController();
  const held = await fetch(local + '/api/modules/staffdeck-sdk/events?operation=preview_job_events&jobId=held&scope=agent&agentId=target', { signal: controller.signal });
  assert.equal(held.status, 200);
  const reader = held.body.getReader(); await reader.read(); controller.abort();
  assert.equal(await closedPromise, false);
  reader.releaseLock();
  assert.deepEqual(business.map(row => row.url), ['/agents/target/sops:preview-generate', '/jobs/job/events', '/agents/target/sop-preview-jobs/held/events']);
  await writeFile(join(root, 'outcome.json'), JSON.stringify({ node: process.version, abi: process.versions.modules, business,
    originalResponse: true, excludedBeforeBusiness: true, rawStream: true, abortClosedUpstreamWithoutCancel: true }, null, 2));
});
