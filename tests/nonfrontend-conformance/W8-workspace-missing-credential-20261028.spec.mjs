import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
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
  while (Date.now() < deadline) {if (await check()) return; await delay(30);}
  throw new Error(`Timed out: ${description}`);
}
function snapshot(directory) {
  return ['', ...fs.readdirSync(directory, {recursive: true}).sort()].map(relative => {
    const stat = fs.statSync(path.join(directory, relative));
    return {relative, inode: stat.ino, directory: stat.isDirectory(),
      bytes: stat.isFile() ? [...fs.readFileSync(path.join(directory, relative))] : null};
  });
}

test('W8 actual Web missing stored credential preserves existing workspace and refuses new writes', async () => {
  assert.match(process.version, /^v22\./);
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'workspace-missing-credential');
  fs.mkdirSync(root);
  const existing = path.join(root, 'existing-workspace'), absent = path.join(root, 'absent-workspace');
  fs.mkdirSync(path.join(existing, 'nested'), {recursive: true});
  fs.writeFileSync(path.join(existing, 'sentinel.bin'), Buffer.from([0, 1, 127, 128, 255]));
  fs.writeFileSync(path.join(existing, 'nested', 'keep.txt'), 'pre-existing user content\n');
  const before = snapshot(existing), requests = [], timeline = [];
  let cloneRequests = 0, modelRequests = 0, child, ended, outcome, failure, stdout = '', stderr = '';
  const trap = http.createServer((req, res) => {
    if (req.url.startsWith('/fixture.git')) cloneRequests++; else modelRequests++;
    res.writeHead(503); res.end();
  });
  await listen(trap);
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('No agent session allowed in workspace credential fixture');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-workspace-local-only'});
  const reservation = net.createServer(); await listen(reservation);
  const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  delete env.PILOTDECK_RUNTIME_CHECK_TEST_MODE;
  delete env.PILOTDECK_TEST_NODE_VERSION;
  const base = `http://127.0.0.1:${port}`, githubUrl = `http://127.0.0.1:${trap.address().port}/fixture.git`;
  try {
    let published = false;
    child = spawn(process.execPath, ['--import', 'tsx', 'server/index.js'], {
      cwd: fileURLToPath(new URL('../../ui', import.meta.url)), env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    child.on('message', message => {if (message?.type === 'pilotdeck:configuration-state') published = true;});
    child.stdout.on('data', bytes => {stdout += bytes;}); child.stderr.on('data', bytes => {stderr += bytes;});
    ended = new Promise(resolve => child.once('close', (code, signal) => {
      outcome = {code, signal}; timeline.push({type: 'web-close', ...outcome}); resolve(outcome);
    }));
    await until(async () => {
      assert.equal(child.exitCode, null, stderr);
      try {return published && (await (await fetch(base + '/health', {signal: AbortSignal.timeout(300)})).json()).status === 'ok';}
      catch {return false;}
    }, 'original Web host ready with configuration IPC');
    for (const target of [existing, absent]) {
      const post = await fetch(base + '/api/projects/create-workspace', {method: 'POST',
        headers: {'content-type': 'application/json'}, signal: AbortSignal.timeout(3000),
        body: JSON.stringify({workspaceType: 'new', path: target, githubUrl, githubTokenId: 999999999})});
      const body = await post.json();
      requests.push({method: 'POST', target, status: post.status, body});
      assert.equal(post.status, 404); assert.deepEqual(body, {error: 'GitHub token not found'});
      assert.deepEqual(snapshot(existing), before); assert.equal(fs.existsSync(absent), false);
      const query = new URLSearchParams({path: target, githubUrl, githubTokenId: '999999999'});
      const sse = await fetch(base + '/api/projects/clone-progress?' + query, {signal: AbortSignal.timeout(3000)});
      const text = await sse.text();
      requests.push({method: 'GET SSE', target, status: sse.status, text, ended: true});
      assert.equal(sse.status, 200); assert.match(sse.headers.get('content-type'), /^text\/event-stream/);
      assert.equal(text, 'data: {"type":"error","message":"GitHub token not found"}\n\n');
      assert.deepEqual(snapshot(existing), before); assert.equal(fs.existsSync(absent), false);
    }
    assert.equal(cloneRequests, 0); assert.equal(modelRequests, 0);
    timeline.push({type: 'four-route-requests-complete', cloneRequests, modelRequests});
    child.kill('SIGTERM'); await until(() => outcome !== undefined, 'Web exits after rejected workspace requests');
    assert.deepEqual(await ended, {code: 0, signal: null});
    const rebound = net.createServer(); await listen(rebound, port); await close(rebound);
    timeline.push({type: 'port-rebound', port});
    assert.deepEqual(snapshot(existing), before); assert.equal(fs.existsSync(absent), false);
  } catch (error) {failure = error.stack; throw error;}
  finally {
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await gateway.disposeAsync(); await close(trap);
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({runtime: process.version, requests, timeline,
      before, after: snapshot(existing), absentExists: fs.existsSync(absent), cloneRequests, modelRequests, outcome,
      failure: failure ?? null, scope: 'Original full Web/auth/database/mounted routes; missing credential only. No successful Git clone, installed application or arbitrary filesystem-failure claim.'}, null, 2));
  }
});
