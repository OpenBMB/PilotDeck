import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { migrateCronStores } from '../../src/cron/storage/CronStoreMigration.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';
import { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
test('W5 4440 Cron migration completion marker does not certify refused source event cleanup or later retry cleanup', async () => {
  const home = await mkdtemp(join(root!, 'cron-migration-unlink-')), projectKey = join(home, 'project');
  const paths = resolveCronPaths({ pilotHome: home, projectKey }), legacy = join(paths.rootDir, 'projects', 'legacy');
  const source = join(legacy, 'runs', 'original-run.events.jsonl'), target = join(paths.runsDir, 'original-run.events.jsonl');
  const timestamp = '2026-10-23T00:00:00Z';
  const task = { schemaVersion: 1, taskId: 'original-task', message: 'Original', projectKey, status: 'scheduled', revision: 4,
    schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' }, sessionKey: 'cron:original-task', channelKey: 'cli', createdAt: timestamp, updatedAt: timestamp };
  const run = { schemaVersion: 1, runId: 'original-run', taskId: task.taskId, projectKey, sessionKey: task.sessionKey,
    startedAt: timestamp, finishedAt: timestamp, outcome: 'completed' };
  const event = JSON.stringify({ schemaVersion: 1, runId: run.runId, event: { type: 'turn_started', runId: run.runId } }) + '\n';
  await mkdir(join(legacy, 'runs'), { recursive: true });
  await writeFile(join(legacy, 'tasks.json'), JSON.stringify({ schemaVersion: 1, tasks: [task] }));
  await writeFile(join(legacy, 'run-history.jsonl'), JSON.stringify(run) + '\n'); await writeFile(source, event);
  const sourceMtime = (await stat(source)).mtimeMs, refusal = Object.assign(new Error('original source event unlink refusal'), { code: 'EIO' });
  const nativeUnlink = fs.promises.unlink; let attempts = 0; const warnings: Array<Record<string, unknown> | undefined> = [];
  fs.promises.unlink = (async (...args: Parameters<typeof fs.promises.unlink>) => {
    if (String(args[0]) === source) { attempts++; throw refusal; }
    return nativeUnlink(...args);
  }) as typeof fs.promises.unlink;
  syncBuiltinESMExports();
  try {
    await migrateCronStores({ pilotHome: home, logger: { info() {}, warn(_message, data) { warnings.push(data); } } });
    assert.equal(attempts, 1); assert.ok(warnings.some(w => w?.operation === 'src/cron/storage/CronStoreMigration.ts:312 migrateRunEvents'
      && (w.error as { code?: string } | undefined)?.code === 'EIO'));
    assert.equal(fs.existsSync(join(paths.rootDir, '.store-migration.lock')), false);
    assert.equal(JSON.parse(await readFile(join(paths.rootDir, 'store-migration-v1.json'), 'utf8')).version, 1);
    assert.equal(await readFile(source, 'utf8'), event); assert.equal((await stat(source)).mtimeMs, sourceMtime);
    assert.equal(await readFile(target, 'utf8'), event);
    assert.deepEqual(JSON.parse(await readFile(join(legacy, 'tasks.json'), 'utf8')).tasks, []);
    assert.equal(await readFile(join(legacy, 'run-history.jsonl'), 'utf8'), '');
    fs.promises.unlink = nativeUnlink; syncBuiltinESMExports();
    await migrateCronStores({ pilotHome: home });
    assert.equal(await readFile(source, 'utf8'), event); assert.equal((await stat(source)).mtimeMs, sourceMtime);
    assert.equal(await readFile(target, 'utf8'), event); assert.equal(attempts, 1);
    assert.equal((await new CronTaskStore(paths).listTasks()).length, 1); assert.equal((await new CronTaskStore(paths).listRuns()).length, 1);
    console.log(JSON.stringify({ refusedSourceUnlinks: attempts, refusalCodeLogged: 'EIO', migrationResolved: true,
      markerVersion: 1, destinationEvent: 'original-once', sourceEvent: 'retained-orphan', laterRetryCleanup: false }));
  } finally { fs.promises.unlink = nativeUnlink; syncBuiltinESMExports(); }
});
