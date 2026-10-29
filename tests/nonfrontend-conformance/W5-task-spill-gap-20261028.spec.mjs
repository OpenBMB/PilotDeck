import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {TaskOutputStore} from '../../src/task/storage/TaskOutputStore.js';

test('W5 native spill refusal never shifts later bytes into an earlier output offset', async () => {
  const root = await fs.mkdtemp(path.join(process.env.W5_ARTIFACT_ROOT, 'spill-gap-'));
  const observations = [];
  for (const initialPrefix of ['', 'AAAA']) {
    const directory = path.join(root, initialPrefix ? 'middle' : 'first');
    const log = path.join(directory, 'original.log');
    const output = new TaskOutputStore({taskId: 'original', diskSpillDir: directory, maxMemoryBytes: 4});
    try {
      if (initialPrefix) {
        output.append(initialPrefix); await output.flush();
        await fs.rename(log, log + '.saved');
        await fs.mkdir(log);
      } else await fs.writeFile(directory, 'native obstruction');
      output.append('BBBB'); await output.flush();
      if (initialPrefix) {
        await fs.rmdir(log); await fs.rename(log + '.saved', log);
      } else { await fs.unlink(directory); await fs.mkdir(directory); }
      output.append('CCCC'); output.append('DDDD'); await output.flush();
      const head = initialPrefix.length + 12;
      const beginning = output.readSlice(0, 100);
      const gap = output.readSlice(initialPrefix.length, 100);
      const prefix = output.readSlice(0, 4);
      observations.push({initialPrefix, physical: await fs.readFile(log, 'utf8'), head, beginning, gap, prefix});
      await fs.writeFile(path.join(root, 'observations.json'), JSON.stringify(observations, null, 2));
      assert.deepEqual(beginning, {content: initialPrefix + 'DDDD', nextOffset: head, totalBytes: head, truncated: true});
      assert.deepEqual(gap, {content: 'DDDD', nextOffset: head, totalBytes: head, truncated: true});
      if (initialPrefix) assert.deepEqual(prefix, {content: 'AAAA', nextOffset: 4, totalBytes: head, truncated: false});
      assert.equal(await fs.readFile(log, 'utf8'), initialPrefix + 'CCCCDDDD');
    } finally { await output.close(); }
  }
});
