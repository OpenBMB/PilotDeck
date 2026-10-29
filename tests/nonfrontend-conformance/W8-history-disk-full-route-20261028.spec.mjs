import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {createModelRuntime} from '../../src/model/ModelRuntime.ts';
import {createAgentProjectSessionStorage} from '../../src/session/storage/ProjectSessionStorage.ts';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const listen = (server, port = 0) => new Promise((resolve, reject) => {
  server.once('error', reject); server.listen(port, '127.0.0.1', resolve);
});
const close = server => new Promise(resolve => server.close(resolve));
async function until(check, description) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {if (await check()) return; await delay(30);}
  throw new Error(`Timed out: ${description}`);
}

test('W8 original disk subagent history failures survive full Web and Gateway routes', async () => {
  assert.match(process.version, /^v22\./);
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'history-disk-full-route'); fs.mkdirSync(root);
  const project = path.join(root, 'project'); fs.mkdirSync(project);
  const configPath = path.join(project, 'pilotdeck.json');
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'test/no-call'},
    model: {providers: {test: {protocol: 'openai', url: 'http://127.0.0.1:1/v1', apiKey: 'local-only', models: {'no-call': {}}}}},
    extension: {builtinPluginsEnabled: {funasr: false}}, memory: {enabled: false}, telemetry: {enabled: false},
    cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {}}));
  process.env.PILOTDECK_CONFIG_PATH = configPath;
  const sessionId = 'w8-history-parent', subagentId = 'w8-history-child', childSessionId = 'w8-child-session';
  const storage = createAgentProjectSessionStorage({projectRoot: project, pilotHome: process.env.PILOT_HOME, sessionId});
  const sidechain = storage.createSidechainStorage({sessionId: childSessionId, subagentId});
  await storage.transcript.recordSubagentStarted(sessionId, 'parent-turn', {subagentId, subagentType: 'explore',
    prompt: 'Local disk history fixture', subagentSessionId: childSessionId,
    transcriptRelativePath: path.relative(path.dirname(storage.transcriptPath), sidechain.transcriptPath)});
  await sidechain.transcript.recordAcceptedInput(childSessionId, 'child-turn', [
    {role: 'user', content: [{type: 'text', text: 'Read disk history'}]},
  ]);
  await sidechain.transcript.recordDurableMessage(childSessionId, 'child-turn', {
    role: 'assistant', content: [{type: 'text', text: 'Original disk-backed child answer.'}],
  });
  await sidechain.dispose(); await storage.dispose();
  const diskFiles = [storage.transcriptPath, sidechain.transcriptPath].map(file => ({file, bytes: fs.readFileSync(file)}));
  const requests = [], timeline = [];
  let modelCalls = 0, child, ended, outcome, stdout = '', stderr = '', failure;
  const local = createLocalGateway({projectRoot: project, pilotHome: process.env.PILOT_HOME,
    sessionTitleProviderFactory: () => ({providerId: 'none', generate: async () => null}),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async () => {
      modelCalls++; throw new Error('History must not call a model');
    }})});
  const runtime = await startGatewayServer({gateway: local.gateway, host: '127.0.0.1', port: 0, token: 'w8-history-local-only'});
  const reservation = net.createServer(); await listen(reservation); const port = reservation.address().port; await close(reservation);
  const tokenPath = path.join(root, 'token'); fs.writeFileSync(tokenPath, runtime.token);
  const env = {...process.env, DATABASE_PATH: path.join(root, 'auth.db'), HOST: '127.0.0.1', SERVER_PORT: String(port),
    PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1', PILOTDECK_DISABLE_LOCAL_AUTH: '1',
    PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  const base = `http://127.0.0.1:${port}`;
  async function read(label, selectedSubagent = subagentId) {
    const response = await fetch(`${base}/api/sessions/${sessionId}/subagent/${selectedSubagent}/messages?` +
      new URLSearchParams({projectPath: project}), {signal: AbortSignal.timeout(6000)});
    const body = await response.json(); requests.push({label, status: response.status, body});
    return {response, body};
  }
  try {
    let published = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', value => {if (value?.type === 'pilotdeck:configuration-state') published = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    ended = new Promise(resolve => child.once('close', (code, signal) => {
      outcome = {code, signal}; timeline.push({type: 'web-close', ...outcome}); resolve(outcome);
    }));
    await until(async () => {
      assert.equal(child.exitCode, null, stderr);
      try {return published && (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok';}
      catch {return false;}
    }, 'full Web host ready');
    const normal = await read('original-disk-positive');
    assert.equal(normal.response.status, 200, JSON.stringify(normal.body));
    assert.equal(normal.body.total, 1); assert.equal(normal.body.hasMore, false);
    assert.match(JSON.stringify(normal.body.messages), /Original disk-backed child answer\./);
    const missing = await read('no-durable-child-reference', 'unrecorded-child');
    assert.equal(missing.response.status, 200); assert.deepEqual(missing.body, {messages: [], total: 0, hasMore: false});
    for (const [index, saved] of diskFiles.entries()) {
      fs.renameSync(saved.file, saved.file + '.held'); fs.mkdirSync(saved.file);
      try {
        const failed = await read(index === 0 ? 'parent-disk-EISDIR' : 'child-disk-EISDIR');
        assert.equal(failed.response.status, 500, JSON.stringify(failed.body));
        assert.equal(failed.body.error.code, 'subagent_history_read_failed');
        assert.match(failed.body.error.message, /EISDIR/);
        assert.equal(Object.hasOwn(failed.body, 'messages'), false);
        assert.equal(Object.hasOwn(failed.body, 'hasMore'), false);
      } finally {fs.rmdirSync(saved.file); fs.renameSync(saved.file + '.held', saved.file);}
      const recovered = await read(index === 0 ? 'parent-restored' : 'child-restored');
      assert.equal(recovered.response.status, 200, JSON.stringify(recovered.body));
      assert.deepEqual(recovered.body, normal.body);
    }
    for (const saved of diskFiles) assert(fs.readFileSync(saved.file).equals(saved.bytes));
    assert.equal(modelCalls, 0);
    child.kill('SIGTERM'); await until(() => outcome !== undefined, 'Web natural shutdown');
    assert.deepEqual(await ended, {code: 0, signal: null});
    const rebound = net.createServer(); await listen(rebound, port); await close(rebound); timeline.push({type: 'port-rebound', port});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await local.dispose();
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({runtime: process.version, requests, timeline,
      paths: diskFiles.map(saved => saved.file), diskBytesPreserved: diskFiles.every(saved => fs.existsSync(saved.file) &&
        fs.statSync(saved.file).isFile() && fs.readFileSync(saved.file).equals(saved.bytes)), modelCalls, outcome, failure: failure ?? null,
      scope: 'Original native disk storage writer/reader, createLocalGateway, actual RPC, full Web/auth/SQLite/mounted route. EISDIR parent and child only; no malformed/ENOENT diagnostics, alternate provider, installed or Windows claim.'}, null, 2));
  }
});
