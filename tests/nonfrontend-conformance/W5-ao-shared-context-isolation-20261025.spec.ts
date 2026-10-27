import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import type { AlwaysOnAgentGatewayPort } from '../../src/always-on/runtime/AlwaysOnAgentGatewayPort.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { createAlwaysOnReportTool, type AlwaysOnReportOutput } from '../../src/always-on/tool/AlwaysOnReportTool.js';
import { createDefaultPermissionContext } from '../../src/permission/index.js';
import { ToolRuntime } from '../../src/tool/execution/ToolRuntime.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';
import type { PilotDeckToolRuntimeContext } from '../../src/tool/protocol/types.js';

const root = process.env.W5_ARTIFACT_ROOT;
assert.ok(root);

const gate = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
};

async function fixture(projectName: string, home: string, contexts: AlwaysOnRunContextRegistry, overrides: SessionConfigOverrides) {
  const projectKey = join(home, projectName);
  await mkdir(projectKey);
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const now = new Date('2026-10-25T00:00:00Z');
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', `# ${projectName} plan`);
  await storage.planStore.upsert({
    id: 'plan', title: `${projectName} plan`, createdAt: now.toISOString(), status: 'ready',
    summary: 'bounded context isolation', rationale: 'bounded context isolation', dedupeKey: projectName,
    sourceRunId: `seed-${projectName}`, planFilePath,
  });
  const config = defaultAlwaysOnConfig();
  const runtime = createAlwaysOnRuntime({
    config, pilotHome: home, projectKey, now: () => now,
    uuid: () => 'shared-parent', alwaysOnStorageProvider: { create: () => storage },
    runContexts: contexts, sessionOverrides: overrides, skipToolCreation: true,
    logger: { info() {}, warn() {} },
  });
  return { projectKey, storage, runtime };
}

test('W5 shared Always-On contexts isolate projects across per-runtime stop and late tool refusal', async () => {
  const home = await mkdtemp(join(root!, 'ao-shared-context-isolation-'));
  const contexts = new AlwaysOnRunContextRegistry();
  const overrides = new SessionConfigOverrides();
  const a = await fixture('project-a', home, contexts, overrides);
  const b = await fixture('project-b', home, contexts, overrides);
  const registry = new ToolRegistry();
  registry.register(createAlwaysOnReportTool({ runContexts: contexts, now: () => new Date('2026-10-25T00:00:00Z') }));
  const toolRuntime = new ToolRuntime(registry, { async decide() {
    return { type: 'allow', reason: { type: 'runtime', message: 'shared context isolation' } };
  } });
  const entered = { a: gate(), b: gate() };
  const release = { a: gate(), b: gate() };
  const contextsByProject = new Map<string, PilotDeckToolRuntimeContext>();
  const calls: string[] = [];
  const gateway: AlwaysOnAgentGatewayPort = {
    async *submitTurn(input) {
      const project = input.sessionKey.includes('/project-a:') ? 'a' : 'b';
      if (input.runId?.endsWith('.report')) {
        const projectKey = project === 'a' ? a.projectKey : b.projectKey;
        const context: PilotDeckToolRuntimeContext = {
          sessionId: input.sessionKey, turnId: input.runId ?? '', cwd: projectKey,
          permissionMode: 'bypassPermissions', now: () => new Date('2026-10-25T00:00:00Z'),
          permissionContext: createDefaultPermissionContext({ cwd: projectKey, mode: 'bypassPermissions', bypassAvailable: true }),
        };
        contextsByProject.set(project, context);
        const result = await toolRuntime.execute({ id: `${project}-report`, name: 'always_on_report', input: { content: `# ${project} report` } }, context);
        assert.equal(result.type, 'success');
        if (result.type === 'success') {
          assert.equal(result.toolCallId, `${project}-report`);
          assert.equal(result.toolName, 'always_on_report');
          assert.equal((result.data as AlwaysOnReportOutput).ok, true);
        }
        calls.push(`${project}:initial`);
        entered[project].resolve();
        await release[project].promise;
      }
      yield { type: 'turn_completed' as const, usage: {}, resultType: 'success' as const, finishReason: 'completed' };
    },
    async abortTurn() { assert.fail('No abort expected'); },
    async closeSession() {},
  };
  a.runtime.bindAgentGateway(gateway);
  b.runtime.bindAgentGateway(gateway);
  const runA = a.runtime.rerunPlan({ projectKey: a.projectKey, planId: 'plan' });
  const runB = b.runtime.rerunPlan({ projectKey: b.projectKey, planId: 'plan' });
  try {
    await Promise.all([entered.a.promise, entered.b.promise]);
    const contextA = contextsByProject.get('a');
    const contextB = contextsByProject.get('b');
    assert.ok(contextA); assert.ok(contextB);
    assert.equal(contextA.cwd, a.projectKey);
    assert.equal(contextB.cwd, b.projectKey);
    assert.equal(contexts.get(contextA.sessionId)?.projectKey, a.projectKey);
    assert.equal(contexts.get(contextB.sessionId)?.projectKey, b.projectKey);

    const stoppingA = a.runtime.stop();
    release.a.resolve();
    await stoppingA;
    assert.equal(contexts.get(contextA.sessionId), undefined, 'stopping project A removes only A context');
    assert.equal(contexts.get(contextB.sessionId)?.projectKey, b.projectKey, 'project B context survives project A stop');
    const lateA = await toolRuntime.execute({ id: 'late-a', name: 'always_on_report', input: { content: '# late A' } }, contextA);
    assert.equal(lateA.type, 'error');
    if (lateA.type === 'error') assert.match(lateA.error.message, /outside of an Always-On report or execution turn/);
    const liveB = await toolRuntime.execute({ id: 'live-b', name: 'always_on_report', input: { content: '# live B' } }, contextB);
    assert.equal(liveB.type, 'success', 'project B tool remains admitted while B is active');
    assert.equal(contexts.get(contextB.sessionId)?.projectKey, b.projectKey);

    await runA;
    const stoppingB = b.runtime.stop();
    release.b.resolve();
    await stoppingB;
    assert.equal(contexts.get(contextB.sessionId), undefined, 'stopping project B removes B context');
    const lateB = await toolRuntime.execute({ id: 'late-b', name: 'always_on_report', input: { content: '# late B' } }, contextB);
    assert.equal(lateB.type, 'error');
    if (lateB.type === 'error') assert.match(lateB.error.message, /outside of an Always-On report or execution turn/);
    await runB;
    assert.deepEqual([...calls].sort(), ['a:initial', 'b:initial']);
    assert.deepEqual(contexts.list(), []);
    assert.equal((await a.storage.planStore.getRecord('plan'))?.status, 'completed');
    assert.equal((await b.storage.planStore.getRecord('plan'))?.status, 'completed');
  } finally {
    release.a.resolve(); release.b.resolve();
    await Promise.allSettled([runA, runB, a.runtime.stop(), b.runtime.stop()]);
    registry.dispose();
  }
});
