import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {TaskOutputStore} from '../../src/task/storage/TaskOutputStore.js';

test('W5 task output owns accepted buffer bytes after the producer reuses its backing memory', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = fs.mkdtempSync(path.join(process.env.W5_ARTIFACT_ROOT, 'task-buffer-ownership-'));
  const observations = [];
  for (const spill of [false, true]) {
    const directory = path.join(root, spill ? 'spill' : 'memory');
    const output = new TaskOutputStore({taskId: 'original', maxMemoryBytes: 8,
      ...(spill ? {diskSpillDir: directory} : {})});
    let restored;
    try {
      const backing = Buffer.from('xxORIGINALyy');
      const accepted = backing.subarray(2, 10);
      output.append(accepted);
      const atAppend = output.readSlice(0, 8);
      backing.fill('X');
      const afterReuse = output.readSlice(0, 8);
      await output.flush();
      const physical = spill ? fs.readFileSync(path.join(directory, 'original.log'), 'utf8') : null;
      let recovered = null;
      if (spill) {
        restored = new TaskOutputStore({taskId: 'original', diskSpillDir: directory,
          restore: {expectedTotalBytes: 8, confirmedBytes: output.confirmedBytes()}});
        recovered = restored.readSlice(0, 8);
      }
      observations.push({spill, atAppend, afterReuse, physical, recovered,
        confirmedBytes: output.confirmedBytes(), totalBytes: output.totalBytes()});
      fs.writeFileSync(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      const expected = {content: 'ORIGINAL', nextOffset: 8, totalBytes: 8, truncated: false};
      assert.deepEqual(atAppend, expected);
      assert.deepEqual(afterReuse, expected, 'Accepted task output must not alias producer memory');
      if (spill) {
        assert.equal(physical, 'ORIGINAL'); assert.deepEqual(recovered, expected);
        assert.equal(output.confirmedBytes(), 8);
      }
    } finally {await output.close(); await restored?.close();}
  }
});
