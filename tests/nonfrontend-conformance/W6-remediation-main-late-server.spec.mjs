import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer, connect } from 'node:net';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

const transpile = path => ts.transpileModule(readFileSync(path, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText.replace(/^#![^\n]*\n/, '').replace(/^import .*?;\n/gms, '');
const source = transpile('src/cli/pilotdeck.ts').replace('await installGlobalProxy();', '').replace(/main\(\)\.catch\([\s\S]*$/, '');
const bootstrap = transpile('src/cli/PilotDeckServerBootstrapBundle.ts').replace('export class ', 'class ');
const deferred = () => { let release; const promise = new Promise(resolve => { release = resolve; }); return { promise, release }; };

for (const scene of ['cancel', 'cancel-close-failure', 'bind-error', 'bind-false', 'bind-close-failure', 'setter-error', 'bind-abort']) {
  test(`original main late server ${scene} closes native listener before dependent rollback`, async t => {
    const listener = createServer(socket => socket.end());
    await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
    const port = listener.address().port;
    t.after(() => new Promise(resolve => listener.close(() => resolve())));
    const entered = deferred(), returned = deferred(), closeEntered = deferred(), closeRelease = deferred();
    const primary = scene === 'bind-false' ? false : new Error('original host binding failure');
    const cleanup = new Error('original server close failure');
    const events = []; const config = { modules: {}, model: {}, agent: {} };
    const host = Object.assign(new EventEmitter(), { env: {}, argv: [], cwd: () => '/controlled-project' });
    let abortReason; let settled = false;
    const main = runInNewContext(`${bootstrap}\n${source}\n;main`, {
      process: host, AbortController, resolve: x => x, console: { log() {}, warn() {}, error() {} }, logCaughtError() {},
      loadPilotConfig: () => ({ config }), resolvePilotHome: () => '/controlled-home',
      RuntimeEntityStore: class {}, RuntimeObservation: class {},
      createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
      createTelemetryCollector: () => ({ async shutdown() { events.push('telemetry'); } }),
      ProjectAutomationBundle: class { getInitialGatewayOptions() { return {}; } attach() {} async start() {} async stop() { events.push('automation'); } },
      createLocalGateway: () => ({ gateway: { setPrepareWeixinLogin() { if (scene === 'setter-error') throw primary; } },
        ready: Promise.resolve(), getPublicApprovals: () => ({}),
        configStore: { subscribe() { return () => events.push('unsubscribe'); } },
        bindServer() { events.push('bind'); if (scene === 'bind-abort') { host.emit('SIGTERM'); return; } throw primary; }, async dispose() { events.push('gateway'); },
      }),
      async startLocalKnowledgeRuntime(_binding, options) { options.signal.addEventListener('abort', () => { abortReason = options.signal.reason; }); return { async stop() { events.push('knowledge'); } }; },
      ChannelAdapterBundle: class { async createStartupAdapters() { return {}; } },
      async startPilotDeckServer() {
        entered.release(); await returned.promise;
        return { async close() {
          events.push('server-close'); closeEntered.release(); await closeRelease.promise;
          await new Promise(resolve => listener.close(resolve)); events.push('server-closed');
          if (scene.includes('close-failure')) throw cleanup;
        } };
      },
    });
    const result = main(['server']).then(value => { settled = true; return { value }; }, error => { settled = true; return { error }; });
    t.after(async () => { returned.release(); closeRelease.release(); await result; });
    await entered.promise;
    if (scene.startsWith('cancel')) host.emit('SIGTERM');
    returned.release();
    // Observe both branches so the original leak fails without leaving a hanging test.
    await Promise.race([closeEntered.promise, result]);
    try {
      assert.ok(events.includes('server-close'), 'newly returned server must be inventoried before binding/commit');
      assert.equal(settled, false);
      assert.ok(!events.includes('automation') && !events.includes('gateway') && !events.includes('knowledge'));
      await new Promise((resolve, reject) => { const socket = connect({ host: '127.0.0.1', port }); socket.once('connect', () => { socket.destroy(); resolve(); }); socket.once('error', reject); });
    } finally { closeRelease.release(); }
    const outcome = await result;
    const expected = scene.startsWith('cancel') || scene === 'bind-abort' ? abortReason : primary;
    if (scene.includes('close-failure')) {
      assert.equal(outcome.error?.name, 'AggregateError'); assert.equal(outcome.error.cause, expected);
      assert.deepEqual(Array.from(outcome.error.errors), [expected, cleanup]);
    } else assert.equal(outcome.error, expected);
    assert.ok(events.indexOf('server-closed') < events.indexOf('automation'));
    assert.equal(events.filter(x => x === 'server-close').length, 1);
    assert.deepEqual(events.slice(-3), ['gateway', 'knowledge', 'telemetry']);
    assert.equal(host.listenerCount('SIGINT'), 0); assert.equal(host.listenerCount('SIGTERM'), 0);
    await new Promise(resolve => { const socket = connect({ host: '127.0.0.1', port }); socket.once('error', error => { assert.equal(error.code, 'ECONNREFUSED'); resolve(); }); socket.once('connect', () => { socket.destroy(); assert.fail('listener still alive'); }); });
  });
}
