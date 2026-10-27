import assert from 'node:assert/strict';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createNativeAlwaysOnProjectStorageProvider } from '../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const gate = () => {
  let release!: () => void;
  return { entered: new Promise<void>(resolve => { release = resolve; }), release };
};

test('W5 Always-On rerun retains admitted plan identity across a held native read', async () => {
  const home = await mkdtemp(join(root!, 'ao-rerun-snapshot-'));
  const projectKey = join(home, 'project');
  await mkdir(projectKey, { recursive: true });
  const storage = createNativeAlwaysOnProjectStorageProvider().create({ pilotHome: home, projectKey });
  const planFilePath = await storage.planStore.writePlanMarkdown('plan', '# Original rerun plan');
  await storage.planStore.upsert({ id: 'plan', title: 'Original', createdAt: '2026-10-25T00:00:00.000Z', status: 'ready',
    summary: 'Local', rationale: 'Local', dedupeKey: 'rerun-snapshot', sourceRunId: 'seed', planFilePath });
  const entered = gate();
  const originalGetRecord = storage.planStore.getRecord.bind(storage.planStore);
  let firstRead = true;
  storage.planStore.getRecord = async id => {
    const result = await originalGetRecord(id);
    if (firstRead) { firstRead = false; (entered as { release: () => void }).release(); await held.promise; }
    return result;
  };
  const held = gate();
  let serial = 0;
  const submitted: string[] = [];
  const runtime = createAlwaysOnRuntime({
    config: defaultAlwaysOnConfig(),
    pilotHome: home,
    projectKey,
    now: () => new Date('2026-10-25T00:00:00.000Z'),
    uuid: () => `rerun-${++serial}`,
    alwaysOnStorageProvider: { create: () => storage },
    skipToolCreation: true,
    logger: { info() {}, warn() {} },
  });
  runtime.bindAgentGateway({
    async *submitTurn(input) {
      submitted.push(input.runId!);
      yield { type: 'turn_completed', usage: {}, resultType: 'success', finishReason: 'completed' };
    },
    async abortTurn() { assert.fail('No abort expected'); },
    async closeSession() {},
  });
  const input = { projectKey, planId: 'plan' };
  const pending = runtime.rerunPlan(input);
  try {
    await entered.entered;
    input.planId = 'missing-after-admission';
    held.release();
    const result = await pending;
    assert.equal(result.error, undefined);
    assert.deepEqual(submitted, ['rerun-1.workspace', 'rerun-1.execute', 'rerun-1.report']);
    assert.equal((await storage.planStore.getRecord('plan'))?.status, 'completed_no_report');
    assert.equal(await storage.planStore.getRecord('missing-after-admission'), undefined);
  } finally {
    held.release();
    await Promise.allSettled([pending]);
    await runtime.stop();
  }
});
