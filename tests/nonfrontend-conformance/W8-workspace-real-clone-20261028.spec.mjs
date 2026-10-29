import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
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
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {if (await check()) return; await delay(20);}
  throw new Error(`Timed out: ${description}`);
}

test('W8 real Git clone routes preserve request-owned cleanup and held destination conflict', async () => {
  assert.match(process.version, /^v22\./);
  const root = path.join(process.env.W8_ARTIFACT_ROOT, 'workspace-real-clone'); fs.mkdirSync(root);
  const source = path.join(root, 'source'), bare = path.join(root, 'bare.git'); fs.mkdirSync(source);
  const git = (cwd, args) => execFileSync('git', args, {cwd, encoding: 'utf8', env: {...process.env, GIT_CONFIG_NOSYSTEM: '1'}}).trim();
  git(source, ['init', '-q']); git(source, ['config', 'user.name', 'W8 Local Fixture']); git(source, ['config', 'user.email', 'w8@localhost']);
  fs.writeFileSync(path.join(source, 'sample.txt'), 'Original local Git content.\n');
  git(source, ['add', 'sample.txt']); git(source, ['commit', '-qm', 'fixture baseline']);
  git(root, ['clone', '-q', '--bare', source, bare]); git(bare, ['update-server-info']);
  const sourceCommit = git(source, ['rev-parse', 'HEAD']), calls = [], gitRequests = [], timeline = [];
  const race = process.env.W8_CLONE_RACE === '1', launch = path.join(root, 'launch'); fs.mkdirSync(launch);
  const realGit = execFileSync('/usr/bin/which', ['git'], {encoding: 'utf8'}).trim();
  if (race) {
    const bin = path.join(root, 'bin'); fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'git'), `#!${process.execPath}\nimport fs from 'node:fs';\nimport {spawn} from 'node:child_process';\nconst args=process.argv.slice(2);\nif(args[0]==='clone'){fs.writeFileSync(${JSON.stringify(launch)}+'/'+process.pid+'.json',JSON.stringify(args));while(!fs.existsSync(${JSON.stringify(launch)}+'/'+process.pid+'.release'))await new Promise(r=>setTimeout(r,10));}\nconst child=spawn(${JSON.stringify(realGit)},args,{stdio:'inherit'});child.on('close',(code)=>process.exit(code??1));\n`, {mode: 0o755});
  }
  let heldResponse, heldRequest = false, modelRequests = 0, child, ended, outcome, stdout = '', stderr = '', failure;
  const gitServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    gitRequests.push({path: url.pathname, query: url.search});
    if (url.pathname.startsWith('/failure.git/')) {res.writeHead(503); res.end('local controlled Git failure'); return;}
    const match = /^\/(?:success|held)\.git\/(.+)$/.exec(url.pathname);
    if (!match) {modelRequests++; res.writeHead(404); res.end(); return;}
    const target = path.resolve(bare, decodeURIComponent(match[1]));
    if (!target.startsWith(bare + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
      res.writeHead(404); res.end(); return;
    }
    const deliver = () => {res.writeHead(200, {'content-type': 'text/plain'}); res.end(fs.readFileSync(target));};
    if (url.pathname === '/held.git/info/refs' && !heldRequest) {
      heldRequest = true; heldResponse = deliver; timeline.push({type: 'first-clone-http-held'}); return;
    }
    deliver();
  });
  await listen(gitServer);
  const gateway = new InProcessGateway(new SessionRouter({idleSweepIntervalMs: 0,
    createSession() {throw new Error('No agent sessions in clone fixture');}}));
  const runtime = await startGatewayServer({gateway, host: '127.0.0.1', port: 0, token: 'w8-clone-local-only'});
  const reservation = net.createServer(); await listen(reservation); const port = reservation.address().port; await close(reservation);
  const configPath = path.join(root, 'config.json'), tokenPath = path.join(root, 'token');
  fs.writeFileSync(tokenPath, runtime.token);
  fs.writeFileSync(configPath, JSON.stringify({schemaVersion: 1, agent: {model: 'ollama/w8-no-call'},
    model: {providers: {ollama: {protocol: 'openai', url: `http://127.0.0.1:${gitServer.address().port}/v1`, models: {'w8-no-call': {}}}}},
    memory: {enabled: false}, telemetry: {enabled: false}, cron: {enabled: false}, alwaysOn: {enabled: false}, adapters: {}}));
  const env = {...process.env, PILOTDECK_CONFIG_PATH: configPath, DATABASE_PATH: path.join(root, 'auth.db'),
    HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_RUNTIME_SUPERVISED: '1',
    PILOTDECK_DISABLE_LOCAL_AUTH: '1', PILOTDECK_GATEWAY_URL: runtime.wsUrl, PILOTDECK_GATEWAY_TOKEN_PATH: tokenPath};
  if (race) env.PATH = path.join(root, 'bin') + ':' + env.PATH;
  const base = `http://127.0.0.1:${port}`, gitBase = `http://127.0.0.1:${gitServer.address().port}`;
  async function post(route, data, label = route) {
    const response = await fetch(base + route, {method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify(data), signal: AbortSignal.timeout(15000)});
    const body = await response.json(); calls.push({label, status: response.status, body}); return {response, body};
  }
  async function sse(target, repository, credentialId, label) {
    const response = await fetch(base + '/api/projects/clone-progress?' + new URLSearchParams({path: target,
      githubUrl: gitBase + '/' + repository + '.git', githubTokenId: String(credentialId)}), {signal: AbortSignal.timeout(15000)});
    const text = await response.text();
    const events = text.trim().split('\n\n').filter(Boolean).map(line => JSON.parse(line.replace(/^data: /, '')));
    calls.push({label, status: response.status, events, ended: true}); return events;
  }
  const preserved = [];
  function workspace(name) {
    const target = path.join(root, name); fs.mkdirSync(target);
    const sentinel = path.join(target, 'sentinel.bin'), bytes = Buffer.from([0, 127, 128, 255]); fs.writeFileSync(sentinel, bytes);
    preserved.push({sentinel, bytes, inode: fs.statSync(sentinel).ino}); return target;
  }
  function assertPreserved() {
    for (const saved of preserved) {assert.equal(fs.statSync(saved.sentinel).ino, saved.inode); assert(fs.readFileSync(saved.sentinel).equals(saved.bytes));}
  }
  function assertClone(target, repository) {
    const clone = path.join(target, repository);
    assert.equal(git(clone, ['rev-parse', 'HEAD']), sourceCommit);
    assert.equal(fs.readFileSync(path.join(clone, 'sample.txt'), 'utf8'), 'Original local Git content.\n');
    assert.equal(git(clone, ['status', '--porcelain']), ''); assertPreserved();
  }
  let heldPromise;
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
    }, 'original Web host ready');
    const credential = await post('/api/settings/credentials', {credentialName: 'w8-fixture-only', credentialType: 'github_token', credentialValue: 'w8-local-fixture-token'});
    assert.equal(credential.response.status, 200); const credentialId = credential.body.credential.id;
    for (const mode of race ? [] : ['post', 'sse']) {
      const successRoot = workspace(mode + '-success');
      if (mode === 'post') {
        const success = await post('/api/projects/create-workspace', {workspaceType: 'new', path: successRoot,
          githubUrl: gitBase + '/success.git', githubTokenId: credentialId}, 'post-success');
        assert.equal(success.response.status, 200, JSON.stringify(success.body)); assert.equal(success.body.success, true);
      } else {
        const events = await sse(successRoot, 'success', credentialId, 'sse-success');
        assert.equal(events.filter(event => event.type === 'complete').length, 1, JSON.stringify(events));
        assert.equal(events.some(event => event.type === 'error'), false, JSON.stringify(events));
      }
      assertClone(successRoot, 'success');
      const failureRoot = workspace(mode + '-failure');
      if (mode === 'post') {
        const failed = await post('/api/projects/create-workspace', {workspaceType: 'new', path: failureRoot,
          githubUrl: gitBase + '/failure.git', githubTokenId: credentialId}, 'post-failure');
        assert.equal(failed.response.status, 500); assert.match(failed.body.error, /503/);
      } else {
        const events = await sse(failureRoot, 'failure', credentialId, 'sse-failure');
        assert.equal(events.filter(event => event.type === 'error').length, 1, JSON.stringify(events));
        assert.equal(events.some(event => event.type === 'complete'), false); assert.match(events.at(-1).message, /503/);
      }
      assert.equal(fs.existsSync(path.join(failureRoot, 'failure')), false); assertPreserved();
    }
    const heldRoot = workspace('held-conflict');
    const sseFirst = process.env.W8_CLONE_SSE_FIRST === '1';
    heldPromise = sseFirst ? sse(heldRoot, 'held', credentialId, 'held-sse') :
      post('/api/projects/create-workspace', {workspaceType: 'new', path: heldRoot,
        githubUrl: gitBase + '/held.git', githubTokenId: credentialId}, 'held-post');
    let secondPromise;
    if (race) {
      await until(() => fs.readdirSync(launch).filter(file => file.endsWith('.json')).length === 1, 'first request passed destination check');
      secondPromise = post('/api/projects/create-workspace', {workspaceType: 'new', path: heldRoot,
        githubUrl: gitBase + '/held.git', githubTokenId: credentialId}, 'second-concurrent-post');
      const second = await secondPromise;
      assert.equal(second.response.status, 409, JSON.stringify(second.body));
      const markers = fs.readdirSync(launch).filter(file => file.endsWith('.json'));
      assert.equal(markers.length, 1, 'Conflicting request must not launch another Git child');
      fs.writeFileSync(path.join(launch, markers[0].replace('.json', '.release')), 'release');
      await until(() => heldRequest, 'first actual Git HTTP read held');
      const firstDestinationPreserved = fs.existsSync(path.join(heldRoot, 'held', '.git'));
      timeline.push({type: 'concurrent-second-settled', status: second.response.status, firstDestinationPreserved});
      assert.equal(firstDestinationPreserved, true, 'Losing clone must not delete the first request destination');
    }
    await until(() => heldRequest, 'actual first Git HTTP read held');
    assert(fs.existsSync(path.join(heldRoot, 'held', '.git')));
    const conflict = await sse(heldRoot, 'held', credentialId, 'sse-held-conflict');
    assert.equal(conflict.length, 1); assert.equal(conflict[0].type, 'error'); assert.match(conflict[0].message, /already exists/);
    assert(fs.existsSync(path.join(heldRoot, 'held', '.git'))); assertPreserved();
    timeline.push({type: 'second-route-conflict-preserved-first-clone'}); heldResponse(); heldResponse = null;
    const held = await heldPromise;
    if (sseFirst) {
      assert.equal(held.filter(event => event.type === 'complete').length, 1, JSON.stringify(held));
      assert.equal(held.some(event => event.type === 'error'), false);
    } else {assert.equal(held.response.status, 200, JSON.stringify(held.body));}
    assertClone(heldRoot, 'held');
    assert.equal(modelRequests, 0); if (!race) assert(gitRequests.some(row => row.path.startsWith('/failure.git/')));
    child.kill('SIGTERM'); await until(() => outcome !== undefined, 'Web natural shutdown');
    assert.deepEqual(await ended, {code: 0, signal: null});
    const rebound = net.createServer(); await listen(rebound, port); await close(rebound); timeline.push({type: 'port-rebound', port});
  } catch (error) {failure = error.stack; throw error;}
  finally {
    if (race) for (const file of fs.readdirSync(launch).filter(file => file.endsWith('.json'))) {
      fs.writeFileSync(path.join(launch, file.replace('.json', '.release')), 'release');
    }
    if (heldResponse) heldResponse();
    if (heldPromise) await heldPromise.catch(() => {});
    if (child && child.exitCode === null && child.signalCode === null) {child.kill('SIGKILL'); await ended;}
    await runtime.close(); await gateway.disposeAsync(); await close(gitServer);
    fs.writeFileSync(path.join(root, 'stdout.log'), stdout); fs.writeFileSync(path.join(root, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify({runtime: process.version, race,
      sseFirst: process.env.W8_CLONE_SSE_FIRST === '1', calls, gitRequests, timeline,
      sentinelPreserved: preserved.every(saved => fs.existsSync(saved.sentinel) && fs.statSync(saved.sentinel).ino === saved.inode &&
        fs.readFileSync(saved.sentinel).equals(saved.bytes)), modelRequests, outcome, failure: failure ?? null,
      scope: race ? 'Original full Web/auth/SQLite and real Git, first child held before Git starts, second request conflicts before spawning; first HTTP held then completes. No arbitrary external filesystem mutation/cross-host lease or GitHub authentication claim.' :
        'Original full Web/auth/SQLite stored credential route, actual Git child/dumb HTTP local bare repository. POST/SSE success+503 failure and held destination conflict only; no external provider/GitHub authentication or simultaneous pre-acquisition race claim.'}, null, 2));
  }
});
