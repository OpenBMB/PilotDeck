import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { ReloadExtensionsResult } from '../../src/gateway/protocol/types.js';
import { ensureProjectBinding, readProjectBinding, refreshProjectBinding } from '../../src/pilot/staffdeck/projectBinding.js';

async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'w1-binding-activation-'));
  const key = 'sd_live_activation_fixture_key';
  const env = { PILOT_HOME: home, STAFFDECK_PROJECT_BINDING_ENABLED: 'true',
    STAFFDECK_FORMAL_API_ORIGIN: 'http://sd.test', STAFFDECK_COPY_TENANT_ID: 'tenant',
    STAFFDECK_COPY_ACTOR_USER_ID: 'actor', STAFFDECK_COPY_PILOTDECK_USER_ID: 'owner',
    STAFFDECK_COPY_USER_TOKEN: 'token', STAFFDECK_SOP_MANAGEMENT_API_KEY: key,
    STAFFDECK_SOP_MANAGEMENT_CREDENTIAL_ID: 'credential', STAFFDECK_SOP_RUNTIME_ORIGIN: 'http://sop.test' };
  await writeFile(join(home, 'pilotdeck.yaml'), 'agent: {model: test/model}\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://example.test/v1\n      apiKey: test\n      models: {model: {}}\n');
  const request = (async (url: URL) => {
    if (url.pathname === '/api/auth/me') return Response.json({ id: 'actor', tenant_id: 'tenant' });
    if (url.pathname.endsWith('/api-credentials')) return Response.json([{ id: 'credential', user_id: 'actor',
      status: 'active', access: 'user_full_access', key_prefix: key.slice(0, 20),
      scopes: ['agents:read', 'agents:write', 'knowledge:read', 'knowledge:write', 'sops:read', 'sops:write', 'sops:publish'] }]);
    assert.equal(url.pathname, '/api/v1/agents/existing-agent');
    return Response.json({ id: 'existing-agent', name: 'Agent', is_overall: false, status: 'active' });
  }) as typeof fetch;
  return { home, env, request, root: join(home, 'project'), explicitAgentId: 'existing-agent',
    dispose: () => rm(home, { recursive: true, force: true }) };
}

test('binding retains acknowledged activation in returned and persisted existing result', async () => {
  const f = await fixture();
  const receipt = { reloaded: true, activation: { status: 'deferred' as const, restartRequired: false,
    deferredUntil: 'next-runtime' as const, generations: [{ projectKey: 'original-project', generationId: 'original-generation' }],
    pluginGeneration: 99, stillBoundScopes: ['invented-extension'] } };
  try {
    let calls = 0;
    const result = await ensureProjectBinding(f.root, { ...f, activate: async () => { calls++; return receipt; } });
    assert.equal(result.status, 'bound');
    const expected = { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime',
      generations: [{ projectKey: 'original-project', generationId: 'original-generation' }] };
    assert.deepEqual('activation' in result && result.activation, expected);
    assert.equal(calls, 1);
    assert.deepEqual((readProjectBinding(f.root, f.env) as any)?.activation, expected);
    assert.deepEqual(JSON.parse(await readFile(join(f.home, 'staffdeck/project-bindings.json'), 'utf8')).projects[0].activation, expected);
    receipt.activation.generations[0]!.generationId = 'changed-producer';
    assert.deepEqual('activation' in result && result.activation, expected);
    assert.deepEqual((readProjectBinding(f.root, f.env) as any)?.activation, expected);
  } finally { await f.dispose(); }
});

test('refresh forwards existing producer activation without synthesizing generations', async () => {
  const f = await fixture();
  try {
    await ensureProjectBinding(f.root, f);
    const activation = { status: 'deferred' as const, restartRequired: false, deferredUntil: 'next-runtime' as const };
    const result = await refreshProjectBinding(f.root, { ...f, activate: async () => ({ reloaded: true, activation }) });
    assert.deepEqual('activation' in result && result.activation, activation);
    assert.equal('activation' in result && Object.hasOwn(result.activation!, 'generations'), false);
  } finally { await f.dispose(); }
});

for (const [name, activate] of [
  ['legacy-void', async (): Promise<void> => {}],
  ['rejected-refresh', async (): Promise<ReloadExtensionsResult> => ({ reloaded: false,
    activation: { status: 'published', restartRequired: false } })],
  ['activation-error', async (): Promise<void> => { throw new Error('original activation failure'); }],
] as const) {
  test(`binding clears stale activation for ${name}`, async () => {
    const f = await fixture();
    try {
      await ensureProjectBinding(f.root, f);
      const path = join(f.home, 'staffdeck/project-bindings.json');
      const store = JSON.parse(await readFile(path, 'utf8'));
      store.projects[0].activation = { status: 'published', restartRequired: false };
      await writeFile(path, JSON.stringify(store));
      const result = await ensureProjectBinding(f.root, { ...f, activate });
      assert.equal(result.status, name === 'activation-error' ? 'failed' : 'bound');
      assert.equal(Object.hasOwn(result, 'activation'), false);
      assert.equal(Object.hasOwn(readProjectBinding(f.root, f.env)!, 'activation'), false);
    } finally { await f.dispose(); }
  });
}
