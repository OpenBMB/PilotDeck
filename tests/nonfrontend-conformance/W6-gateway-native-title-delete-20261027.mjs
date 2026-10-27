import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { parseEnv } from 'node:util';
import test from 'node:test';

const candidate = process.env.W6_CANDIDATE_ROOT, root = process.env.W6_ARTIFACT_ROOT;
const load = file => import(pathToFileURL(path.join(candidate, 'dist/src', file)));
const requireCandidate = createRequire(path.join(candidate, 'package.json'));
const { createLocalGateway } = await load('cli/createLocalGateway.js');
const { createProjectId } = await load('pilot/index.js');
const { recordPluginDeletionParticipantStage, resolvePluginDeletionParticipantDatabase } = await load('cli/PluginDeletionParticipant.js');
const { createAgentProjectSessionStorage } = await load('session/storage/ProjectSessionStorage.js');
const identities = requireCandidate('./ui/server/utils/processIdentity.cjs');
const live = process.env.W6_LIVE_PROVIDER === '1';
const tick = () => new Promise(done => setImmediate(done));
async function until(check, label) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) { const value = check(); if (value) return value; await new Promise(done => setTimeout(done, 10)); }
  throw new Error('Timed out: ' + label);
}
function reasonValue(reason) {
  return typeof reason === 'string' ? { type: 'string', value: reason }
    : { type: reason?.constructor?.name ?? typeof reason, name: reason?.name, message: reason?.message };
}

