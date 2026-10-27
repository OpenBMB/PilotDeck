// Independent W6 copy of the W7 assertions, executed from a saved W6 snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createConnection, createServer } from 'node:net';
import { request } from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const repository = resolve(import.meta.dirname, '../..');
const artifactRoot = process.env.W7_ARTIFACT_ROOT;
assert.ok(artifactRoot, 'W7_ARTIFACT_ROOT is required');

async function availablePort() {
  const server = createServer();
  await new Promise((done, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', done);
  });
  const port = server.address().port;
  await new Promise(done => server.close(done));
  return port;
}

function start(command, args, options) {
  const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const closed = new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => done({ code, signal, output }));
  });
  return { child, closed, output: () => output };
}

test('agentLoop module fixture can start on an available dynamic port', { timeout: 5000 }, async () => {
  const port = await availablePort();
  const running = start(process.execPath, [join(repository, 'fixtures/build-module-runtime/server.mjs')], {
    cwd: artifactRoot,
    env: { PATH: process.env.PATH, MODULE_SLOT: 'agentLoop', MODULE_PORT: String(port) },
  });
  try {
    const early = await Promise.race([
      running.closed,
      new Promise(done => setTimeout(() => done(null), 300)),
    ]);
    await writeFile(join(artifactRoot, 'fixture-startup.txt'), running.output());
    assert.equal(early, null, `Fixture exited before readiness: ${JSON.stringify(early)}`);
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.closed;
  }
});

test('HTTP module fixture keeps its HTTP transport on the configured port', { timeout: 5000 }, async () => {
  const port = await availablePort();
  const running = start(process.execPath, [join(repository, 'fixtures/build-module-runtime/server.mjs')], {
    cwd: artifactRoot,
    env: { PATH: process.env.PATH, MODULE_SLOT: 'tools', MODULE_PORT: String(port) },
  });
  const getManifest = () => new Promise((resolveRequest, reject) => {
    const client = request({ host: '127.0.0.1', port, path: '/module-manifest', method: 'GET' }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => resolveRequest({ status: response.statusCode, body }));
    });
    client.on('error', reject);
    client.end();
  });
  try {
    let manifest;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try { manifest = await getManifest(); break; } catch { await new Promise(done => setTimeout(done, 25)); }
    }
    assert.equal(manifest?.status, 200, `HTTP fixture did not become ready: ${running.output()}`);
    assert.equal(JSON.parse(manifest.body).transport, 'module-http-v2');
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.closed;
  }
});

test('AgentLoop fixture exposes the TCP capabilities response after startup', { timeout: 5000 }, async () => {
  const port = await availablePort();
  const running = start(process.execPath, [join(repository, 'fixtures/build-module-runtime/server.mjs')], {
    cwd: artifactRoot,
    env: { PATH: process.env.PATH, MODULE_SLOT: 'agentLoop', MODULE_PORT: String(port) },
  });
  const capabilities = () => new Promise((resolveConnection, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    let buffer = '';
    const timer = setTimeout(() => { socket.destroy(); reject(new Error('TCP fixture readiness timeout')); }, 1500);
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.end(`${JSON.stringify({ kind: 'request', method: 'capabilities', messageId: 'w7-capabilities' })}\n`));
    socket.on('data', chunk => {
      buffer += chunk;
      const line = buffer.split('\n')[0];
      if (!line) return;
      clearTimeout(timer);
      resolveConnection(JSON.parse(line));
      socket.destroy();
    });
    socket.on('error', error => { clearTimeout(timer); reject(error); });
  });
  try {
    let response;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try { response = await capabilities(); break; } catch { await new Promise(done => setTimeout(done, 25)); }
    }
    assert.equal(response?.kind, 'response');
    assert.equal(response?.payload?.capabilitiesVersion, '1');
    assert.ok(response?.payload?.methods?.some(method => method.name === 'execute'));
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.closed;
  }
});

test('generated Unix launcher reaches start:built with a supported SQLite runtime', { timeout: 5000 }, async () => {
  const source = await readFile(join(repository, 'install.sh'), 'utf8');
  const begin = source.indexOf("cat > \"$CLI_TARGET\" <<'EOF'\n");
  assert.ok(begin >= 0);
  const contentStart = source.indexOf('\n', begin) + 1;
  const end = source.indexOf('\nEOF\n', contentStart);
  assert.ok(end > contentStart);
  const root = join(artifactRoot, 'launcher-fixture');
  await mkdir(join(root, 'bin'), { recursive: true });
  await mkdir(join(root, 'ui'), { recursive: true });
  await mkdir(join(root, 'isolated-home'), { recursive: true });
  const wrapper = join(root, 'bin/pilotdeck');
  await writeFile(wrapper, source.slice(contentStart, end) + '\n');
  await writeFile(join(root, 'bin/fnm'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  await writeFile(join(root, 'bin/npm'), '#!/bin/sh\nprintf "W7_START_BUILT_REACHED\\n"\n', { mode: 0o755 });
  const running = start('/bin/bash', ['--noprofile', '--norc', wrapper], {
    cwd: root,
    env: {
      PATH: `${join(root, 'bin')}:${dirname(process.execPath)}:/usr/bin:/bin`,
      HOME: join(root, 'isolated-home'), NVM_DIR: join(root, 'no-nvm'),
      SERVER_PORT: String(await availablePort()), PILOTDECK_GATEWAY_PORT: String(await availablePort()),
    },
  });
  try {
    const result = await running.closed;
    await writeFile(join(artifactRoot, 'launcher-startup.txt'), result.output);
    assert.equal(result.code, 0, result.output);
    assert.match(result.output, /W7_START_BUILT_REACHED/);
  } finally {
    if (running.child.exitCode === null && running.child.signalCode === null) running.child.kill('SIGTERM');
    await running.closed;
    await rm(root, { recursive: true, force: true });
  }
});

test('Windows updater guards dirty checkouts before reset-hard', async () => {
  const source = await readFile(join(repository, 'install.ps1'), 'utf8');
  assert.match(source, /git status --porcelain --untracked-files=all/);
  assert.match(source, /has local changes\. Re-run with -ForceInstall/);
  const guard = source.indexOf('$dirty = @(& git status --porcelain --untracked-files=all)');
  const statusExit = source.indexOf('$statusExitCode = $LASTEXITCODE', guard);
  const statusFailure = source.indexOf('if ($statusExitCode -ne 0)', statusExit);
  const dirtyBranch = source.indexOf('if ($dirty.Count -gt 0)', statusFailure);
  const reset = source.indexOf('& git reset --hard "origin/$Branch"');
  assert.ok(guard >= 0 && statusExit > guard && statusFailure > statusExit && dirtyBranch > statusFailure && reset > dirtyBranch,
    'git status exit must be checked before dirty branching and reset-hard');
  assert.match(source, /git status failed while checking \$InstallDir \(exit code \$statusExitCode\)\. Refusing to update\./);
});
