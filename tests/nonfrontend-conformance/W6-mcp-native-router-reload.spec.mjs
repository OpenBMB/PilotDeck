import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createLocalGateway } from '../../src/cli/createLocalGateway.ts';
import { SessionRouter } from '../../src/gateway/SessionRouter.ts';
import { DEFAULT_MODEL_CAPABILITIES } from '../../src/model/protocol/capabilities.ts';

const worker = fileURLToPath(new URL('./W6-mcp-native-registry-worker.mjs', import.meta.url));
const alive = pid => {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === 'ESRCH') return false; throw error; }
};
async function waitForFile(file) {
  const deadline = Date.now() + 5000;
  while (!existsSync(file)) {
    assert.ok(Date.now() < deadline, 'missing Router observation: ' + file);
    await delay(10);
  }
  return JSON.parse(readFileSync(file, 'utf8'));
}

for (const refusal of [false, true]) {
  test(`W6 native Router dirty MCP reload ${refusal ? 'rolls back rejected publication before explicit retry' : 'publishes only after original Handle release'}`, async () => {
    const mode = refusal ? 'refusal' : 'success';
    const root = join(process.env.W6_ARTIFACT_ROOT, 'native-router-' + mode);
    mkdirSync(join(root, '.pilotdeck'), { recursive: true });
    const pilotHome = join(root, 'pilot-home');
    mkdirSync(pilotHome);
    const config = 'schemaVersion: 1\nagent: { model: test/test }\nrouter: { enabled: false, stats: { enabled: false } }\nextension: { builtinPluginsEnabled: { funasr: false } }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n';
    for (const directory of [root, pilotHome]) writeFileSync(join(directory, 'pilotdeck.yaml'), config);
    const configure = generation => writeFileSync(join(root, '.pilotdeck/mcp.json'), JSON.stringify({
      mcpServers: { fixture: { command: process.execPath, args: [worker, root, generation], perSession: true } },
    }));
    configure('old');
    const toolRegistries = [];
    const model = { async *stream() { assert.fail('no model execution'); }, async complete() { assert.fail('no model execution'); },
      getCapabilities: () => DEFAULT_MODEL_CAPABILITIES, getMultimodal: () => ({ input: ['text'] }),
      getProviderProtocol: () => 'openai', getProviderBaseUrl: () => undefined };
    const local = createLocalGateway({ projectRoot: root, pilotHome, builtinPlugins: [],
      env: { ...process.env, PILOTDECK_TELEMETRY_DISABLED: '1' }, __testModelFactory: () => model,
      __testAgentLoopFactory: input => {
        toolRegistries.push(input.dependencies.tools.registry);
        return { snapshotFileState: () => ({}), async *run() { assert.fail('no turn'); } };
      } });
    const publicationFailure = new Error('original replacement setup refused');
    let setupCalls = 0;
    const setupHandles = [];
    const router = new SessionRouter({ idleSweepIntervalMs: 0,
      createSession: context => local.registry.createSession(context),
      recreateSession: (context, previous, release) => local.registry.recreateSession(context, previous, release),
      setupSession: (_context, handle) => {
        setupHandles.push(handle);
        if (++setupCalls === 2 && refusal) throw publicationFailure;
      } });
    const context = { sessionKey: 'native-router', projectKey: root, channelKey: 'test' };
    const record = (generation, name) => join(root, generation + '-' + name);
    const pids = [];
    let reloading;
    try {
      await local.ready;
      const oldRuntime = local.registry.resolve(root);
      const old = await router.getOrCreate(context);
      const oldIdentity = await waitForFile(record('old', 'ready.json'));
      pids.push(oldIdentity.pid);
      assert.equal(router.agents.get(context.sessionKey), old);
      configure('replacement');
      local.registry.invalidate(root);
      const replacementRuntime = local.registry.resolve(root);
      assert.equal(router.markProjectDirty(root, 'native_mcp_changed'), 1);
      let settled = false;
      reloading = router.getOrCreate(context).then(handle => { settled = true; return { handle }; }, error => { settled = true; return { error }; });
      await waitForFile(record('old', 'eof.json'));
      assert.equal(settled, false);
      assert.equal(old.state, 'draining');
      assert.equal(router.agents.get(context.sessionKey), old);
      assert.equal(router.cachedSessionCount(), 1);
      assert.equal(setupCalls, 1);
      assert.equal(oldRuntime.sessionLeases, 1);
      assert.equal(replacementRuntime.sessionLeases, 0);
      assert.equal(existsSync(record('replacement', 'ready.json')), false);
      const held = { oldState: old.state, directoryIsOld: router.agents.get(context.sessionKey) === old,
        cached: router.cachedSessionCount(), oldLeases: oldRuntime.sessionLeases,
        newLeases: replacementRuntime.sessionLeases, setupCalls, oldPidLive: alive(oldIdentity.pid) };
      writeFileSync(record('old', 'release'), 'release');
      const replacementIdentity = await waitForFile(record('replacement', 'ready.json'));
      pids.push(replacementIdentity.pid);
      let refusalObservation;
      if (refusal) {
        await waitForFile(record('replacement', 'eof.json'));
        assert.equal(settled, false, 'setup refusal must await native candidate cleanup');
        assert.equal(setupHandles[1].state, 'draining');
        assert.equal(replacementRuntime.sessionLeases, 1);
        assert.equal(router.agents.get(context.sessionKey), old);
        assert.equal(old.state, 'disposed');
        assert.equal(alive(replacementIdentity.pid), true);
        writeFileSync(record('replacement', 'release'), 'release');
        const failed = await reloading;
        assert.equal(failed.error, publicationFailure);
        assert.equal(setupHandles[1].state, 'disposed');
        assert.equal(router.agents.get(context.sessionKey), undefined);
        assert.equal(router.cachedSessionCount(), 0);
        assert.equal(replacementRuntime.sessionLeases, 0);
        assert.equal(alive(replacementIdentity.pid), false);
        refusalObservation = { exactError: true, candidateState: setupHandles[1].state,
          cached: 0, directoryEmpty: true, candidatePidLive: false, leases: 0 };
        configure('retry');
        local.registry.invalidate(root);
        reloading = router.getOrCreate(context).then(handle => ({ handle }));
      }
      const result = await reloading;
      assert.ok(result.handle);
      const current = result.handle;
      const generation = refusal ? 'retry' : 'replacement';
      const identity = refusal ? await waitForFile(record('retry', 'ready.json')) : replacementIdentity;
      if (refusal) pids.push(identity.pid);
      assert.notEqual(current, old);
      assert.equal(router.agents.get(context.sessionKey), current);
      assert.equal(router.cachedSessionCount(), 1);
      assert.equal(old.state, 'disposed');
      assert.equal(alive(oldIdentity.pid), false);
      assert.equal(oldRuntime.sessionLeases, 0);
      const tool = toolRegistries.at(-1).get('mcp__fixture__identity');
      const output = await tool.execute({}, { abortSignal: new AbortController().signal });
      assert.deepEqual(JSON.parse(output.content[0].text), identity);
      const closing = router.close(context.sessionKey);
      await waitForFile(record(generation, 'eof.json'));
      assert.equal(current.state, 'draining');
      assert.equal(alive(identity.pid), true);
      writeFileSync(record(generation, 'release'), 'release');
      await closing;
      assert.equal(current.state, 'disposed');
      assert.equal(router.agents.get(context.sessionKey), undefined);
      assert.equal(router.cachedSessionCount(), 0);
      assert.ok(pids.every(pid => !alive(pid)));
      await router.shutdown();
      const evidence = { mode, pids, held, refusalObservation,
        published: { generation, identity, exactDirectoryHandle: true },
        final: { cached: router.cachedSessionCount(), directorySize: router.agents.size, pidsLive: pids.map(alive),
          projectLeases: local.registry.resolve(root).sessionLeases },
        boundary: 'Actual SessionRouter wired to original local Gateway registry/factory/Handle/native storage/project leases/default stdio MCP. Controlled setup refusal and nonexecuting loop/model. Separate Router instance with production callbacks; not the hidden createLocalGateway Router, Gateway turn, remote provider/business commit, hostile process tree or cross-OS proof.' };
      writeFileSync(join(root, 'evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
      console.log('W6_NATIVE_ROUTER_MCP ' + JSON.stringify(evidence));
    } finally {
      for (const generation of ['old', 'replacement', 'retry']) writeFileSync(record(generation, 'release'), 'release');
      await reloading?.catch(() => undefined);
      await router.shutdown();
      await local.dispose();
    }
  });
}
