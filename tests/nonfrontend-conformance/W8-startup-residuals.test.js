// @vitest-environment node
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { expect, it, vi } from 'vitest';
import express from '../../ui/node_modules/express/index.js';
vi.mock('../../ui/server/pilotdeck-bridge.js', () => ({ getPilotDeckGateway: vi.fn() }));
vi.mock('../../ui/server/database/db.js', () => ({ applyCustomSessionNames: rows => rows }));
vi.mock('../../ui/server/projects.js', () => ({ registeredProjectDirectory: vi.fn() }));
import { createRuntimeSupervisor } from '../../ui/server/webRuntimeSupervisor.js';
import { createModuleRuntimeRouter } from '../../ui/server/routes/modules.js';

const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};
const tick = () => new Promise(resolve => setImmediate(resolve));
const child = () => Object.assign(new EventEmitter(), {
  [Symbol.for('pilotdeck.processScope')]: true, exitCode: null, connected: true, send: vi.fn(),
});

it('releases the server before SOP after partial Web startup fails', async () => {
  const sop = child();
  const server = child();
  const stopped = deferred();
  const events = [];
  const exits = [];
  let spawned = 0;
  const supervisor = createRuntimeSupervisor({
    mode: 'dev', env: {}, processLike: new EventEmitter(), localSopConfig: () => ({}),
    spawnImpl: () => {
      spawned += 1;
      if (spawned === 1) return sop;
      if (spawned === 2) return server;
      throw new Error('fixture client spawn failed');
    },
    stopProcessTreeImpl: async process => {
      if (process === server) {
        events.push('server:start');
        await stopped.promise;
        events.push('server:done');
      } else events.push('sop:stop');
    },
    exists: () => false, log: () => {}, error: () => {}, exit: code => exits.push(code),
  });
  supervisor.run();
  sop.emit('message', { type: 'pilotdeck:sop-ready', publishToken: 'fixture' });
  const cleanup = supervisor.stop('SIGTERM');
  try {
    await tick();
    expect(events).toEqual(['server:start']);
    expect(exits).toEqual([]);
  } finally {
    stopped.resolve();
    await cleanup;
  }
  expect(events).toEqual(['server:start', 'server:done', 'sop:stop']);
  expect(supervisor.children.size).toBe(0);
  expect(exits).toEqual([1]);
});

it('attempts older Web resources after a cleanup failure and retains the failed record', async () => {
  const sop = child();
  const server = child();
  const failure = new Error('fixture cleanup unconfirmed');
  const events = [];
  let spawned = 0;
  const supervisor = createRuntimeSupervisor({
    mode: 'start-built', env: {}, processLike: new EventEmitter(), localSopConfig: () => ({}),
    spawnImpl: () => ++spawned === 1 ? sop : server,
    stopProcessTreeImpl: async process => {
      events.push(process === server ? 'server' : 'sop');
      if (process === server) throw failure;
    },
    log: () => {}, error: () => {}, exit: vi.fn(),
  });
  supervisor.run();
  sop.emit('message', { type: 'pilotdeck:sop-ready' });
  await expect(supervisor.stop('SIGTERM')).rejects.toBe(failure);
  expect(events).toEqual(['server', 'sop']);
  expect([...supervisor.children.keys()]).toEqual(['server']);
});

