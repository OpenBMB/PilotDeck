import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = process.argv[3];
assert.ok(root && path.isAbsolute(root));
const candidate = path.join(root, 'PilotDeck');
if (process.argv[2] === 'prepare') {
  assert.equal(fs.existsSync(root), false);
  const source = fileURLToPath(new URL('../..', import.meta.url));
  const files = [];
  function copy(file) {
    const entry = fs.lstatSync(path.join(source, file));
    if (entry.isSymbolicLink()) return;
    if (entry.isDirectory()) {
      for (const name of fs.readdirSync(path.join(source, file))) {
        if (['node_modules', '.git', 'logs'].includes(name) || /\.(?:db(?:-wal|-shm)?|sqlite(?:-wal|-shm)?|log)$/.test(name)) continue;
        copy(path.join(file, name));
      }
    } else {
      fs.mkdirSync(path.dirname(path.join(candidate, file)), { recursive: true });
      fs.copyFileSync(path.join(source, file), path.join(candidate, file));
      files.push(file);
    }
  }
  for (const dir of ['ui/server', 'ui/shared', 'src', 'packages', 'scripts']) copy(dir);
  for (const file of ['package.json', 'ui/package.json', 'tsconfig.json', 'tests/nonfrontend-conformance/W8-linux-web-profile.mjs']) copy(file);
  fs.writeFileSync(path.join(root, 'source-inputs.json'), JSON.stringify({ source, files }, null, 2));
  console.log(JSON.stringify({ root, files: files.length }));
} else {
  assert.equal(process.argv[2], 'run');
  assert.equal(process.platform, 'linux');
  const dependencyRoot = '/data2/liyishan/pilotdeck-linux-debug-1015/source';
  const bindings = {};
  for (const dir of ['node_modules', 'ui/node_modules']) {
    fs.mkdirSync(path.join(candidate, dir));
    bindings[dir] = {};
    for (const name of fs.readdirSync(path.join(dependencyRoot, dir))) {
      if (['ajv', 'ajv-formats'].includes(name)) continue;
      const original = path.join(dependencyRoot, dir, name);
      if (!fs.existsSync(original)) continue;
      const target = fs.realpathSync(original);
      fs.symlinkSync(target, path.join(candidate, dir, name));
      bindings[dir][name] = target;
    }
    const ajv = path.join(dependencyRoot, 'node_modules/.pnpm/ajv@8.20.0/node_modules/ajv');
    fs.symlinkSync(ajv, path.join(candidate, dir, 'ajv'));
    bindings[dir].ajv = ajv;
    const formats = path.join(dependencyRoot, 'node_modules/.pnpm/ajv-formats@3.0.1_ajv@8.20.0/node_modules/ajv-formats');
    fs.symlinkSync(formats, path.join(candidate, dir, 'ajv-formats'));
    bindings[dir]['ajv-formats'] = formats;
  }
  for (const dir of ['home', 'tmp']) fs.mkdirSync(path.join(root, dir));
  const trap = http.createServer((_req, res) => { modelRequests++; res.writeHead(503); res.end(); });
  let modelRequests = 0;
  await new Promise(resolve => trap.listen(0, '127.0.0.1', resolve));
  const config = { schemaVersion: 1, agent: { model: 'ollama/w8-no-call' }, model: { providers: { ollama: {
    protocol: 'openai', url: `http://127.0.0.1:${trap.address().port}/v1`, models: { 'w8-no-call': {} },
  } } }, memory: { enabled: false }, telemetry: { enabled: false }, cron: { enabled: false }, alwaysOn: { enabled: false }, adapters: {} };
  const port = await new Promise(resolve => { const server = net.createServer(); server.listen(0, '127.0.0.1', () => { const p = server.address().port; server.close(() => resolve(p)); }); });
  const executable = process.execPath;
  const argv = ['--import', 'tsx', 'server/index.js'];
  const env = { PATH: `${path.dirname(executable)}:/usr/bin:/bin`, HOME: path.join(root, 'home'), TMPDIR: path.join(root, 'tmp'),
    PILOT_HOME: path.join(root, 'home/.pilotdeck'), PILOTDECK_CONFIG_PATH: path.join(root, 'home/config.json'),
    DATABASE_PATH: path.join(root, 'home/auth.db'), HOST: '127.0.0.1', SERVER_PORT: String(port),
    PILOTDECK_SKIP_BROWSER_OPEN: '1', PILOTDECK_KM_MANAGED_EXTERNALLY: '1', NODE_ENV: 'test', TZ: 'UTC', TSX_DISABLE_CACHE: '1' };
  fs.writeFileSync(env.PILOTDECK_CONFIG_PATH, JSON.stringify(config));
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({ candidate, dependencyRoot, bindings, executable, argv, cwd: path.join(candidate, 'ui'), env, config }, null, 2));
  const results = [];
  const base = `http://127.0.0.1:${port}`;
  let failure;
  try {
    let saved, instance;
    for (const phase of ['write', 'read']) {
      let stdout = '', stderr = '';
      const startedAt = new Date().toISOString();
      const child = spawn(executable, argv, { cwd: path.join(candidate, 'ui'), env, stdio: ['ignore', 'pipe', 'pipe'] });
      child.stdout.on('data', data => { stdout += data; }); child.stderr.on('data', data => { stderr += data; });
      const ended = new Promise(resolve => child.once('exit', (code, signal) => resolve({ code, signal })));
      let outcome;
      try {
        let health;
        const deadline = Date.now() + 25000;
        while (Date.now() < deadline) {
          assert.ok(child.exitCode === null && child.signalCode === null, 'Web exited before health');
          try { health = await (await fetch(base + '/health', { signal: AbortSignal.timeout(1000) })).json(); if (health.status === 'ok') break; } catch {}
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        assert.equal(health?.status, 'ok'); assert.equal(health.pid, child.pid);
        if (instance) assert.notEqual(health.instanceId, instance);
        instance = health.instanceId;
        if (phase === 'write') {
          const invalid = await fetch(base + '/api/config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ raw: '[' }) });
          assert.equal(invalid.status, 400);
          const response = await fetch(base + '/api/settings/permissions', { method: 'PUT', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ allowedTools: ['Read', 'Read'], askTools: ['Bash(echo *)'], disallowedTools: [], skipPermissions: false }) });
          assert.equal(response.status, 200); const payload = await response.json(); assert.equal(payload.success, true);
          saved = payload.permissions; assert.deepEqual(saved.allowedTools, ['read_file']); assert.deepEqual(saved.askTools, ['bash:echo *']);
        }
        const response = await fetch(base + '/api/settings/permissions'); assert.equal(response.status, 200);
        assert.deepEqual((await response.json()).permissions, saved);
        results.push({ phase, startedAt, pid: child.pid, health, persisted: true });
      } finally {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
        const watchdog = setTimeout(() => child.kill('SIGKILL'), 10000);
        try { outcome = await ended; } finally { clearTimeout(watchdog); }
        fs.writeFileSync(path.join(root, `${phase}.stdout.log`), stdout); fs.writeFileSync(path.join(root, `${phase}.stderr.log`), stderr);
        results.push({ phase, endedAt: new Date().toISOString(), outcome });
      }
      assert.equal(outcome.code, 0); assert.equal(outcome.signal, null);
      await assert.rejects(fetch(base + '/health', { signal: AbortSignal.timeout(1000) }));
      await new Promise((resolve, reject) => { const server = net.createServer(); server.once('error', reject); server.listen(port, '127.0.0.1', () => server.close(resolve)); });
      results.push({ phase, httpUnavailable: true, tcpRebound: true });
    }
    assert.equal(modelRequests, 0);
  } catch (error) { failure = error.stack; process.exitCode = 1; }
  finally {
    await new Promise(resolve => trap.close(resolve));
    const result = { results, modelRequests, failure: failure ?? null };
    fs.writeFileSync(path.join(root, 'results.json'), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
}
