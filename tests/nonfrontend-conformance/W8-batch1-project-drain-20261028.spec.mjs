import assert from 'node:assert/strict';
import {once} from 'node:events';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {createProjectUpdateScheduler} from '../../ui/server/projectUpdateScheduler.js';

test('W8 batch1 scheduler disposal waits original admitted filesystem scan and fences queued publication', {timeout: 5000}, async () => {
  const root = process.env.W8_ARTIFACT_ROOT;
  const directory = path.join(root, 'project-scan'); fs.mkdirSync(directory);
  let enter, release;
  const entered = new Promise(done => {enter = done;});
  const held = new Promise(done => {release = done;});
  const publications = [], errors = [];
  let scans = 0;
  const scheduler = createProjectUpdateScheduler({debounceMs: 1,
    async scan() {scans++; const files = await fsp.readdir(directory); enter(); await held; return files;},
    publish: (...args) => publications.push(args), onError: error => errors.push(error)});
  const watcher = fs.watch(directory, () => scheduler.schedule('filesystem-change'));
  try {
    const changed = once(watcher, 'change'); fs.writeFileSync(path.join(directory, 'project.txt'), 'source'); await changed;
    await entered;
    scheduler.schedule('queued-before-stop');
    const stopping = scheduler.dispose();
    assert.ok(stopping && typeof stopping.then === 'function', 'dispose must expose completion of its admitted scan');
    assert.equal(scheduler.dispose(), stopping, 'repeat disposal joins original completion');
    let settled = false; stopping.then(() => {settled = true;});
    await new Promise(setImmediate); assert.equal(settled, false);
    scheduler.schedule('after-stop'); release(); await stopping;
    assert.equal(scans, 1); assert.deepEqual(publications, []); assert.deepEqual(errors, []);
    fs.writeFileSync(path.join(root, 'project-scan-drain.json'), JSON.stringify({scans, publications, errors,
      nativeWatch: true, nativeRead: true, heldOriginalCompletion: true, repeatDisposeJoined: true,
      limit: 'Scheduler admitted read completion, not all project service or whole Web process resources'}, null, 2));
  } finally {release(); watcher.close(); await scheduler.dispose();}
});
