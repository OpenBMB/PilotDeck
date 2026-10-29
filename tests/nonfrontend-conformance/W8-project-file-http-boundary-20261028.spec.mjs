import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {startGatewayServer} from '../../src/gateway/server/GatewayServer.ts';
import {InProcessGateway} from '../../src/gateway/client/InProcessGateway.ts';
import {SessionRouter} from '../../src/gateway/SessionRouter.ts';

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const listen = (server, port = 0) => new Promise((resolve, reject) => {
  server.once('error', reject); server.listen(port, '127.0.0.1', resolve);
});
const close = server => new Promise(resolve => server.close(resolve));
async function until(check, description) {
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {if (await check()) return; await delay(25);}
  throw new Error(`Timed out: ${description}`);
}

test('W8 full Web project file route rejects target and ancestor symlink escape', async () => {
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'project-file-http-boundary'); fs.mkdirSync(root);
  const project = path.join(root, 'project'), sibling = path.join(root, 'sibling'); fs.mkdirSync(project); fs.mkdirSync(sibling);
  const siblingFile = path.join(sibling, 'original.txt'); fs.writeFileSync(siblingFile, 'Original sibling value.');
  fs.writeFileSync(path.join(project, 'normal.txt'), 'before');
  fs.symlinkSync(siblingFile, path.join(project, 'outside-file'));
  fs.symlinkSync(sibling, path.join(project, 'outside-directory'));
  fs.symlinkSync(path.join(project, 'normal.txt'), path.join(project, 'inside-file'));
  fs.symlinkSync(path.join(sibling, 'missing.txt'), path.join(project, 'dangling-file'));
  const requests = [], violations = [], timeline = [];
  let child, ended, outcome, stdout = '', stderr = '', failure;
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('File fixture cannot create agent session');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-files-local-only'});
  const reservation = net.createServer(); await listen(reservation); const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token'); fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: 'http://127.0.0.1:1/v1', models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  const base = `http://127.0.0.1:${port}`;
  async function request(method, route, input) {
    const response = await fetch(base + route, {method, ...(input ? {headers: {'content-type': 'application/json'}, body: JSON.stringify(input)} : {}),
      signal: AbortSignal.timeout(5000)});
    const body = await response.json(); requests.push({method, route, input, status: response.status, body}); return {response, body};
  }
  try {
    let published = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', value => {if (value?.type === 'pilotdeck:configuration-state') published = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    ended = new Promise(resolve => child.once('close', (code, signal) => {outcome = {code, signal}; resolve(outcome);}));
    await until(async () => {
      assert.equal(child.exitCode, null, stderr);
      try {return published && (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok';}
      catch {return false;}
    }, 'full Web host ready');
    const registered = await request('POST', '/api/projects/create-workspace', {workspaceType: 'existing', path: project});
    assert.equal(registered.response.status, 200);
    const route = '/api/projects/' + encodeURIComponent(registered.body.project.name) + '/file';
    for (const filePath of ['normal.txt', 'inside-file', path.join(project, 'normal.txt')]) {
      const saved = await request('PUT', route, {filePath, content: 'Retained in-project answer.'});
      assert.equal(saved.response.status, 200, JSON.stringify(saved.body));
      assert.equal(fs.readFileSync(path.join(project, 'normal.txt'), 'utf8'), 'Retained in-project answer.');
    }
    const missing = await request('PUT', route, {filePath: 'missing-parent/new.txt', content: 'No implicit parent creation.'});
    assert.equal(missing.response.status, 404); assert.equal(fs.existsSync(path.join(project, 'missing-parent')), false);
    for (const filePath of ['outside-file', 'outside-directory/original.txt', 'outside-directory/new.txt', '../sibling/original.txt',
      path.join(sibling, 'original.txt'), 'dangling-file']) {
      const saved = await request('PUT', route, {filePath, content: 'Escaped write.'});
      const original = fs.readFileSync(siblingFile, 'utf8');
      const createdOutside = fs.existsSync(path.join(sibling, 'new.txt'));
      if (saved.response.status !== 403 || original !== 'Original sibling value.' || createdOutside || fs.existsSync(path.join(sibling, 'missing.txt'))) {
        violations.push({filePath, status: saved.response.status, siblingContent: original, createdOutside});
      }
      fs.writeFileSync(siblingFile, 'Original sibling value.');
      if (createdOutside) fs.unlinkSync(path.join(sibling, 'new.txt'));
    }
    assert.deepEqual(violations, [], 'Original full Web file route must preserve selected project boundary');
    child.kill('SIGTERM'); await until(() => outcome !== undefined, 'Web natural shutdown');
    assert.deepEqual(await ended, {code: 0, signal: null});
    const rebound = net.createServer(); await listen(rebound, port); await close(rebound); timeline.push({type: 'port-rebound', port});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await gateway.disposeAsync();
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({runtime: process.version, requests, violations, timeline, outcome,
      failure: failure ?? null, scope: 'Original full Web/auth/SQLite project registration and PUT file route, stable target/ancestor symlink escape with in-root positive controls. No concurrent symlink swap, other file methods, installed or Windows claim.'}, null, 2));
  }
});
