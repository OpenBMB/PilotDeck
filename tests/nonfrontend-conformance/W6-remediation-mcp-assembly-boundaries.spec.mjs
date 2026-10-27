import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const snapshotModule = path => import(pathToFileURL(join(process.env.W6_REMEDIATION_SNAPSHOT, 'dist/src', path)));
const { SessionMcpRuntimeBundle } = await snapshotModule('cli/SessionMcpRuntimeBundle.js');
const { GatewaySessionResourceLeaseBundle } = await snapshotModule('cli/GatewaySessionResourceLeaseBundle.js');
const { SessionMcpRuntimeRegistry } = await snapshotModule('mcp/runtime/SessionMcpRuntimeRegistry.js');
const { ToolRegistry } = await snapshotModule('tool/registry/ToolRegistry.js');

function gate() {
  let open;
  return { promise: new Promise(resolve => { open = resolve; }), open: () => open() };
}

function fixture(overrides = {}) {
  const resources = new GatewaySessionResourceLeaseBundle();
  const registry = new SessionMcpRuntimeRegistry();
  const base = new ToolRegistry();
  const counters = { created: 0, started: 0, stopped: 0, sharedReleased: 0 };
  const runtimes = [];
  const options = {
    sessionKey: 'W6-mcp', baseTools: base, resources, perSessionRuntimes: registry,
    mcpServers: {}, maxPerSessionInstances: 1,
    mcpProvider: {
      async acquireSharedRuntime() { return { tools: [], release: async () => { counters.sharedReleased++; } }; },
      getPerSessionServerSpecs() {
        return [{ id: 'fixture', transport: 'stdio', command: 'never-spawned', perSession: true }];
      },
    },
    createRuntime() {
      counters.created++;
      const runtime = {
        async start() { counters.started++; return [{ serverId: 'fixture', status: 'ready' }]; },
        async stop() { counters.stopped++; },
        async listAllTools() { return []; },
        getServerInfo() { return { transport: 'stdio' }; },
        async callTool() { assert.fail('assembly must not execute tools'); },
      };
      runtimes.push(runtime);
      return runtime;
    },
    ...overrides,
  };
  return { options, resources, registry, base, counters, runtimes,
    async cleanup() {
      await resources.release().catch(() => {});
      await registry.dispose().catch(() => {});
      for (const runtime of runtimes) await runtime.stop();
      base.dispose();
    },
  };
}

test('W6 sequential MCP capacity refuses a second runtime before construction', async () => {
  const f = fixture({ strictPreparation: { serverIds: ['fixture'], onReady() {} } });
  const first = f.options.createRuntime;
  f.options.createRuntime = () => ({ ...first(), async discoverTools() {
    return { servers: [{ serverId: 'fixture', status: 'ready', tools: [] }] };
  } });
  try {
    const tools = await new SessionMcpRuntimeBundle(f.options).compose();
    assert.equal(f.registry.size, 1);
    await assert.rejects(new SessionMcpRuntimeBundle({ ...f.options, sessionKey: 'second' }).compose(), /capacity exceeded/);
    assert.equal(f.counters.created, 1);
    await f.resources.release();
    assert.equal(f.registry.size, 0);
    assert.equal(f.counters.stopped, 1);
    tools.dispose();
  } finally { await f.cleanup(); }
});

test('W6 concurrent MCP preparations reserve capacity before awaiting preparation', async () => {
  const acquired = gate(), release = gate();
  let preparations = 0;
  const f = fixture({
    sessionStorageRoot: '/virtual/W6',
    async prepareSubprocess(request) {
      preparations++; acquired.open();
      await release.promise;
      return request;
    },
  });
  const secondResources = new GatewaySessionResourceLeaseBundle();
  const pending = [
    new SessionMcpRuntimeBundle(f.options).compose(),
    new SessionMcpRuntimeBundle({ ...f.options, sessionKey: 'second', resources: secondResources }).compose(),
  ];
  const settled = Promise.allSettled(pending);
  try {
    await acquired.promise;
    release.open();
    const results = await settled;
    for (const result of results) if (result.status === 'fulfilled') result.value.dispose();
    assert.equal(f.counters.started, 1, 'capacity=1 must not start two concurrently admitted runtimes');
  } finally {
    release.open();
    await Promise.allSettled(pending);
    await secondResources.release().catch(() => {});
    await f.cleanup();
  }
});

test('W6 registration refusal releases the constructed MCP runtime', async () => {
  const entered = gate(), release = gate();
  const f = fixture({ sessionStorageRoot: '/virtual/W6', async prepareSubprocess(request) {
    entered.open();
    await release.promise;
    return request;
  } });
  const pending = new SessionMcpRuntimeBundle(f.options).compose();
  try {
    await entered.promise;
    await f.registry.dispose();
    release.open();
    await assert.rejects(pending, /registry is disposed/);
    assert.equal(f.counters.created, 1);
    assert.equal(f.counters.started, 0);
    assert.equal(f.counters.stopped, 1, 'unregistered constructed runtime must be released by its assembly owner');
  } finally { release.open(); await pending.catch(() => {}); await f.cleanup(); }
});

test('W6 shared lease admission failure preserves its cleanup rejection', async () => {
  const entered = gate(), release = gate();
  const cleanup = new Error('shared lease release failed');
  let releases = 0;
  const f = fixture({
    mcpProvider: { async acquireSharedRuntime() {
      entered.open();
      await release.promise;
      return { tools: [], async release() { releases++; throw cleanup; } };
    } },
  });
  const pending = new SessionMcpRuntimeBundle(f.options).compose();
  try {
    await entered.promise;
    await f.resources.release();
    release.open();
    await assert.rejects(pending, error => {
      assert.ok(error instanceof AggregateError, 'caller must receive both acquisition and cleanup failures');
      assert.match(error.errors[0].message, /resources are releasing/);
      assert.equal(error.errors[1], cleanup);
      return true;
    });
  } finally {
    release.open();
    await pending.catch(() => {});
    assert.equal(releases, 1);
    await f.cleanup();
  }
});

test('W6 registered runtime admission failure preserves its failed stop ownership', async () => {
  const entered = gate(), release = gate();
  const cleanup = new Error('registered runtime stop failed');
  const f = fixture({ sessionStorageRoot: '/virtual/W6', async prepareSubprocess(request) {
    entered.open();
    await release.promise;
    return request;
  } });
  const create = f.options.createRuntime;
  f.options.createRuntime = () => {
    const runtime = create();
    runtime.stop = async () => { f.counters.stopped++; throw cleanup; };
    return runtime;
  };
  const pending = new SessionMcpRuntimeBundle(f.options).compose();
  try {
    await entered.promise;
    await f.resources.release();
    release.open();
    await assert.rejects(pending, error => {
      assert.ok(error instanceof AggregateError, 'failed stop must accompany resource admission failure');
      assert.equal(error.errors[1], cleanup);
      return true;
    });
  } finally {
    release.open();
    await pending.catch(() => {});
    assert.equal(f.registry.size, 1, 'original registry retains failed stop ownership');
    await f.resources.release();
    await f.registry.dispose().catch(() => {});
    f.base.dispose();
  }
});

