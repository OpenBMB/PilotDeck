import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import type { CronTaskStorePort } from '../../src/cron/runtime/CronProjectStorageProvider.js';

for (const selected of ['native', 'no-lock'] as const) test(`W5 Cron selected ${selected} storage declares optional execution ownership and fallback`, async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'cron-lock-metadata-')), projectKey = join(home, 'project');
  const native = new CronTaskStore(resolveCronPaths({ pilotHome: home, projectKey }));
  const injected: CronTaskStorePort = {
    listTasks: native.listTasks.bind(native), putTask: native.putTask.bind(native), updateTask: native.updateTask.bind(native),
    deleteTask: native.deleteTask.bind(native), appendRun: native.appendRun.bind(native), listRuns: native.listRuns.bind(native),
    appendRunEvent: native.appendRunEvent.bind(native),
  };
  const runtime = new CronRuntime({ pilotHome: home, projectKey, config: defaultCronConfig(), skipToolCreation: true,
    ...(selected === 'no-lock' ? { store: injected } : {}) });
  try {
    const consumer = runtime.moduleAssembly.find(record => record.moduleId === 'CronControlPort')!;
    const dependency = consumer.requires.find(value => value.port === 'CronTaskStorePort')!;
    const provider = runtime.moduleAssembly.find(record => record.instanceId === dependency.providerId)!;
    const port = provider.provides.find(value => value.port === 'CronTaskStorePort')!;
    assert.equal(port.capabilities.includes('withTaskExecutionLock'), selected === 'native');
    assert.equal(port.methods.includes('withTaskExecutionLock'), selected === 'native');
    assert.deepEqual(consumer.optionalCapabilities.map(value => value.capability), ['withTaskExecutionLock']);
    assert.match(consumer.optionalCapabilities[0]!.defaultBehavior, /running tasks are retained/);
    assert.equal(consumer.optionalCapabilities[0]!.providerId, provider.instanceId);
  } finally { await runtime.stop(); }
});