const main = readFileSync(new URL('../../apps/desktop/src/main.ts', import.meta.url), 'utf8');
const runtimeSource = main.slice(main.indexOf('class RuntimeManager {'), main.indexOf('async function ensureRuntime()'));
for (const scenario of ['stop', 'configuration-invalid', 'retry-retiring', 'ready']) {
  it(`desktop readiness respects ${scenario}`, async () => {
    const readiness = deferred();
    const cleanup = deferred();
    const publish = vi.fn();
    const gateway = child();
    const context = vm.createContext({
      path, os: { EOL: '\n' }, app: { getPath: () => '/tmp', setAppLogsPath: () => {} },
      publishRuntimeStatus: publish, logDesktopCatch: () => {},
      waitForPortOrProcessExit: () => readiness.promise, killProcessTree: () => cleanup.promise,
    });
    vm.runInContext(ts.transpileModule(runtimeSource + '\nglobalThis.RuntimeManager = RuntimeManager;', {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText, context);
    const manager = new context.RuntimeManager('/tmp', process.execPath);
    Object.assign(manager, { commonEnv: {}, pilotHome: '/tmp', gatewayPort: 18789,
      configurationState: { state: 'ready' }, gatewayCommand: () => [], log: () => {},
      spawnRuntime: () => { manager.processes.push({ name: 'gateway', child: gateway }); return gateway; },
    });
    const launch = manager.launchGateway();
    let stop;
    if (scenario === 'stop') stop = manager.stop();
    if (scenario === 'configuration-invalid') {
      manager.configurationState = { state: 'invalid' };
      stop = manager.stopGateway();
    }
    if (scenario === 'retry-retiring') stop = manager.stopGateway();
    try {
      readiness.resolve();
      await launch;
      const ready = publish.mock.calls.filter(([status]) => status.phase === 'ready');
      expect(ready).toHaveLength(scenario === 'ready' ? 1 : 0);
      if (scenario === 'ready') expect(manager.gatewayState.state).toBe('ready');
    } finally {
      cleanup.resolve();
      await stop;
    }
  });
}

it.each([
  [201, false, true, 502], [202, false, true, 502], [201, true, false, 502],
  [429, false, true, 429], [201, true, true, 200],
])('propagates Knowledge HTTP %s / ok=%s / correlated=%s as %s', async (status, ok, correlated, expected) => {
  const upstream = express();
  upstream.use(express.json());
  upstream.get('/api/auth/me', (_req, res) => res.json({ id: 'actor', tenant_id: 'tenant' }));
  upstream.get('/api/enterprise/agents', (_req, res) => res.json([{ id: 'agent', tenant_id: 'tenant', is_overall: false }]));
  let calls = 0;
  upstream.post('/v2/module/call', (req, res) => {
    calls += 1;
    res.status(status).json({ kind: 'response', inReplyTo: correlated ? req.body.messageId : 'wrong',
      ok, error: { message: 'fixture upstream failure' }, payload: { result: ['fixture-result'] } });
  });
  const moduleServer = http.createServer(upstream);
  await new Promise(resolve => moduleServer.listen(0, '127.0.0.1', resolve));
  const endpoint = `http://127.0.0.1:${moduleServer.address().port}`;
  const previous = process.env.W8_RESIDUAL_COPY_TOKEN;
  process.env.W8_RESIDUAL_COPY_TOKEN = 'fixture-token';
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { id: 'local' }; next(); });
  app.use('/api/modules', createModuleRuntimeRouter({ loadConfig: () => ({
    modules: { knowledge: { enabled: true, endpoint, methods: ['list_bases'], tenantId: 'tenant', actorUserId: 'actor', agentId: 'agent' } },
    webui: { staffdeckCopy: { enabled: true, contract: 'staffdeck.enterprise-copy/v1', methods: ['list_agents'],
      endpoint, pilotDeckUserId: 'local', tenantId: 'tenant', actorUserId: 'actor', targetAgentId: 'agent', userTokenEnv: 'W8_RESIDUAL_COPY_TOKEN' } },
  }) }));
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/modules/knowledge/call`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ operation: 'list_bases', input: {} }),
    });
    const body = await response.json();
    expect(calls).toBe(1);
    expect(response.status).toBe(expected);
    if (expected === 200) expect(body.result).toEqual(['fixture-result']);
    else expect(body.error.message).toBe('fixture upstream failure');
  } finally {
    if (previous === undefined) delete process.env.W8_RESIDUAL_COPY_TOKEN;
    else process.env.W8_RESIDUAL_COPY_TOKEN = previous;
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => moduleServer.close(resolve));
  }
});
