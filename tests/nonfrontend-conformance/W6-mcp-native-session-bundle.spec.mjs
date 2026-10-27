import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { SessionMcpRuntimeBundle } from '../../src/cli/SessionMcpRuntimeBundle.ts';
import { GatewaySessionResourceLeaseBundle } from '../../src/cli/GatewaySessionResourceLeaseBundle.ts';
import { ProjectMcpRuntimeProvider } from '../../src/mcp/runtime/ProjectMcpRuntimeProvider.ts';
import { SessionMcpRuntimeRegistry } from '../../src/mcp/runtime/SessionMcpRuntimeRegistry.ts';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.ts';

const worker = fileURLToPath(new URL('./W6-mcp-native-registry-worker.mjs', import.meta.url));
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
async function waitForFile(file) {
  const deadline = Date.now() + 3000;
  while (!existsSync(file)) {
    assert.ok(Date.now() < deadline, 'missing native bundle observation: ' + file);
    await delay(10);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

test('W6 native session MCP assembly retains exact leases through same-key replacement and capacity refusal', async () => {
  const directory = join(process.env.W6_ARTIFACT_ROOT, 'native-session-mcp');
  mkdirSync(directory);
  const provider = new ProjectMcpRuntimeProvider({ projectRoot: join(directory, 'project'),
    pilotHome: join(directory, 'pilot-home') });
  const registry = new SessionMcpRuntimeRegistry();
  const baseTools = new ToolRegistry();
  const resources = [];
  const tools = [];
  const lowerReleased = [];
  const readiness = [];
  const events = [];
  const record = (generation, name) => join(directory, generation + '-' + name);
  const compose = async generation => {
    const leases = new GatewaySessionResourceLeaseBundle();
    resources.push(leases);
    leases.add('lower project lease marker', async () => { lowerReleased.push(generation); });
    const root = join(directory, generation);
    for (const sub of ['workspace', 'home', 'tmp']) mkdirSync(join(root, sub), { recursive: true });
    const assembled = await new SessionMcpRuntimeBundle({
      sessionKey: 'same-session', baseTools, resources: leases, perSessionRuntimes: registry,
      mcpProvider: provider, maxPerSessionInstances: 2, sessionStorageRoot: root,
      mcpServers: { fixture: { command: process.execPath, args: [worker, directory, generation], perSession: true } },
      strictPreparation: { serverIds: ['fixture'], onReady(servers) { readiness.push({ generation, servers }); } },
    }).compose();
    tools.push(assembled);
    return { leases, assembled };
  };
  try {
    const old = await compose('old');
    const replacement = await compose('replacement');
    const identities = await Promise.all(['old', 'replacement'].map(generation => waitForFile(record(generation, 'ready.json'))));
    const pids = identities.map(identity => identity.pid);
    assert.equal(new Set(pids).size, 2);
    assert.equal(registry.size, 2);
    assert.deepEqual(readiness, ['old', 'replacement'].map(generation => ({ generation,
      servers: [{ serverId: 'fixture', toolNames: ['mcp__fixture__identity'] }] })));
    await assert.rejects(compose('refused'), /capacity exceeded/);
    assert.equal(existsSync(record('refused', 'ready.json')), false);
    assert.equal(registry.size, 2);
    assert.equal(readiness.length, 2);
    const invoke = async (assembled, identity) => {
      const tool = assembled.get('mcp__fixture__identity');
      assert.ok(tool);
      const result = await tool.execute({}, { abortSignal: new AbortController().signal });
      assert.deepEqual(JSON.parse(result.content[0].text), identity);
      return JSON.parse(result.content[0].text);
    };
    await invoke(old.assembled, identities[0]);
    await invoke(replacement.assembled, identities[1]);
    let oldSettled = false;
    const releasing = old.leases.release();
    assert.equal(old.leases.release(), releasing);
    void releasing.then(() => { oldSettled = true; });
    assert.deepEqual(await waitForFile(record('old', 'eof.json')), identities[0]);
    assert.equal(oldSettled, false);
    assert.deepEqual(lowerReleased, []);
    assert.deepEqual(pids.map(alive), [true, true]);
    events.push({ name: 'old-eof-held', size: registry.size, lowerReleased: [...lowerReleased], live: pids.map(alive) });
    writeFileSync(record('old', 'release'), 'release');
    await releasing;
    assert.deepEqual(pids.map(alive), [false, true]);
    assert.equal(registry.size, 1);
    assert.deepEqual(lowerReleased, ['old']);
    const replacementCall = await invoke(replacement.assembled, identities[1]);
    events.push({ name: 'old-lease-released', size: registry.size, lowerReleased: [...lowerReleased], live: pids.map(alive) });
    let replacementSettled = false;
    const replacementRelease = replacement.leases.release();
    void replacementRelease.then(() => { replacementSettled = true; });
    assert.deepEqual(await waitForFile(record('replacement', 'eof.json')), identities[1]);
    assert.equal(replacementSettled, false);
    assert.deepEqual(lowerReleased, ['old']);
    assert.equal(registry.size, 1);
    assert.equal(alive(pids[1]), true);
    events.push({ name: 'replacement-eof-held', size: registry.size, lowerReleased: [...lowerReleased], live: pids.map(alive) });
    writeFileSync(record('replacement', 'release'), 'release');
    await replacementRelease;
    assert.deepEqual(pids.map(alive), [false, false]);
    assert.deepEqual(lowerReleased, ['old', 'replacement']);
    assert.equal(registry.size, 0);
    await registry.dispose();
    await provider.dispose();
    assert.equal(registry.state, 'disposed');
    assert.equal(provider.state, 'disposed');
    events.push({ name: 'all-session-leases-released', size: registry.size, lowerReleased: [...lowerReleased], live: pids.map(alive) });
    const evidence = { pids, readiness, events, replacementCall, refusedReadyFileAbsent: true,
      registryState: registry.state, providerState: provider.state,
      boundary: 'Actual SessionMcpRuntimeBundle, ProjectMcpRuntimeProvider, resource leases, registry, tool bridge and default native stdio runtime. Controlled worker EOF gate and lower resource marker; no AgentHandle/createLocalGateway replacement, real project lease owner, shared MCP process, hostile child, descendant process tree or Session commit proof.' };
    writeFileSync(join(directory, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
    console.log('W6_NATIVE_SESSION_MCP ' + JSON.stringify(evidence));
  } finally {
    for (const generation of ['old', 'replacement', 'refused']) writeFileSync(record(generation, 'release'), 'release');
    await Promise.allSettled(resources.map(leases => leases.release()));
    await registry.dispose();
    await provider.dispose();
    for (const assembled of tools) assembled.dispose();
    baseTools.dispose();
  }
});
