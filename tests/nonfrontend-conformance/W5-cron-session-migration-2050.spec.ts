import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import type { CronTask } from '../../src/cron/protocol/types.js';
import { SessionConfigOverrides, UNATTENDED_SESSION_EXCLUDED_TOOLS } from '../../src/always-on/runtime/SessionConfigOverrides.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const now = new Date('2026-10-23T00:00:00Z');

for (const refusal of ['close', 'write'] as const) {
  test('W5 2050 Cron native legacy session migration ' + refusal + ' refusal preserves retry identity and cold policy cleanup', async () => {
    const home = await mkdtemp(join(root, 'cron-session-migration-')), projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), store = new CronTaskStore(paths);
    const legacy: CronTask = { schemaVersion: 1, taskId: 'legacy-task', message: 'Future local task', status: 'scheduled',
      projectKey, sessionKey: 'original-chat-session', channelKey: 'original-channel', revision: 7, timezone: 'UTC',
      schedule: { type: 'once', runAt: '2026-10-24T00:00:00Z' }, nextRunAt: '2026-10-24T00:00:00Z',
      createdAt: now.toISOString(), updatedAt: '2026-10-22T00:00:00.000Z' };
    await store.putTask(legacy);
    const nativeLegacy = await store.getTask(legacy.taskId); assert.ok(nativeLegacy);
    const originalBytes = await readFile(paths.tasksFile, 'utf8'), originalMtime = (await stat(paths.tasksFile)).mtimeMs;
    const overrides = new SessionConfigOverrides(); overrides.set(legacy.sessionKey, { canPrompt: true });
    const closes: { sessionKey: string; reason?: string }[] = [], original = new Error('original migration ' + refusal + ' refusal');
    const put = store.putTask.bind(store); let writes = 0, refuseWrite = refusal === 'write';
    store.putTask = async value => { writes++; if (refuseWrite) throw original; return put(value); };
    const runtime = new CronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey, store, sessionOverrides: overrides,
      now: () => now, skipToolCreation: true, logger: { info() {}, warn() {} } });
    runtime.bindAgentGateway({ async *submitTurn() { assert.fail('Migration must not dispatch'); }, async abortTurn() { assert.fail('No active run'); },
      async closeSession(input) { closes.push(input); if (refusal === 'close' && input.reason === 'cron/legacy-session-migrated') throw original; } });
    try {
      if (refusal === 'write') {
        await assert.rejects(runtime.start(), error => error === original);
        assert.equal(await readFile(paths.tasksFile, 'utf8'), originalBytes);
        assert.equal((await stat(paths.tasksFile)).mtimeMs, originalMtime);
        assert.equal(overrides.get(legacy.sessionKey), undefined);
        assert.equal(overrides.get('cron:legacy-task'), undefined);
        refuseWrite = false;
      }
      await runtime.start();
      const migrated = await new CronTaskStore(paths).getTask(legacy.taskId);
      assert.deepEqual(migrated, { ...nativeLegacy, sessionKey: 'cron:legacy-task', channelKey: 'cron', revision: 8, updatedAt: now.toISOString() });
      assert.equal(overrides.get(legacy.sessionKey), undefined);
      assert.deepEqual(overrides.get('cron:legacy-task'), { permissionMode: 'bypassPermissions', bypassAvailable: true,
        canPrompt: false, excludeTools: [...UNATTENDED_SESSION_EXCLUDED_TOOLS] });
      assert.deepEqual(closes.map(({ sessionKey, reason }) => ({ sessionKey, reason })), [
        ...Array.from({ length: refusal === 'write' ? 2 : 1 }, () => ({ sessionKey: legacy.sessionKey, reason: 'cron/legacy-session-migrated' })),
        { sessionKey: 'cron:legacy-task', reason: 'cron/unattended-policy-refresh' },
      ]);
      assert.equal(writes, refusal === 'write' ? 2 : 1);
      const before = await readFile(paths.tasksFile, 'utf8'), mtime = (await stat(paths.tasksFile)).mtimeMs;
      await runtime.start(); assert.equal(await readFile(paths.tasksFile, 'utf8'), before); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
      await runtime.stop(); assert.equal(overrides.get('cron:legacy-task'), undefined);
      assert.equal(closes.at(-1)?.reason, 'cron/task-finished');
      assert.equal(await readFile(paths.tasksFile, 'utf8'), before); assert.equal((await stat(paths.tasksFile)).mtimeMs, mtime);
    } finally { refuseWrite = false; await runtime.stop(); }
  });
}
