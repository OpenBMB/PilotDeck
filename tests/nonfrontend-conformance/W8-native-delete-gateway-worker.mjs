import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { WebSocketServer } from 'ws';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { GatewayWsConnection } from '../../src/gateway/server/GatewayWsConnection.ts';
import { ChainModel } from '../sdk/E-phase2-chain-fixture.ts';

const root = process.env.W8_NATIVE_SCENE;
const mode = process.argv[2];
const project = path.join(root, 'project');
const gatewayHome = mode === 'root-mismatch' ? path.join(root, 'foreign-home') : process.env.PILOT_HOME;
fs.mkdirSync(gatewayHome, { recursive: true });
fs.copyFileSync(path.join(project, 'pilotdeck.yaml'), path.join(gatewayHome, 'pilotdeck.yaml'));
const model = new ChainModel(async function* () { assert.fail('No inference authorized'); });
const local = createLocalGateway({ projectRoot: project, pilotHome: gatewayHome,
  builtinPlugins: [], env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1', STAFFDECK_PROJECT_BINDING_ENABLED: 'false' },
  __testModelFactory: () => model });
let server, session, catalog, runtimeUse, releaseRuntime, disposed = 0;
const require = createRequire(import.meta.url);
const observations = { pid: process.pid, parent: process.ppid, events: [],
  loaded: { gateway: new URL('../../src/cli/createLocalGateway.ts', import.meta.url).pathname,
    authority: new URL('../../src/cli/PluginContributionAuthority.ts', import.meta.url).pathname,
    runtime: new URL('../../src/extension/plugins/runtime/PluginRuntime.ts', import.meta.url).pathname,
    tsx: require.resolve('tsx'), sqlite: require.resolve('better-sqlite3'), node: process.version, abi: process.versions.modules } };
