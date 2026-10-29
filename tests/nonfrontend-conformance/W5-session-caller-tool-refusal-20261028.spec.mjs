import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {ProjectSessionRuntimeBundle} from '../../src/cli/ProjectSessionRuntimeBundle.ts';
import {ToolRegistry} from '../../src/tool/registry/ToolRegistry.ts';

for (const cleanupRefuses of [false, true]) {
  test(`W5 actual session caller tool method refusal retains original rollback cleanupRefuses=${cleanupRefuses}`, async () => {
    const events = [], borrowed = new ToolRegistry();
    borrowed.register({name: 'original', description: 'Original', kind: 'custom',
      inputSchema: {type: 'object', properties: {}}, execute: async () => ({content: []}),
      isReadOnly: () => true, isConcurrencySafe: () => true});
    let releaseCleanup, cleanupEntered;
    const held = new Promise(resolve => { releaseCleanup = resolve; });
    const entered = new Promise(resolve => { cleanupEntered = resolve; });
    const cleanupFailure = new Error('original plugin release refused');
    const contributions = {generation: 1, tools: [{namespace: 'original', tool: {
      name: 'missing_execute', description: 'Missing selected method', kind: 'custom',
      inputSchema: {type: 'object', properties: {}}}}],
      commands: [], skills: [], prompts: [], mcpInstructions: [], routers: [], mcpServers: {}};
    const bundle = new ProjectSessionRuntimeBundle({
      context: {sessionKey: 'actual-caller'},
      runtime: {projectRoot: process.cwd(), tools: borrowed, executionWorld: {},
        snapshot: {config: {modules: {skills: {enabled: false}}}},
        pluginRuntime: {
          async refresh() { events.push('plugin.refresh'); },
          acquireSessionContributions() {
            events.push('plugin.acquire');
            return {contributions, async release() {
              events.push('plugin.release.enter'); cleanupEntered(); await held;
              if (cleanupRefuses) { events.push('plugin.release.refused'); throw cleanupFailure; }
              events.push('plugin.release.done');
            }};
          },
        },
        routerSessionCustomRouters: {register() {
          events.push('router.acquire');
          return {async release() { events.push('router.release'); }};
        }},
        mcpProvider: {create() { assert.fail('No MCP acquisition before tool graph refusal'); }},
      },
      acquireRuntimeLease() { events.push('project.acquire'); return async () => { events.push('project.release'); }; },
      acquirePermissionRuleSet() {
        events.push('permission.acquire');
        return {rules: [], async release() { events.push('permission.release'); }};
      },
      env: {}, alwaysOnToolNames: [],
      __testObserveModuleAssemblyRecords() { events.push('inventory.publish'); },
    });
    let settled = false;
    const outcome = bundle.compose().then(value => { settled = true; return {value}; },
      error => { settled = true; return {error}; });
    try {
      await entered;
      assert.equal(settled, false);
      assert.deepEqual(events, ['project.acquire', 'permission.acquire', 'plugin.refresh',
        'plugin.acquire', 'router.acquire', 'router.release', 'plugin.release.enter']);
      assert.equal(borrowed.state, 'active');
      assert.equal(borrowed.has('original'), true);
      releaseCleanup();
      const {error, value} = await outcome;
      assert.equal(value, undefined);
      assert.ok(error instanceof Error);
      const original = cleanupRefuses ? error.cause : error;
      assert.match(original.message, /Unsatisfied module dependency/);
      assert.match(original.message, /missing_execute|tool-definition|execute/);
      assert.equal(events.includes('inventory.publish'), false);
      assert.equal(borrowed.state, 'active');
      assert.equal(borrowed.has('original'), true);
      const snapshot = bundle.getModuleAssemblySnapshot();
      if (cleanupRefuses) {
        assert.equal(error.code, 'result_unknown');
        assert.ok(error instanceof AggregateError);
        assert.equal(error.errors[0], original);
        assert.ok(error.errors[1] instanceof AggregateError);
        assert.equal(error.errors[1].errors[0].cause, cleanupFailure);
        assert.match(error.errors[1].errors[1].message, /Retained project runtime lease/);
        assert.deepEqual(events.slice(7), ['plugin.release.refused', 'permission.release']);
        assert.equal(events.includes('project.release'), false);
        assert.equal(snapshot.records.some(record => record.moduleId === 'ProjectSessionRuntimeBundle'), true);
      } else {
        assert.equal(error.code, undefined);
        assert.deepEqual(events.slice(7), ['plugin.release.done', 'permission.release', 'project.release']);
        assert.deepEqual(snapshot, {records: [], bindings: []});
      }
      const scene = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'session-caller-'));
      fs.writeFileSync(path.join(scene, 'observations.json'), JSON.stringify({cleanupRefuses, events,
        failure: {name: error.name, code: error.code ?? null, message: error.message,
          originalMessage: original.message,
          cleanupCauseIsOriginal: cleanupRefuses ? error.errors[1].errors[0].cause === cleanupFailure : null},
        heldCleanupKeptComposePending: true, borrowedState: borrowed.state,
        borrowedOriginalPresent: borrowed.has('original'), snapshotRecords: snapshot.records.map(record => record.moduleId),
        boundary: 'Actual ProjectSessionRuntimeBundle caller with controlled project/plugin/router leases and a real borrowed registry. Missing tool method is an actual graph refusal before MCP composer, not a caller-wide capability/cycle test. No model, provider business effect or whole graph acceptance.'}, null, 2));
    } finally {
      releaseCleanup();
      await outcome;
      borrowed.dispose();
    }
  });
}