test('public Gateway deletion closes actual native Session and bound auxiliary ModelInvokerPort', { timeout: 45000 }, async () => {
  const home = path.join(root, 'pilot'), projectKey = path.join(root, 'project');
  const pluginPath = path.join(home, 'plugins', 'held'), managedRoot = path.dirname(pluginPath);
  await fs.mkdir(projectKey, { recursive: true }); await fs.mkdir(pluginPath, { recursive: true });
  await fs.writeFile(path.join(pluginPath, 'manifest.json'), JSON.stringify({ name: 'held', version: '1' }));
  await fs.writeFile(path.join(home, 'plugins.json'), JSON.stringify({ held: { enabled: true } }));
  const registered = path.join(home, 'projects', createProjectId(projectKey)); await fs.mkdir(registered, { recursive: true });
  await fs.writeFile(path.join(registered, '.cwd'), projectKey);
  const observations = { liveProvider: live, events: [], requests: [], aborts: [] };
  const responses = new Set(), sockets = new Set();
  let server, local, running, closing, originalDispatcher, setGlobalDispatcher, sends = 0;
  const config = { schemaVersion: 1, agent: { model: 'test/held', interactionProfile: 'headless' },
    modules: { skills: { enabled: false } }, extension: { builtinPluginsEnabled: { funasr: false } },
    router: { enabled: false, zeroUsageRetry: { enabled: false }, stats: { enabled: false } },
    memory: { enabled: false }, cron: { enabled: false }, telemetry: { enabled: false }, model: { providers: {} } };
  const env = { PILOT_HOME: home, PILOTDECK_CONFIG_PATH: path.join(projectKey, 'pilotdeck.yaml'),
    PILOTDECK_TELEMETRY_DISABLED: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1' };
  if (live) {
    const { parse } = requireCandidate('yaml');
    const authorized = parseEnv(await fs.readFile('/Users/a1/Desktop/.env_test', 'utf8'));
    const key = (authorized.PILOTDECK_MODEL_API_KEY ?? authorized.OPENAI_API_KEY)?.trim(); assert(key);
    const original = parse(await fs.readFile('/Users/a1/.pilotdeck/pilotdeck.yaml', 'utf8')).model?.providers?.provider2;
    const model = 'claude-sonnet-5'; assert(original?.models?.[model]); assert.equal(original.protocol, 'anthropic'); assert.equal(original.apiKey === key, true);
    config.agent.model = `test/${model}`;
    config.model.providers.test = { protocol: original.protocol, url: original.url, apiKey: '${W6_MODEL_API_KEY}',
      timeoutMs: 20000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { [model]: original.models[model] } };
    env.W6_MODEL_API_KEY = key;
    const undici = requireCandidate('undici'); originalDispatcher = undici.getGlobalDispatcher(); setGlobalDispatcher = undici.setGlobalDispatcher;
    class TwoSendDispatcher extends undici.Dispatcher {
      dispatch(options, handler) {
        assert(sends < 2, 'two requests maximum: native main and auxiliary title, no retries');
        assert.equal(options.method, 'POST'); sends++;
        observations.requests.push({ index: sends, at: new Date().toISOString() });
        return originalDispatcher.dispatch(options, handler);
      }
    }
    setGlobalDispatcher(new TwoSendDispatcher());
  } else {
    server = createServer(async (request, response) => {
      const chunks = []; for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString()); sends++;
      observations.requests.push({ index: sends, stream: body.stream, title: JSON.stringify(body.messages).includes('Generate a concise title'), at: new Date().toISOString() });
      responses.add(response); response.once('close', () => responses.delete(response));
      if (sends > 2) { response.writeHead(429); response.end(); }
    });
    server.on('connection', socket => { sockets.add(socket); socket.once('close', () => sockets.delete(socket)); });
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    config.model.providers.test = { protocol: 'openai', url: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'local-only',
      timeoutMs: 20000, retry: { requestMaxRetries: 0, streamMaxRetries: 0 }, models: { held: {} } };
  }
  await fs.writeFile(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
  const sessionKey = 'web:native-title', binding = { operationId: 'native-title-close', pluginName: 'held', pluginPath, managedRoot };
  const caller = { scope: {} };
  try {
    local = createLocalGateway({ projectRoot: projectKey, fallbackProjectRoot: projectKey, pilotHome: home, env, builtinPlugins: [] });
    await local.ready;
    const runtime = local.registry.resolve(projectKey);
    running = (async () => {
      for await (const event of local.gateway.submitTurn({ sessionKey, channelKey: 'web', projectKey, workspaceCwd: projectKey,
        message: 'Inspect this native session cancellation.', runId: 'native-title-run', mode: 'default', runMode: 'agent', canPrompt: false })) {
        observations.events.push({ type: event.type, code: event.code });
      }
    })();
    await until(() => sends === 2, 'native main and title provider dispatch');
    if (!live) assert.equal(observations.requests.filter(request => request.title).length, 1);
    // Observe existing owners only; do not replace their cancellation or cleanup.
    const router = local.gateway.router, handle = router.agents.get(sessionKey);
    assert(handle); assert.equal(handle.inFlight, 1);
    const session = handle.session, runner = session.options.turnRunner, pending = runner.pendingSessionTitle;
    assert(pending && !pending.completed);
    for (const [owner, signal] of [['session', session.state.abortController.signal], ['title', pending.controller.signal]]) {
      assert.equal(signal.aborted, false);
      signal.addEventListener('abort', () => observations.aborts.push({ owner, at: new Date().toISOString(), reason: reasonValue(signal.reason) }), { once: true });
    }
    assert(runtime.sessionLeases > 0); observations.leasesBefore = runtime.sessionLeases;
    const databasePath = resolvePluginDeletionParticipantDatabase(); await fs.mkdir(path.dirname(databasePath), { recursive: true });
    const database = new DatabaseSync(databasePath); database.exec('CREATE TABLE owner(id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    database.prepare('INSERT INTO owner VALUES(1,?)').run(JSON.stringify({ token: 'original-web', state: 'active', identity: identities.getProcessIdentity(process.pid) })); database.close();
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'prepared');
    observations.deletionStartedAt = new Date().toISOString();
    closing = local.gateway.beginPluginDeletion({ version: 1, ...binding }, caller);
    const permit = await closing;
    observations.permit = permit;
    observations.titleCompletedAfterClose = pending.completed;
    observations.titleErrorsAfterClose = runner.sessionTitleErrors.map(error => ({
      ...reasonValue(error), domException: error instanceof DOMException,
      sameAsTitleReason: Object.is(error, pending.controller.signal.reason),
      aggregate: error instanceof AggregateError,
      ...(error?.cause !== undefined ? { cause: reasonValue(error.cause) } : {}),
    }));
    assert.equal(permit.status, 'permitted'); await running;
    assert.deepEqual(observations.aborts.map(row => row.reason), [{ type: 'string', value: 'session_closed' }, { type: 'string', value: 'session_closed' }]);
    assert.equal(handle.state, 'disposed'); assert.equal(runtime.sessionLeases, 0); assert(pending.completed);
    assert.equal(runner.sessionTitleErrors.length, 0); assert.equal(sends, 2);
    assert(observations.events.some(event => event.type === 'input_accepted'));
    assert.throws(() => local.registry.resolve(projectKey), /fenced/);
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'stopped');
    recordPluginDeletionParticipantStage(databasePath, 'original-web', binding, 'cancelled');
    const finish = await local.gateway.finishPluginDeletion({ version: 1, operationId: binding.operationId, permitId: permit.permitId, outcome: 'cancelled' }, caller);
    assert.equal(finish.status, 'released');
    observations.handleState = handle.state; observations.titleSettled = pending.completed;
    observations.titleErrors = runner.sessionTitleErrors.length; observations.leasesAfter = runtime.sessionLeases; observations.finish = finish;
    const cold = createAgentProjectSessionStorage({ projectRoot: projectKey, pilotHome: home, sessionId: sessionKey });
    try {
      const restored = await cold.restore(), facts = restored.entries.filter(entry => entry.type === 'model_invocation_settled');
      const auxiliary = facts.filter(entry => entry.invocationId.startsWith('auxiliary-'));
      assert.equal(auxiliary.length, 1); assert.equal(new Set(facts.map(entry => entry.invocationId)).size, facts.length);
      observations.settlements = facts.map(entry => ({ invocationId: entry.invocationId, attempts: entry.accounting.attempts.length }));
      assert(auxiliary[0].accounting.attempts.length > 0);
    } finally { await cold.dispose(); }
    await local.gateway.prepareSession({ sessionKey: 'web:after-native-close', projectKey, channelKey: 'web' });
    observations.readmission = true;
    await local.dispose(); local = undefined;
    observations.status = 'PASS'; observations.sends = sends; observations.retries = 0;
    observations.fullNativeSessionAssembly = true; observations.nativeBoundAuxiliaryModelPort = true;
    observations.controlledLoop = false; observations.modelFactoryOverride = false; observations.providerFactoryOverride = false;
    observations.transportResponseOverride = false; observations.localControlledHttpPeer = !live; observations.electronHost = false;
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2) + '\n');
  } catch (error) {
    observations.status = 'FAILED'; observations.sends = sends;
    observations.failure = { name: error?.name, code: error?.code, ...(live ? {} : { message: error?.message }) };
    await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2) + '\n');
    if (live) throw new Error('Native live provider scenario failed; inspect redacted observations');
    throw error;
  } finally {
    try { await local?.gateway.closeSession({ sessionKey }); } catch {}
    try { await running; } catch {}
    try { await local?.dispose(); } catch {}
    if (originalDispatcher) setGlobalDispatcher(originalDispatcher);
    for (const response of responses) response.destroy(); for (const socket of sockets) socket.destroy();
    if (server) await new Promise(done => server.close(done));
    await tick();
  }
});