function checkpoint(stage) {
  observations.events.push(stage);
  (observations.timeline ??= []).push({ stage, at: new Date().toISOString(), monotonicMs: performance.now() });
  fs.writeFileSync(path.join(root, 'gateway-checkpoints.json'), JSON.stringify({ ...observations,
    resources: process.getActiveResourcesInfo() }, null, 2));
}
async function release() {
  releaseRuntime?.();
  await Promise.all([session?.release(), catalog?.release(), runtimeUse]);
  session = catalog = undefined;
}
async function cleanup() {
  checkpoint('cleanup-start');
  observations.disposedBeforeCleanup = disposed;
  await release();
  checkpoint('leases-released');
  for (const socket of server?.clients ?? []) socket.terminate();
  if (server) await new Promise(resolve => server.close(resolve));
  checkpoint('wire-closed');
  try { await local.dispose(); }
  catch (error) {
    observations.cleanupError = error.message;
    observations.cleanupFailure = { stack: error.stack, code: error.code,
      cause: error.cause && { message: error.cause.message, stack: error.cause.stack, code: error.cause.code } };
    if (!['config-failure', 'stop-rejection', 'cancelled-rebuild-failure'].includes(mode)) throw error;
  }
  observations.disposed = disposed;
  checkpoint('dispose-settled');
  observations.modelRequests = model.requests.length;
  fs.writeFileSync(path.join(root, 'gateway-observations.json'), JSON.stringify(observations, null, 2));
}
try {
  await local.ready;
  const runtime = local.registry.resolve(project);
  await runtime.pluginRuntime.refresh();
  const loaded = runtime.pluginRuntime.snapshot().find(plugin => plugin.name === 'demo');
  assert.ok(loaded);
  const originalDispose = loaded.dispose;
  loaded.dispose = async () => { disposed++; await originalDispose?.call(loaded); };
  if (mode.startsWith('cancelled')) {
    const sdkPath = path.join(root, 'sdk-survivor');
    fs.mkdirSync(sdkPath, { recursive: true });
    fs.writeFileSync(path.join(sdkPath, 'plugin.json'), JSON.stringify({ name: 'survivor' }));
    // Configuration only: no session, chat, consumer or model request is created.
    await local.registry.setSdkSessionConfig('c5-config-only', { plugins: [{ type: 'local', path: sdkPath }] }, project);
    observations.sdkConfigured = true;
  }
  if (mode === 'held-success') {
    session = runtime.pluginRuntime.acquireSessionContributions();
    catalog = runtime.pluginRuntime.acquireCommandCatalog();
    runtimeUse = local.registry.withPublicModelRuntime(runtime, undefined, () => new Promise(resolve => { releaseRuntime = resolve; }));
  }
  server = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  server.on('connection', socket => {
    const requests = new Map();
    new GatewayWsConnection({ onMessage: handler => socket.on('message', data => {
      const frame = JSON.parse(data.toString());
      if (frame.type === 'request') requests.set(frame.id, frame.method);
      handler(data.toString());
    }),
      onClose: handler => socket.on('close', handler), sendText: text => {
        const frame = JSON.parse(text);
        if (mode === 'lost-finish-ack' && frame.type === 'response' && requests.get(frame.id) === 'finish_plugin_deletion') {
          observations.lostAck = true; socket.terminate(); return;
        }
        socket.send(text);
      },
      close: (code, reason) => socket.close(code, reason) }, {
      token: 'private-native-delete-split', serverVersion: 'source', gateway: {
        describeServer: () => local.gateway.describeServer(),
        async beginPluginDeletion(input, caller) {
          checkpoint('begin'); process.send({ event: 'begin' });
          if (mode === 'stale-participant') {
            const database = new DatabaseSync(path.join(process.env.HOME, '.pilotdeck/plugin-runtime-owner.sqlite'));
            try {
              const owner = JSON.parse(database.prepare('SELECT value FROM owner WHERE id=1').get().value);
              assert.equal(owner.deletion.stage, 'prepared');
              owner.deletion.version = 0;
              database.prepare('UPDATE owner SET value=? WHERE id=1').run(JSON.stringify(owner));
            } finally { database.close(); }
          }
          const result = await local.gateway.beginPluginDeletion(input, caller);
          if (mode === 'config-failure' && result.status === 'permitted') {
            fs.writeFileSync(path.join(process.env.PILOT_HOME, 'plugins.json'), '{broken');
          }
          if (mode === 'cancelled-rebuild-failure' && result.status === 'permitted') {
            fs.writeFileSync(path.join(root, 'sdk-survivor/plugin.json'), '{broken');
          }
          observations.begin = result.status; return result;
        },
        async finishPluginDeletion(input, caller) {
          observations.finishOutcome = input.outcome;
          const result = await local.gateway.finishPluginDeletion(input, caller);
          observations.finish = result.status;
          observations.finishReason = result.reason;
          if (result.status === 'released') observations.admissionRestored = Boolean(local.registry.resolve(project));
          else {
            assert.throws(() => local.registry.resolve(project), /deletion|fenced|unconfirmed/i);
            observations.admissionRefused = true;
          }
          process.send({ event: 'finish' });
          return result;
        },
      },
    });
  });
  await new Promise(resolve => server.once('listening', resolve));
  process.on('message', async message => {
    try {
      if (message.command === 'inspect') process.send({ event: 'inspect', disposed,
        begin: observations.begin, heldCommand: session?.contributions.commands.find(command => command.namespace === 'demo')?.content });
      if (message.command === 'release') { await release(); process.send({ event: 'released' }); }
      if (message.command === 'shutdown') { await cleanup(); process.send({ event: 'shutdown' }); process.disconnect(); checkpoint('ipc-disconnected'); }
    } catch (error) { console.error(error); process.exitCode = 1; process.disconnect(); }
  });
  process.send({ event: 'ready', port: server.address().port, pid: process.pid });
} catch (error) {
  console.error(error); process.exitCode = 1;
  await cleanup(); process.disconnect();
}
