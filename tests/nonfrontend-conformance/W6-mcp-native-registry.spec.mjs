import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { McpRuntime } from '../../src/mcp/runtime/McpRuntime.ts';
import { SessionMcpRuntimeRegistry } from '../../src/mcp/runtime/SessionMcpRuntimeRegistry.ts';

const worker = fileURLToPath(new URL('./W6-mcp-native-registry-worker.mjs', import.meta.url));
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
async function waitForFile(file) {
  const deadline = Date.now() + 3000;
  while (!existsSync(file)) {
    assert.ok(Date.now() < deadline, 'missing native process observation: ' + file);
    await delay(10);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

test('W6 native MCP registry releases the exact predecessor and waits for replacement process exit', async () => {
  const directory = join(process.env.W6_ARTIFACT_ROOT, 'native-mcp-registry');
  mkdirSync(directory);
  const registry = new SessionMcpRuntimeRegistry();
  const runtimes = ['old', 'replacement'].map(generation => new McpRuntime([{
    id: generation, transport: 'stdio', command: process.execPath,
    args: [worker, directory, generation],
  }], { clientOptions: { handshakeTimeoutMs: 3000, callTimeoutMs: 1000 } }));
  const record = (generation, name) => join(directory, generation + '-' + name);
  const events = [];
  const observe = (name, pids) => events.push({ name, state: registry.state, size: registry.size,
    live: pids.map(alive) });
  try {
    for (const runtime of runtimes) {
      const statuses = await runtime.start();
      assert.equal(statuses[0].status, 'ready');
    }
    const old = await waitForFile(record('old', 'ready.json'));
    const replacement = await waitForFile(record('replacement', 'ready.json'));
    const pids = [old.pid, replacement.pid];
    assert.notEqual(old.pid, replacement.pid);
    const oldRegistration = registry.register('same-session', runtimes[0]);
    registry.register('same-session', runtimes[1]);
    assert.equal(registry.size, 2);
    let oldReleased = false;
    const releasing = oldRegistration.dispose();
    assert.equal(oldRegistration.dispose(), releasing);
    void releasing.then(() => { oldReleased = true; });
    assert.deepEqual(await waitForFile(record('old', 'eof.json')), old);
    assert.equal(oldReleased, false);
    assert.equal(registry.size, 2);
    assert.deepEqual(pids.map(alive), [true, true]);
    observe('old-eof-held', pids);
    writeFileSync(record('old', 'release'), 'release');
    await releasing;
    assert.equal(alive(old.pid), false, 'registration release must follow native child exit');
    assert.equal(alive(replacement.pid), true);
    assert.equal(registry.size, 1);
    const identity = await runtimes[1].callTool('replacement', 'identity', {});
    assert.deepEqual(JSON.parse(identity.content[0].text), replacement);
    observe('old-released-replacement-call-confirmed', pids);
    let disposed = false;
    const disposing = registry.dispose();
    assert.equal(registry.dispose(), disposing);
    void disposing.then(() => { disposed = true; });
    assert.deepEqual(await waitForFile(record('replacement', 'eof.json')), replacement);
    assert.equal(disposed, false);
    assert.equal(registry.state, 'draining');
    assert.equal(registry.size, 1);
    assert.throws(() => registry.register('late', runtimes[1]), /registry is draining/);
    assert.equal(alive(replacement.pid), true);
    observe('replacement-eof-held', pids);
    writeFileSync(record('replacement', 'release'), 'release');
    await disposing;
    assert.equal(alive(replacement.pid), false, 'disposed must follow native replacement exit');
    assert.equal(registry.state, 'disposed');
    assert.equal(registry.size, 0);
    observe('registry-disposed', pids);
    const evidence = { pids, events, replacementIdentity: replacement,
      boundary: 'Actual SDK stdio child processes with controlled EOF release on local macOS. No transport override, runtime stop mock, process group/descendant, hostile SIGKILL fallback, remote effect or installed CLI composition proof.' };
    writeFileSync(join(directory, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_NATIVE_MCP_REGISTRY ' + JSON.stringify(evidence));
  } finally {
    for (const generation of ['old', 'replacement']) writeFileSync(record(generation, 'release'), 'release');
    await Promise.allSettled(runtimes.map(runtime => runtime.stop()));
    await registry.dispose();
  }
});
