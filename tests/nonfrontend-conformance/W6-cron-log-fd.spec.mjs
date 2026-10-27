import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { closeSync, fstatSync, mkdtempSync, openSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { startCronDaemonDetached } from '../../ui/server/services/cron-daemon-startup.js';

const root = process.env.W6_ARTIFACT_ROOT;
assert.ok(root, 'W6 artifact root required');

for (const outcome of ['spawned', 'spawn-throws']) {
  test(`cron launcher releases its parent log descriptor after ${outcome}`, () => {
    const directory = mkdtempSync(join(root, 'cron-fd-'));
    const logPath = join(directory, 'daemon.log');
    const fd = openSync(logPath, 'a');
    const child = new EventEmitter();
    let unrefs = 0;
    child.unref = () => { unrefs++; };
    let calls = 0;
    try {
      const result = startCronDaemonDetached({
        buildCronDaemonSpawnCommandFn: () => ({ command: 'unused-fixture', args: ['serve'] }),
        openLogFdFn: () => ({ fd, logPath }),
        spawnFn: (command, args, options) => {
          calls++;
          assert.equal(command, 'unused-fixture');
          assert.deepEqual(args, ['serve']);
          assert.deepEqual(options.stdio, ['ignore', fd, fd]);
          assert.ok(fstatSync(fd).isFile(), 'descriptor available at spawn admission');
          if (outcome === 'spawn-throws') throw new Error('fixture spawn rejection');
          return child;
        },
      });
      assert.equal(calls, 1);
      assert.equal(result, outcome === 'spawned' ? child : null);
      assert.equal(unrefs, outcome === 'spawned' ? 1 : 0);
      assert.throws(() => fstatSync(fd), { code: 'EBADF' }, 'parent descriptor released after child inheritance or failed spawn');
    } finally {
      try { closeSync(fd); } catch (error) {
        if (error.code !== 'EBADF') throw error;
      }
      child.removeAllListeners();
    }
  });
}
