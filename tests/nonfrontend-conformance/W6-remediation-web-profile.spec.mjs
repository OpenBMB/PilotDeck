import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { parseModuleWebProfileSettings, SOP_MANAGEMENT_OPERATIONS } from '../../src/pilot/config/moduleWebProfileSettings.mjs';

const file = 'ui/server/routes/modules.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const names = ['withModuleWebProfileSettings', 'createModuleRuntimeRouter', 'managementError', 'readSopManagement',
  'configuredValue', 'text', 'isRecord', 'withKnowledgeDefaults', 'withTrustedKnowledgeIdentity'];
const nodes = ast.statements.filter(node => ts.isFunctionDeclaration(node) && names.includes(node.name?.text));
assert.equal(nodes.length, names.length);
const source = nodes.map(node => node.getText(ast).replace(/^export /, '')).join('\n');
function fixture(raw = {}) {
  const routes = new Map(); let parserCalls = 0; let upstream = 0;
  const route = { use() {}, get(path, fn) { routes.set(`GET ${path}`, fn); },
    post(path, fn) { routes.set(`POST ${path}`, fn); }, put() {}, delete() {} };
  const api = vm.runInNewContext(source + '\n({withModuleWebProfileSettings,createModuleRuntimeRouter,readSopManagement,withKnowledgeDefaults});', {
    parseModuleWebProfileSettings(value) { parserCalls++; return parseModuleWebProfileSettings(value); },
    SOP_MANAGEMENT_OPERATIONS: new Set(SOP_MANAGEMENT_OPERATIONS),
    express: { Router: () => route }, multer: Object.assign(() => ({ single: () => () => {} }), { memoryStorage: () => ({}) }),
    process: { env: { TEST_KEY: 'original-key', TEST_AGENT: 'env-agent' } },
    createStaffDeckCopyRouter() {}, createKnowledgeCoreRouter() {}, createKnowledgeCapabilitiesRouter() {},
    createStaffDeckPublishRoute() {}, logUiServerCatch() {},
    SLOTS: ['knowledge', 'sop'], PUBLIC_FIELDS: ['enabled', 'contract', 'methods'], unavailableSlots: [],
    async readGatewayCapabilities() { return { state: 'ready', capabilities: [] }; },
    async independentKnowledgeCall(_req, res, binding, operation, input) {
      upstream++; return res.json({ binding, operation, input });
    },
    Object, Array, Number, String, Error, URL,
  });
  api.createModuleRuntimeRouter({ loadConfig: () => raw, getGateway: async () => ({}) });
  const invoke = async (key, req = {}) => {
    const res = { statusCode: 200, status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; } };
    assert.ok(routes.has(key), key); await routes.get(key)(req, res); return res;
  };
  return { api, invoke, parserCalls: () => parserCalls, upstream: () => upstream };
}

test('W6 Web profile uses shared projection on selected config and retains binding and explicit defaults', () => {
  const f = fixture();
  const original = { webui: { original: true }, modules: {
    knowledge: { enabled: true, contract: 'knowledge-http/v1', endpoint: 'http://original',
      tenantId: 'tenant', actorUserId: 'actor', defaultBaseId: ' base ', resultLimit: 3 },
    sop: { enabled: true, definitionsPath: '/original', management: { enabled: true,
      endpoint: ' http://original/api ', credentialId: ' credential ', apiKeyEnv: ' TEST_KEY ',
      agentId: ' literal-agent ', agentIdEnv: 'TEST_AGENT', methods: ['list', 'unknown', 'list', 'publish'] } },
  } };
  const before = structuredClone(original), projected = f.api.withModuleWebProfileSettings(original);
  assert.deepEqual(original, before); assert.equal(projected.webui, original.webui);
  assert.equal(projected.modules.knowledge.endpoint, original.modules.knowledge.endpoint);
  assert.equal(projected.modules.sop.definitionsPath, '/original');
  assert.deepEqual(Array.from(projected.modules.sop.management.methods), ['list', 'publish']);
  const defaults = f.api.withKnowledgeDefaults(projected.modules.knowledge, { tenantId: 'spoof' });
  assert.equal(defaults.baseId, 'base'); assert.equal(defaults.limit, 3); assert.equal(defaults.tenantId, 'tenant');
  const explicit = f.api.withKnowledgeDefaults(projected.modules.knowledge, { baseId: 'explicit', knowledgeBaseIds: [], limit: null });
  assert.equal(explicit.baseId, 'explicit'); assert.equal(explicit.knowledgeBaseIds.length, 0); assert.equal(explicit.limit, null);
  const management = f.api.readSopManagement(projected);
  assert.equal(management.agentId, 'literal-agent'); assert.equal(management.apiKey, 'original-key');
  assert.equal(management.credentialId, 'credential'); assert.equal(management.endpoint, 'http://original/api/');
});

test('W6 Web profile original router validates project-selected config without leaking raw profile fields', async () => {
  const f = fixture({ modules: { knowledge: { resultLimit: 'invalid raw ignored by project selection' } } });
  const selected = { modules: { knowledge: { enabled: true, defaultBaseId: ' project ', resultLimit: 5 } } };
  const res = await f.invoke('GET /runtime', { staffdeckConfig: selected });
  assert.equal(res.statusCode, 200); assert.equal(res.body.modules.knowledge.enabled, true);
  assert.equal(res.body.modules.knowledge.resultLimit, undefined); assert.equal(res.body.modules.knowledge.defaultBaseId, undefined);
  assert.equal(f.parserCalls(), 1); assert.equal(f.upstream(), 0);
});

test('W6 Web profile fatal structure reaches existing route error before partial execution', async () => {
  const f = fixture({ modules: { knowledge: { enabled: true, resultLimit: 0 }, sop: { management: {
    enabled: true, endpoint: 'http://original', methods: ['list'] } } } });
  const res = await f.invoke('POST /knowledge/query', { body: { query: 'original' } });
  assert.equal(res.statusCode, 503); assert.equal(res.body.error.code, 'MODULE_WEB_PROFILE_INVALID');
  assert.match(res.body.error.message, /modules.knowledge.resultLimit/); assert.equal(f.upstream(), 0);
});

test('W6 Web profile leaves knowledge core request input and management prerequisites to existing owners', async () => {
  const raw = { modules: { knowledge: { contract: 'knowledge-core/v1', enabled: true, defaultBaseId: ' unused ', resultLimit: 3 },
    sop: { management: { enabled: true } } } };
  const f = fixture(raw), body = { query: 'original', limit: 0 };
  const res = await f.invoke('POST /knowledge/query', { body });
  assert.equal(res.statusCode, 200); assert.equal(res.body.input, body); assert.equal(body.baseId, undefined);
  assert.equal(res.body.binding.contract, 'knowledge-core/v1'); assert.equal(f.upstream(), 1);
  assert.throws(() => f.api.readSopManagement(f.api.withModuleWebProfileSettings(raw)),
    error => error.code === 'SOP_MANAGEMENT_UNAVAILABLE' && error.status === 501);
});
