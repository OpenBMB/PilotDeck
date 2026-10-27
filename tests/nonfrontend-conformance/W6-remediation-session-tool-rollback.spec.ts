import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { ProjectSessionRuntimeBundle } from '../../src/cli/ProjectSessionRuntimeBundle.js';
import { SessionToolCompositionBundle } from '../../src/cli/SessionToolCompositionBundle.js';
import { ToolRegistry } from '../../src/tool/index.js';

for (const cleanupFails of [false, true]) {
  test(`original session knowledge construction failure disposes unpublished tools and ${cleanupFails ? 'retains rollback failure' : 'releases original leases'}`, async () => {
    const lifecycle: string[] = [], captured: ToolRegistry[] = [];
    let discovery = 0;
    const server = createServer((_req, res) => {
      discovery++; res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ api_protocol: 'incompatible', operations: {} }));
    });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const original = SessionToolCompositionBundle.prototype.compose;
    SessionToolCompositionBundle.prototype.compose = async function () {
      const result = await original.call(this); captured.push(result.registry); return result;
    };
    const base = new ToolRegistry();
    base.register({ name: 'owned-original-tool', kind: 'custom', description: 'original', inputSchema: { type: 'object' },
      execute: async () => ({ content: [] }), isReadOnly: () => true, isConcurrencySafe: () => true });
    const contributions = { generation: 1, tools: [], commands: [], skills: [], prompts: [], mcpInstructions: [], routers: [], mcpServers: {} };
    const rollbackFailure = new Error('original MCP lease release failure');
    const bundle = new ProjectSessionRuntimeBundle({
      context: { sessionKey: 'original-knowledge-rollback', projectKey: '/owned', channelKey: 'test' },
      runtime: {
        projectRoot: '/owned', snapshot: { config: { gateway: {}, modules: { knowledge: { enabled: true,
          implementationId: 'knowledge-core', contract: 'knowledge-core/v1', transport: 'rest-http-v1',
          endpoint: `http://127.0.0.1:${(server.address() as { port: number }).port}`, methods: ['query'],
          manifestPath: '/api/km/config', callPath: '/api/km/v1' } } } },
        executionWorld: {}, tools: base, pluginRuntime: { refresh: async () => {}, acquireSessionContributions: () => ({ contributions,
          release: async () => { lifecycle.push('plugin.release'); } }) },
        routerSessionCustomRouters: { register: () => ({ release: async () => { lifecycle.push('router.release'); } }) },
        mcpProvider: { acquireSharedRuntime: async () => ({ tools: [], release: async () => {
          lifecycle.push('mcp.release'); if (cleanupFails) throw rollbackFailure;
        } }), getPerSessionServerSpecs: () => [] },
      },
      sessionMcpRuntimes: new Map(), env: {}, preparePerSessionSpecs: (specs: unknown) => specs,
      acquireRuntimeLease: () => async () => { lifecycle.push('project.release'); },
      acquirePermissionRuleSet: () => ({ rules: { allow: [] }, release: async () => { lifecycle.push('permission.release'); } }),
    } as any);
    try {
      let caught: any;
      try { await bundle.compose(); } catch (error) { caught = error; }
      assert.ok(caught, 'incompatible actual knowledge capability response rejects original session factory');
      assert.equal(discovery, 1, caught.stack); assert.equal(captured.length, 1);
      assert.equal(captured[0].state, 'disposed', 'unpublished final session registry must not retain definitions after factory refusal');
      assert.deepEqual(captured[0].listAll(), []);
      assert.equal(base.state, 'active'); assert.equal(base.has('owned-original-tool'), true, 'borrowed base tools remain owned by project');
      assert.deepEqual(lifecycle, ['mcp.release', 'router.release', 'plugin.release', 'permission.release', 'project.release']);
      if (cleanupFails) {
        assert.equal(caught.code, 'result_unknown'); assert.ok(caught instanceof AggregateError);
        assert.equal(caught.errors[1].cause, rollbackFailure);
      } else assert.match(caught.message, /knowledge|protocol|capabilit/i);
    } finally {
      SessionToolCompositionBundle.prototype.compose = original;
      for (const registry of captured) registry.dispose(); base.dispose();
      server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve()));
    }
  });
}
