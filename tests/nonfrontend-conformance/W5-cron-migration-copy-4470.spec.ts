import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { migrateCronStores } from '../../src/cron/storage/CronStoreMigration.js';
import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
for (const partial of [false, true]) {
  test(`W5 4470 native Cron migration permission fallback ${partial ? 'partial copy refusal exposes retained prefix on explicit retry' : 'copies merged events and removes source once'}`, async () => {
    const home = await mkdtemp(join(root!, 'cron-copy-')), projectKey = join(home, 'project');
    const paths = resolveCronPaths({ pilotHome: home, projectKey }), legacy = join(paths.rootDir, 'projects', 'legacy');
    const sourceTasks = join(legacy, 'tasks.json'), sourceRuns = join(legacy, 'run-history.jsonl');
    const sourceEvent = join(legacy, 'runs', 'run.events.jsonl'), targetEvent = join(paths.runsDir, 'run.events.jsonl');
    const lock = join(paths.rootDir, '.store-migration.lock'), marker = join(paths.rootDir, 'store-migration-v1.json');
    const timestamp = '2026-10-24T00:00:00Z';
    const task = { schemaVersion: 1, taskId: 'task', projectKey, message: 'Original', status: 'scheduled', revision: 7,
      schedule: { type: 'once', runAt: '2099-01-01T00:00:00Z' }, sessionKey: 'cron:task', channelKey: 'cli', createdAt: timestamp, updatedAt: timestamp };
    const run = { schemaVersion: 1, runId: 'run', taskId: 'task', projectKey, startedAt: timestamp, finishedAt: timestamp, outcome: 'completed' };
    const original = JSON.stringify({ runId: 'run', event: { type: 'turn_started', original: true } });
    const existing = JSON.stringify({ runId: 'run', event: { type: 'turn_completed', targetOnly: true } });
    await mkdir(join(legacy, 'runs'), { recursive: true }); await mkdir(paths.runsDir, { recursive: true });
    await writeFile(sourceTasks, JSON.stringify({ schemaVersion: 1, tasks: [task] }));
    await writeFile(sourceRuns, JSON.stringify(run) + '\n'); await writeFile(sourceEvent, original + '\n');
    await writeFile(targetEvent, existing + '\n');
    const originalMtime = (await stat(sourceEvent)).mtimeMs;
    const nativeRename = fs.promises.rename, nativeCopy = fs.promises.copyFile;
    const refusal = Object.assign(new Error('original partial copy refusal'), { code: 'EIO' });
    const permission = Object.assign(new Error('original rename permission refusal'), { code: 'EACCES' });
    const prefix = '{partial-copy'; let renames = 0, copies = 0;
    fs.promises.rename = (async (...args: Parameters<typeof fs.promises.rename>) => {
      if (String(args[1]) === targetEvent) { renames++; throw permission; }
      return nativeRename(...args);
    }) as typeof fs.promises.rename;
    fs.promises.copyFile = (async (...args: Parameters<typeof fs.promises.copyFile>) => {
      if (String(args[1]) === targetEvent) {
        copies++; assert.equal(await readFile(String(args[0]), 'utf8'), existing + '\n' + original + '\n');
        if (partial) { await writeFile(targetEvent, prefix); throw refusal; }
      }
      return nativeCopy(...args);
    }) as typeof fs.promises.copyFile;
    syncBuiltinESMExports();
    try {
      if (partial) {
        await assert.rejects(migrateCronStores({ pilotHome: home }), error => error === refusal);
        assert.equal(await readFile(targetEvent, 'utf8'), prefix);
        assert.equal(await readFile(sourceEvent, 'utf8'), original + '\n');
        assert.equal((await stat(sourceEvent)).mtimeMs, originalMtime);
        assert.equal(fs.existsSync(marker), false); assert.equal(fs.existsSync(lock), false);
        assert.deepEqual(JSON.parse(await readFile(sourceTasks, 'utf8')).tasks, [task]);
        const temps = (await readdir(paths.runsDir)).filter(f => f.endsWith('.tmp')); assert.equal(temps.length, 1);
        assert.equal(await readFile(join(paths.runsDir, temps[0]!), 'utf8'), existing + '\n' + original + '\n');
      } else {
        await migrateCronStores({ pilotHome: home });
        assert.equal(await readFile(targetEvent, 'utf8'), existing + '\n' + original + '\n');
        assert.equal(fs.existsSync(sourceEvent), false); assert.equal(fs.existsSync(lock), false);
        assert.equal(JSON.parse(await readFile(marker, 'utf8')).version, 1);
        assert.deepEqual((await readdir(paths.runsDir)).filter(f => f.endsWith('.tmp')), []);
      }
      assert.equal(renames, 1); assert.equal(copies, 1);
      fs.promises.rename = nativeRename; fs.promises.copyFile = nativeCopy; syncBuiltinESMExports();
      await migrateCronStores({ pilotHome: home });
      const finalRaw = partial ? prefix + '\n' + original + '\n' : existing + '\n' + original + '\n';
      assert.equal(await readFile(targetEvent, 'utf8'), finalRaw);
      assert.equal(fs.existsSync(sourceEvent), false); assert.equal(fs.existsSync(lock), false);
      assert.equal(JSON.parse(await readFile(marker, 'utf8')).version, 1);
      assert.deepEqual(JSON.parse(await readFile(paths.tasksFile, 'utf8')).tasks, [task]);
      assert.deepEqual((await readFile(paths.runHistoryFile, 'utf8')).trim().split('\n').map(line => JSON.parse(line)), [run]);
      await migrateCronStores({ pilotHome: home }); assert.equal(await readFile(targetEvent, 'utf8'), finalRaw);
      if (partial) assert.equal(finalRaw.includes(existing), false);
      console.log(JSON.stringify({ partial, renames, copies, exactRefusal: partial, explicitRetry: true,
        targetOnlyEventRetained: !partial, invalidPrefixRetained: partial, lockReleased: true }));
    } finally { fs.promises.rename = nativeRename; fs.promises.copyFile = nativeCopy; syncBuiltinESMExports(); }
  });
}
