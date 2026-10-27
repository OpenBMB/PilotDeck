import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import identities from '../../ui/server/utils/processIdentity.cjs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';

const root = process.argv[3];
assert.ok(path.isAbsolute(root));
const candidate = path.join(root, 'PilotDeck');
if (process.argv[2] === 'prepare') {
  const source = fileURLToPath(new URL('../..', import.meta.url));
  const prepared = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W8-linux-web-profile.mjs', 'prepare', root], { cwd: source, encoding: 'utf8' });
  assert.equal(prepared.status, 0, prepared.stderr);
  const input = JSON.parse(fs.readFileSync(path.join(root, 'source-inputs.json')));
  for (const name of ['W8-web-cleanup-fault.mjs', 'W8-linux-web-cleanup-profile.mjs']) {
    const file = 'tests/nonfrontend-conformance/' + name;
    fs.copyFileSync(path.join(source, file), path.join(candidate, file));input.files.push(file);
  }
  fs.writeFileSync(path.join(root, 'source-inputs.json'), JSON.stringify(input, null, 2));
  console.log(JSON.stringify({ root, files: input.files.length }));
} else {
  assert.equal(process.argv[2], 'run');assert.equal(process.platform, 'linux');
  const bindings = JSON.parse(fs.readFileSync('/data2/liyishan/w8-nonfrontend-linux-web-20261025-0640-r3/inputs.json')).bindings;
  for (const [dir, names] of Object.entries(bindings)) {
    fs.mkdirSync(path.join(candidate, dir));
    for (const [name, target] of Object.entries(names)) fs.symlinkSync(target, path.join(candidate, dir, name));
  }
  const home = path.join(root, 'home');fs.mkdirSync(home);fs.mkdirSync(path.join(root, 'tmp'));
  const pluginDir = path.join(home, '.pilotdeck/plugins/fixture');fs.mkdirSync(pluginDir, { recursive: true });
  fs.writeFileSync(path.join(pluginDir, 'manifest.json'), JSON.stringify({ name: 'fixture', displayName: 'Fixture', entry: 'index.js', server: 'server.mjs' }));
  fs.writeFileSync(path.join(home, '.pilotdeck/plugins.json'), JSON.stringify({ fixture: { enabled: true } }));
  fs.writeFileSync(path.join(pluginDir, 'server.mjs'), `import http from 'node:http';import fs from 'node:fs';
const server=http.createServer((_req,res)=>res.end('w8-owned-plugin'));
server.listen(0,'127.0.0.1',()=>{const ready={pid:process.pid,port:server.address().port};fs.writeFileSync(process.env.HOME+'/plugin-ready.json',JSON.stringify(ready));console.log(JSON.stringify({ready:true,port:ready.port}));});
process.on('SIGTERM',()=>server.close(()=>{fs.appendFileSync(process.env.HOME+'/plugin-exits.jsonl',JSON.stringify({pid:process.pid,at:new Date().toISOString()})+'\\n');process.exit(0);}));`);
  const freePort = () => new Promise(resolve => { const s = net.createServer();s.listen(0, '127.0.0.1', () => { const p = s.address().port;s.close(() => resolve(p)); }); });
  let modelRequests = 0;
  const trap = http.createServer((_req, res) => { modelRequests++;res.writeHead(503);res.end(); });
  await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
  const port = await freePort();
  const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' }, model: { providers: { ollama: { protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: { 'w8-no-call': {} } } } }, memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false }, adapters: {} };
  const env = { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, TMPDIR: path.join(root, 'tmp'), PILOT_HOME: path.join(home, '.pilotdeck'), PILOTDECK_CONFIG_PATH: path.join(home, 'config.json'), HOST: '127.0.0.1', SERVER_PORT: String(port), PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1', TZ: 'UTC' };
  fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
  const cwd = path.join(candidate, 'ui'), url = `http://127.0.0.1:${port}`, phases = [];
  const scenario = process.argv[4] ?? 'late-failure';
  assert.ok(['late-failure', 'unresponsive-websocket'].includes(scenario));
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ scenario, candidate, executable: process.execPath, cwd, env, config, bindings }, null, 2));
  let failure;
  try {
    for (const phase of scenario === 'unresponsive-websocket' ? ['normal-restart'] : ['late-failure', 'normal-restart']) {
      fs.rmSync(path.join(home, 'plugin-ready.json'), { force: true });
      const args = ['--import', 'tsx', ...(phase === 'late-failure' ? ['--import', '../tests/nonfrontend-conformance/W8-web-cleanup-fault.mjs'] : []), 'server/index.js'];
      const childEnv = { ...env, ...(phase === 'late-failure' ? { W8_CLEANUP_PROFILE: root, W8_CANDIDATE_URL: pathToFileURL(candidate + '/').href } : {}) };
      let stdout = '', stderr = '', plugin, outcome, socket, shutdownStartedAt, socketClosed = false;
      const startedAt = new Date().toISOString();
      const child = spawn(process.execPath, args, { cwd, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.on('data', x => { stdout += x; });child.stderr.on('data', x => { stderr += x; });
      const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
      const wait = async (fn, label) => {
        const deadline = Date.now() + 25000;
        while (Date.now() < deadline) {
          assert.equal(child.exitCode, null, `Web exited while ${label}`);
          try { const value = await fn();if (value) return value; } catch {}
          await new Promise(resolve => setTimeout(resolve, 25));
        }
        throw Error('Timed out ' + label);
      };
      try {
        const ready = await wait(() => fs.existsSync(path.join(home, 'plugin-ready.json')) && JSON.parse(fs.readFileSync(path.join(home, 'plugin-ready.json'))), 'plugin ready');
        plugin = identities.getProcessIdentity(ready.pid);assert.equal(plugin.parent, child.pid);
        assert.equal(await (await fetch(`http://127.0.0.1:${ready.port}`)).text(), 'w8-owned-plugin');
        assert.equal((await fetch(url + '/health')).status, 200);
        const command = execFileSync('ps', ['-p', String(plugin.pid), '-o', 'args='], { encoding: 'utf8' }).trim();
        assert.equal(command, `node ${path.join(pluginDir, 'server.mjs')}`);
        assert.ok(identities.sameProcess(plugin, identities.getProcessIdentity(ready.pid)));
        if (phase === 'late-failure') fs.writeFileSync(path.join(root, 'release-failure'), 'release');
        else {
          await wait(async () => (await (await fetch(url + '/api/user/runtime-status')).json()).configuration?.state === 'ready', 'completed configuration readiness');
          if (scenario === 'unresponsive-websocket') {
            socket = net.createConnection({ host: '127.0.0.1', port });
            await new Promise((resolve, reject) => {
              let handshake = '';
              socket.once('error', reject);
              socket.on('data', chunk => {
                handshake += chunk.toString();
                if (handshake.includes('\r\n\r\n')) {
                  assert.match(handshake, /^HTTP\/1\.1 101/);
                  resolve();
                }
              });
              socket.once('connect', () => socket.write(`GET /ws HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
            });
            // Consume frames but deliberately never send a close response.
            socket.on('close', () => { socketClosed = true; });
          }
          shutdownStartedAt = Date.now();
          child.kill('SIGTERM');
        }
        let timer;
        try { outcome = await Promise.race([ended, new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Web exit unconfirmed')), 25000); })]); }
        finally { clearTimeout(timer); }
        assert.deepEqual(outcome, { code: phase === 'late-failure' ? 1 : 0, signal: null });
        if (socket) {
          assert.ok(Date.now() - shutdownStartedAt < 10000, 'shutdown must not wait for the default WebSocket close timeout');
          assert.equal(socketClosed, true);
        }
        if (phase === 'late-failure') assert.match(stderr, /W8 injected late startup failure/);
        assert.equal(identities.getProcessIdentity(plugin.pid), undefined);
        const owner = new DatabaseSync(path.join(home, '.pilotdeck/plugin-runtime-owner.sqlite'), { readOnly: true });
        try { assert.equal(owner.prepare('SELECT count(*) AS n FROM owner').get().n, 0); } finally { owner.close(); }
        const exits = fs.readFileSync(path.join(home, 'plugin-exits.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
        assert.equal(exits.filter(x => x.pid === plugin.pid).length, 1);
        for (const p of [port, ready.port]) {
          await assert.rejects(fetch(`http://127.0.0.1:${p}`, { signal: AbortSignal.timeout(1000) }));
          await new Promise((resolve, reject) => { const s = net.createServer();s.once('error', reject);s.listen(p, '127.0.0.1', () => s.close(resolve)); });
        }
        phases.push({ phase, startedAt, endedAt: new Date().toISOString(), args, childEnv, pid: child.pid, plugin, command, pluginPort: ready.port, configurationReadyBeforeStop: phase === 'normal-restart', shutdownMs: shutdownStartedAt ? Date.now() - shutdownStartedAt : null, unresponsiveWebSocketClosed: socket ? socketClosed : null, outcome, ownerReleased: true, pluginExitedOnce: true, listenersUnavailable: true, tcpRebound: true });
      } finally {
        socket?.destroy();
        if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL');await ended; }
        if (plugin && identities.sameProcess(plugin, identities.getProcessIdentity(plugin.pid))) process.kill(plugin.pid, 'SIGTERM');
        fs.writeFileSync(path.join(root, phase + '.stdout.log'), stdout);fs.writeFileSync(path.join(root, phase + '.stderr.log'), stderr);
      }
    }
    assert.equal(modelRequests, 0);
  } catch (error) { failure = error.stack;process.exitCode = 1; }
  finally {
    await new Promise(resolve => trap.close(resolve));
    const result = { phases, failure: failure ?? null, modelRequests };
    fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));console.log(JSON.stringify(result));
  }
}
