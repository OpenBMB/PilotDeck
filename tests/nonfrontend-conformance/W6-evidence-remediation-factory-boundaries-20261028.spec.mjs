import assert from 'node:assert/strict';
import test from 'node:test';
import {SessionToolCompositionBundle} from '../../src/cli/SessionToolCompositionBundle.ts';
import {SessionInteractionBundle} from '../../src/cli/SessionInteractionBundle.ts';
import {ProjectExecutionWorldBundle} from '../../src/cli/ProjectExecutionWorldBundle.ts';
import {ToolRegistry} from '../../src/tool/index.ts';

const definition = name => ({name, description: name, kind: 'custom',
  inputSchema: {type: 'object', properties: {}}, execute: async () => ({content: []}),
  isReadOnly: () => true, isConcurrencySafe: () => true});

test('W6 ER actual tool bundle rejects missing composer before acquisition and cleans failed composition', async () => {
  const options = {sessionKey: 'er-tools', extension: {},
    availability: {cwd: process.cwd(), env: {}}, isAlwaysOnSession: false};
  assert.throws(() => new SessionToolCompositionBundle({...options, composeMcpTools: undefined}),
    /Unsatisfied module dependency|Missing/);
  const working = new ToolRegistry();
  working.register(definition('existing'));
  const borrowed = new ToolRegistry();
  borrowed.register(definition('borrowed'));
  let acquisitions = 0;
  const bundle = new SessionToolCompositionBundle({...options,
    composeMcpTools: async () => { acquisitions++; return working; },
    extension: {listToolContributions: () => [{namespace: 'er', tool: definition('existing')}]}});
  const record = bundle.moduleAssemblyRecords.find(item => item.instanceId === 'session-tool-catalogue');
  assert.deepEqual(record.scope, {kind: 'session', id: 'er-tools'});
  assert.equal(record.contractVersion, '1');
  assert.equal(acquisitions, 0);
  await assert.rejects(bundle.compose(), /conflicts with an existing tool/);
  assert.equal(acquisitions, 1);
  assert.equal(working.state, 'disposed');
  assert.equal(borrowed.state, 'active');
  borrowed.dispose();
});

test('W6 ER actual interaction bundle validates selected reconnect before registration and preserves local fallback', async () => {
  const options = {sessionKey: 'er-interaction',
    profile: {permissionProvider: 'gateway', questionProvider: 'gateway', policyMode: 'default'},
    canPrompt: true, permissionRules: [], hookSettings: {}, shell: {}, projectRoot: process.cwd()};
  let registrations = 0;
  const gateway = {permissionBus: {}, elicitationBus: {}, emit() { return true; },
    interactionReconnect: {}, registerSessionHookHandler() { registrations++; return () => {}; }};
  assert.throws(() => new SessionInteractionBundle({...options, gateway}), /Selected interaction dependency/);
  assert.equal(registrations, 0);
  const fallback = new SessionInteractionBundle({...options, canPrompt: false,
    profile: {permissionProvider: 'none', questionProvider: 'none', policyMode: 'default'}});
  assert.equal(fallback.hasGatewayPermissionAnswerer, false);
  assert.equal(fallback.elicitation, undefined);
  const permission = fallback.moduleAssemblyRecords.find(item => item.instanceId === 'permission');
  assert.equal(permission.contractVersion, '1');
  assert.ok(permission.optionalCapabilities.some(item => item.defaultBehavior.includes('Fail closed')));
  let cleanup;
  fallback.attach({own(dispose) { cleanup = dispose; }});
  await cleanup();
});

test('W6 ER actual execution-world bundle retains malformed acquired provider for original cleanup', async () => {
  let created = 0;
  let disposed = 0;
  const world = {dispose: async () => { disposed++; }};
  const bundle = new ProjectExecutionWorldBundle({projectId: 'er-project', projectRoot: process.cwd(),
    snapshot: {config: {agent: {}}}, profile: {sandboxMode: 'none'}, now: () => new Date(0),
    extraTools: [], skills: {}, executionWorldBundleFactory() { created++; return world; }});
  const record = bundle.moduleAssemblyRecords.find(item => item.instanceId === 'execution-world');
  assert.deepEqual(record.scope, {kind: 'project', id: process.cwd()});
  assert.equal(record.contractVersion, '1');
  assert.equal(created, 0);
  assert.throws(() => bundle.stage(), /ExecutionWorldBundle is missing fs.readFile/);
  assert.equal(created, 1);
  assert.equal(disposed, 0);
  await bundle.dispose();
  await bundle.dispose();
  assert.equal(disposed, 1);
});
