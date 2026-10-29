import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createLocalGateway} from '../../src/cli/createLocalGateway.ts';
import {createModelRuntime} from '../../src/model/ModelRuntime.ts';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const listen = (server, port = 0) => new Promise((resolve, reject) => {
  server.once('error', reject); server.listen(port, '127.0.0.1', resolve);
});
const close = server => new Promise(resolve => server.close(resolve));
async function until(check, name) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {if (await check()) return; await delay(30);}
  throw new Error(`Timed out: ${name}`);
}

test('W8 actual Agent and Git HTTP routes retain original factory assistant answer through Gateway', async () => {
  assert.match(process.version, /^v22\./);
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'agent-git-full-route'); fs.mkdirSync(root);
  const project = path.join(root, 'project'); fs.mkdirSync(project);
  const git = args => execFileSync('git', args, {cwd: project, encoding: 'utf8'}).trim();
  git(['init', '-q']); git(['config', 'user.name', 'W8 Local Fixture']); git(['config', 'user.email', 'w8@localhost']);
  fs.writeFileSync(path.join(project, 'sample.txt'), 'before\n'); git(['add', 'sample.txt']); git(['commit', '-qm', 'fixture baseline']);
  fs.writeFileSync(path.join(project, 'sample.txt'), 'after canonical answer\n');
  const requests = [], calls = [], timeline = [];
  let externalRequests = 0, child, ended, outcome, stdout = '', stderr = '', failure;
  const trap = http.createServer((_req, res) => {externalRequests++; res.writeHead(503); res.end();}); await listen(trap);
  const config = {schemaVersion: 1, agent: {model: 'test/test', maxContextTokens: 8192, maxOutputTokens: 1024},
    extension: {builtinPluginsEnabled: {funasr: false}}, memory: {enabled: false}, telemetry: {enabled: false},
    cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {},
    model: {providers: {test: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, apiKey: 'local-only',
      models: {test: {capabilities: {supportsStreaming: false, supportsToolUse: true, maxContextTokens: 8192, maxOutputTokens: 1024}}}}}}};
  const configPath = path.join(project, 'pilotdeck.json'); fs.writeFileSync(configPath, JSON.stringify(config));
  const beforeStatus = git(['status', '--porcelain']);
  process.env.PILOTDECK_CONFIG_PATH = configPath;
  const agentAnswer = 'Original canonical assistant answer retained.';
  const commitAnswer = 'fix(sample): retain canonical answer\n\nPreserve the original assistant response.';
  const local = createLocalGateway({projectRoot: project, pilotHome: process.env.PILOT_HOME,
    sessionTitleProviderFactory: () => ({providerId: 'none', generate: async () => null}),
    __testModelFactory: snapshot => createModelRuntime(snapshot.config.model, {fetch: async (_url, init) => {
      const input = JSON.parse(String(init.body));
      const commit = JSON.stringify(input.messages).includes('Generate a conventional commit message');
      requests.push({commit, input});
      return new Response(JSON.stringify({choices: [{message: {role: 'assistant', content: commit ? commitAnswer : agentAnswer}, finish_reason: 'stop'}],
        usage: {prompt_tokens: 10, completion_tokens: 5, total_tokens: 15}}), {headers: {'content-type': 'application/json'}});
    }})});
  const runtime = await startGatewayServer({gateway: local.gateway, host: '127.0.0.1', port: 0, token: 'w8-agent-git-local-only'});
  const reservation = net.createServer(); await listen(reservation); const port = reservation.address().port; await close(reservation);
  const tokenPath = path.join(root, 'token'); fs.writeFileSync(tokenPath, runtime.token);
  const env = {...process.env, DATABASE_PATH: path.join(root, 'auth.db'), HOST: '127.0.0.1', SERVER_PORT: String(port),
    PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1', PILOTDECK_DISABLE_LOCAL_AUTH: '1',
    PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  const base = `http://127.0.0.1:${port}`;
  async function post(route, body, headers = {}) {
    const response = await fetch(base + route, {method: 'POST', headers: {'content-type': 'application/json', ...headers},
      body: JSON.stringify(body), signal: AbortSignal.timeout(20000)});
    const data = await response.json(); calls.push({route, status: response.status, data});
    assert.equal(response.status, 200, JSON.stringify(data)); return data;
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
    const keyResponse = await post('/api/settings/api-keys', {keyName: 'w8-fixture-only'});
    calls.at(-1).data = {success: keyResponse.success, apiKey: {id: keyResponse.apiKey.id, keyName: keyResponse.apiKey.keyName}};
    const agent = await post('/api/agent', {projectPath: project, message: 'Return the original canonical assistant answer',
      provider: 'pilotdeck', stream: false, cleanup: false, sessionId: 'web:w8-full-agent'}, {'x-api-key': keyResponse.apiKey.apiKey});
    assert.equal(agent.success, true); assert.equal(agent.messages.length, 1);
    assert.deepEqual(agent.messages[0], {type: 'assistant', message: {content: [{type: 'text', text: agentAnswer}]}});
    assert.equal(agent.sessionId, 'web:w8-full-agent');
    const registered = await post('/api/projects/create-workspace', {workspaceType: 'existing', path: project});
    const generated = await post('/api/git/generate-commit-message', {project: registered.project.name, files: ['sample.txt'], provider: 'pilotdeck'});
    assert.deepEqual(generated, {message: commitAnswer});
    assert.equal(requests.length, 2); assert.deepEqual(requests.map(row => row.commit), [false, true]);
    const commitPrompt = JSON.stringify(requests[1].input.messages);
    assert(commitPrompt.includes('sample.txt')); assert(commitPrompt.includes('after canonical answer'));
    assert.equal(git(['status', '--porcelain']), beforeStatus); assert.equal(git(['rev-list', '--count', 'HEAD']), '1');
    assert.equal(externalRequests, 0);
    child.kill('SIGTERM'); await until(() => outcome !== undefined, 'Web natural shutdown');
    assert.deepEqual(await ended, {code: 0, signal: null});
    const rebound = net.createServer(); await listen(rebound, port); await close(rebound); timeline.push({type: 'port-rebound', port});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await local.dispose(); await close(trap);
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({runtime: process.version, calls, requests, timeline,
      beforeStatus, afterStatus: git(['status', '--porcelain']), commits: git(['rev-list', '--count', 'HEAD']), externalRequests,
      outcome, failure: failure ?? null, scope: 'Full Web/auth/SQLite/Agent/Git routes, actual local Git diff, actual Gateway RPC and original createLocalGateway/AgentLoop. Controlled local model fetch; no external provider, push, branch or PR.'}, null, 2));
  }
});
