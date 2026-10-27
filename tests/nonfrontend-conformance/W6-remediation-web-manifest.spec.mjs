import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { parseModuleWebProfileSettings } from '../../src/pilot/config/moduleWebProfileSettings.mjs';

const file = 'ui/server/routes/modules.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['withModuleWebProfileSettings', 'createModuleRuntimeRouter', 'withKnowledgeDefaults', 'readSopManagement', 'configuredValue', 'text', 'isRecord'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);
const source = nodes.map(node => node.getText(ast).replace(/^export /, '')).join('\n');

function fixture() {
  const routes = new Map();
  const api = vm.runInNewContext(source + '\n({ createModuleRuntimeRouter });', {
    parseModuleWebProfileSettings,
    managementError(status, code, message) { return Object.assign(new Error(message), { status, code }); },
    express: { Router: () => ({
      use() {}, get(path, handler) { routes.set(`GET ${path}`, handler); }, post() {}, put() {}, delete() {},
    }) },
    multer: Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) }),
    process: { env: {} }, Object, Array, Number, String, Error, URL,
    SLOTS: ['knowledge', 'sop'],
    PUBLIC_FIELDS: ['enabled', 'provider', 'implementationId', 'frontendModule', 'contract', 'transport', 'methods', 'hostAdapter'],
    unavailableSlots: [],
    async readGatewayCapabilities() { return { state: 'ready', capabilities: [] }; },
    createStaffDeckCopyRouter() {}, createKnowledgeCoreRouter() {}, createKnowledgeCapabilitiesRouter() {},
    createStaffDeckPublishRoute() {}, logUiServerCatch() {},
  });
  api.createModuleRuntimeRouter({ loadConfig: () => ({}) , getGateway: async () => ({}) });
  return { invoke: async (req = {}) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
    await routes.get('GET /runtime')(req, res); return res;
  } };
}

test('W6 Web runtime preserves selected module implementation and declared capabilities', async () => {
  const f = fixture();
  const selected = { modules: { knowledge: {
    enabled: true, provider: 'pilotdeck', implementationId: 'staffdeck.knowledge',
    contract: 'knowledge-http/v1', transport: 'module-http-v2', methods: ['query', 'list_documents'],
    endpoint: 'http://selected.invalid', credentialEnv: 'SELECTED_TOKEN',
  } } };
  const res = await f.invoke({ staffdeckConfig: selected });
  assert.equal(res.statusCode, 200);
  const binding = res.body.modules.knowledge;
  assert.equal(binding.enabled, true);
  assert.equal(binding.provider, 'pilotdeck');
  assert.equal(binding.implementationId, 'staffdeck.knowledge');
  assert.equal(binding.contract, 'knowledge-http/v1');
  assert.equal(binding.transport, 'module-http-v2');
  assert.deepEqual(Array.from(binding.methods), ['query', 'list_documents']);
  assert.equal('endpoint' in binding, false);
  assert.equal('credentialEnv' in binding, false);
});
