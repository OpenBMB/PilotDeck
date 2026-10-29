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

function readCapabilities(port) {
  return new Promise((resolveConnection, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port });
    let buffer = '';
    let settled = false;
    const finish = (error, response) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolveConnection(response);
    };
    const timer = setTimeout(() => finish(new Error('TCP fixture readiness timeout')), 1500);
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.end(`${JSON.stringify({ kind: 'request', method: 'capabilities', messageId: 'w7-capabilities' })}\n`));
    socket.on('data', chunk => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline < 0) return;
      let response;
      try {
        response = JSON.parse(buffer.slice(0, newline));
      } catch (error) {
        finish(error);
        return;
      }
      finish(null, response);
    });
    socket.on('error', error => finish(error));
    socket.on('end', () => finish(new Error('TCP fixture closed before a complete capabilities frame')));
    socket.on('close', () => finish(new Error('TCP fixture closed before a complete capabilities frame')));
  });
}

for (const mode of ['complete', 'split', 'invalid', 'early-close']) {
  test(`TCP capabilities helper handles ${mode} frames and closes its socket`, { timeout: 5000 }, async () => {
    const response = `${JSON.stringify({ kind: 'response', payload: { capabilitiesVersion: '1', methods: [{ name: 'execute' }] } })}\n`;
    let releaseFragment;
    let socketClosed;
    let acceptedSocket;
    const server = createServer({ allowHalfOpen: true }, socket => {
      acceptedSocket = socket;
      socketClosed = new Promise(done => socket.once('close', done));
      socket.once('data', () => {
        if (mode === 'split') {
          socket.write(response.slice(0, 8));
          releaseFragment = setTimeout(() => socket.end(response.slice(8)), 25);
        } else if (mode === 'invalid') socket.end('{invalid}\n');
        else if (mode === 'early-close') socket.end(response.slice(0, -1));
        else socket.end(response);
      });
    });
    await new Promise((done, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', done);
    });
    try {
      const pending = readCapabilities(server.address().port);
      if (mode === 'invalid') await assert.rejects(pending, SyntaxError);
      else if (mode === 'early-close') await assert.rejects(pending, /closed before a complete capabilities frame/);
      else assert.deepEqual(await pending, JSON.parse(response));
      assert.ok(socketClosed);
      await socketClosed;
    } finally {
      clearTimeout(releaseFragment);
      acceptedSocket?.destroy();
      await new Promise(done => server.close(done));
    }
  });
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
  const capabilities = () => readCapabilities(port);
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
  const reset = source.indexOf('& git reset --hard "origin/$Branch"');
  assert.ok(guard >= 0 && reset > guard, 'dirty guard must precede reset-hard');
});
