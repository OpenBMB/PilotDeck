import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createCronRuntime} from '../../src/cron/runtime/CronRuntime.ts';
import {defaultCronConfig} from '../../src/cron/config/parseCronConfig.ts';
import {CronTaskStore} from '../../src/cron/storage/CronTaskStore.ts';
import {resolveCronPaths} from '../../src/cron/storage/CronPaths.ts';

const [pilotHome, projectKey, mode] = process.argv.slice(2);
const paths = resolveCronPaths({pilotHome, projectKey});
const store = new CronTaskStore(paths);
const schedule = {type: 'once', runAt: '2099-01-01T00:00:00Z'};
const keepAlive = setInterval(() => undefined, 1000);
let runtime;
try {
  const original = await store.getTask('original');
  if (mode === 'cold') {
    assert.equal(original.revision, 2);
    assert.equal(original.message, 'alias-successor');
    assert.deepEqual(await store.listRuns(), []);
    process.send({phase: 'cold', pid: process.pid, task: original, paths});
  } else {
    assert.equal(original.revision, 0);
    const go = once(process, 'message');
    process.send({phase: 'ready', pid: process.pid, paths, original});
    await go;
    if (mode === 'owner') {
      const write = store.writeTaskFile.bind(store);
      store.writeTaskFile = async file => {
        const release = once(process, 'message');
        process.send({phase: 'held', pid: process.pid});
        await release;
        await write(file);
      };
    }
    runtime = createCronRuntime({pilotHome, projectKey, store, config: defaultCronConfig(), skipToolCreation: true});
    process.send({phase: 'attempting', pid: process.pid});
    const result = await runtime.updateTask({projectKey, taskId: 'original', expectedRevision: 0, message: mode, schedule});
    let successor;
    if (mode === 'alias') {
      assert.deepEqual(result, {updated: false, reason: 'conflict'});
      const committed = await store.getTask('original');
      assert.equal(committed.revision, 1);
      assert.equal(committed.message, 'owner');
      successor = await runtime.updateTask({projectKey, taskId: 'original', expectedRevision: 1,
        message: 'alias-successor', schedule});
      assert.equal(successor.updated, true);
    } else assert.equal(result.updated, true);
    await runtime.stop();
    process.send({phase: 'done', pid: process.pid, result, successor, final: await store.getTask('original')});
  }
} finally {
  await runtime?.stop();
  clearInterval(keepAlive);
  process.disconnect();
}
