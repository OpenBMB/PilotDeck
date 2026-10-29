import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {ProjectSessionRuntimeBundle} from '../../src/cli/ProjectSessionRuntimeBundle.ts';
import {ToolRegistry} from '../../src/tool/registry/ToolRegistry.ts';

for (const cut of ['plugin-refresh', 'tool-binding']) {
  test(`W5 actual session caller releases acquired session base registry after ${cut} refusal`, async () => {
    const events = [], borrowed = new ToolRegistry(), session = new ToolRegistry();
    const definition = {name: 'original', description: 'Original', kind: 'custom',
      inputSchema: {type: 'object', properties: {}}, execute: async () => ({content: []}),
      isReadOnly: () => true, isConcurrencySafe: () => true};
    const borrowedRegistration = borrowed.register(definition);
    const sessionRegistration = session.register({...definition, name: 'session_original'});
    const originalFailure = new Error('original plugin refresh refused');
    const world = {};
    const contributions = {generation: 1, tools: [{namespace: 'original', tool: definition}],
      commands: [], skills: [], prompts: [], mcpInstructions: [], routers: [], mcpServers: {}};
    const bundle = new ProjectSessionRuntimeBundle({context: {sessionKey: 'session-owned-rollback'},
      runtime: {projectRoot: process.cwd(), tools: borrowed, executionWorld: {},
        snapshot: {config: {modules: {skills: {enabled: false}}}},
        async createSessionExecution(input) {
          assert.equal(input.sessionKey, 'session-owned-rollback');
          events.push('execution.acquire');
          return {handle: {world}, async release() { events.push('execution.release'); }};
        },
        createSessionTools(selected) {
          assert.equal(selected, world); events.push('session.tools.acquire'); return session;
        },
        pluginRuntime: {
          async refresh() { events.push('plugin.refresh'); if (cut === 'plugin-refresh') throw originalFailure; },
          acquireSessionContributions() {
            events.push('plugin.acquire');
            return {contributions, async release() { events.push('plugin.release'); }};
          },
        },
        routerSessionCustomRouters: {register() {
          events.push('router.acquire'); return {async release() { events.push('router.release'); }};
        }},
        mcpProvider: {acquireSharedRuntime() { assert.fail('No MCP acquisition before refusal'); }},
      },
      acquireRuntimeLease() { events.push('project.acquire'); return async () => { events.push('project.release'); }; },
      acquirePermissionRuleSet() {
        events.push('permission.acquire'); return {rules: [], async release() { events.push('permission.release'); }};
      }, env: {}, alwaysOnToolNames: [],
      __testObserveModuleAssemblyRecords() { events.push('inventory.publish'); },
    });
    try {
      const error = await bundle.compose().then(() => assert.fail('Composition must refuse'), error => error);
      if (cut === 'plugin-refresh') assert.equal(error, originalFailure);
      else assert.match(error.message, /Extension tool original has no session execution binding/);
      assert.equal(events.includes('inventory.publish'), false);
      assert.equal(events.filter(event => event === 'execution.release').length, 1);
      assert.equal(events.at(-1), 'project.release');
      assert.deepEqual(bundle.getModuleAssemblySnapshot(), {records: [], bindings: []});
      assert.equal(borrowed.state, 'active');
      assert.equal(borrowedRegistration.active, true);
      const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'session-owned-'));
      fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({cut, events,
        originalFailure: {name: error.name, message: error.message, code: error.code ?? null},
        sessionRegistryState: session.state, sessionRegistrationActive: sessionRegistration.active,
        sessionDefinitionRetained: session.has('session_original'),
        borrowedRegistryState: borrowed.state, borrowedRegistrationActive: borrowedRegistration.active,
        required: {sessionRegistryState: 'disposed', sessionRegistrationActive: false},
        boundary: 'Actual ProjectSessionRuntimeBundle and real registries; controlled execution/plugin/router lease functions. Registry returned by selected createSessionTools is session-owned. No MCP/model/physical provider effects. Observation is saved before original rollback assertion; test finally cleanup is not owner cleanup.'}, null, 2));
      assert.equal(session.state, 'disposed', 'Original session owner must dispose its newly acquired base registry on failed composition');
      assert.equal(sessionRegistration.active, false);
    } finally {
      session.dispose(); borrowed.dispose();
    }
  });
}
