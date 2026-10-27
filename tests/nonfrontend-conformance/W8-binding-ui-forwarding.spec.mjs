import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import { ensureProjectBinding } from '../../src/pilot/staffdeck/projectBinding.ts';

const sites = [
  ['ui/server/routes/modules.js', 'refreshProjectBinding', 0],
  ['ui/server/routes/projects.js', 'refreshProjectBinding', 0],
  ['ui/server/routes/projects.js', 'ensureProjectBinding', 0],
  ['ui/server/projects.js', 'ensureProjectBinding', 0],
];

function callback(file, method, index, gateway, root) {
  const source = ts.createSourceFile(file, readFileSync(new URL('../../' + file, import.meta.url), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const callbacks = [];
  const visit = node => {
    if (ts.isCallExpression(node) && node.expression.getText(source) === method) {
      const options = node.arguments[1];
      if (options && ts.isObjectLiteralExpression(options)) {
        const property = options.properties.find(p => p.name?.getText(source) === 'activate');
        if (property && ts.isPropertyAssignment(property)) callbacks.push(property.initializer.getText(source));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.equal(callbacks.length, 1, `${file} selected ${method} activation callback count`);
  return vm.runInNewContext('(' + callbacks[index] + ')', { getGateway: async () => gateway,
    getPilotDeckGateway: async () => gateway, root, absolute: root });
}

for (const [file, method, index] of sites) {
  test(`W8 ${file} ${method} forwards existing producer receipt into binding`, async () => {
    const home = await mkdtemp(join(tmpdir(), 'w8-ui-binding-'));
    const root = join(home, 'project');
    const key = 'sd_live_ui_binding_fixture_key';
    const env = { PILOT_HOME: home, STAFFDECK_PROJECT_BINDING_ENABLED: 'true',
      STAFFDECK_FORMAL_API_ORIGIN: 'http://fixture.invalid', STAFFDECK_COPY_TENANT_ID: 'tenant',
      STAFFDECK_COPY_ACTOR_USER_ID: 'actor', STAFFDECK_COPY_PILOTDECK_USER_ID: 'owner',
      STAFFDECK_COPY_USER_TOKEN: 'fixture', STAFFDECK_SOP_MANAGEMENT_API_KEY: key,
      STAFFDECK_SOP_MANAGEMENT_CREDENTIAL_ID: 'credential', STAFFDECK_SOP_RUNTIME_ORIGIN: 'http://sop.invalid' };
    await writeFile(join(home, 'pilotdeck.yaml'), 'agent: {model: test/model}\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://fixture.invalid/v1\n      apiKey: fixture\n      models: {model: {}}\n');
    const request = async url => {
      if (url.pathname === '/api/auth/me') return Response.json({ id: 'actor', tenant_id: 'tenant' });
      if (url.pathname.endsWith('/api-credentials')) return Response.json([{ id: 'credential', user_id: 'actor',
        status: 'active', access: 'user_full_access', key_prefix: key.slice(0, 20),
        scopes: ['agents:read', 'agents:write', 'knowledge:read', 'knowledge:write', 'sops:read', 'sops:write', 'sops:publish'] }]);
      assert.equal(url.pathname, '/api/v1/agents/existing');
      return Response.json({ id: 'existing', name: 'Agent', is_overall: false, status: 'active' });
    };
    const receipt = { reloaded: true, activation: { status: 'deferred', restartRequired: false, deferredUntil: 'next-runtime' } };
    let calls = 0;
    const gateway = { reloadExtensions: async input => {
      assert.equal(input.projectKey, root);
      calls++;
      return receipt;
    } };
    const activate = callback(file, method, index, gateway, root);
    try {
      assert.equal(await activate(), receipt, 'actual UI callback must return the original receipt');
      const binding = await ensureProjectBinding(root, { env, request, explicitAgentId: 'existing', activate });
      assert.equal(binding.status, 'bound');
      assert.deepEqual(binding.activation, receipt.activation);
      assert.equal(Object.hasOwn(binding, 'effective'), false);
      const stored = JSON.parse(await readFile(join(home, 'staffdeck/project-bindings.json'), 'utf8'));
      assert.deepEqual(stored.projects[0].activation, receipt.activation);
      assert.equal(calls, 2);
    } finally { await rm(home, { recursive: true, force: true }); }
  });
}
