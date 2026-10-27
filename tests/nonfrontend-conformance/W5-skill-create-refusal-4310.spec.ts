import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdtemp, readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
for (const [label, reason] of [['Error', new Error('original skill create write refused')], ['undefined', undefined]] as const) {
  test(`W5 4310 skill create native ${label} refusal retains reserved directory and cold recovery requires explicit action`, async () => {
    const home = await mkdtemp(join(root!, 'skill-create-refusal-')), pilotHome = join(home, 'pilot');
    const directory = join(pilotHome, 'skills', 'owned'), file = join(directory, 'SKILL.md');
    const manager = new SkillManager({ pilotHome }), input = { scope: 'user' as const, slug: 'owned', content: 'Original body' };
    const nativeWrite = fs.promises.writeFile; let writes = 0;
    fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
      if (String(args[0]) === file) { writes++; throw reason; }
      return nativeWrite(...args);
    }) as typeof fs.promises.writeFile;
    try {
      const outcome = await manager.create(input).then(() => ({ refused: false, reason: null as unknown }), reason => ({ refused: true, reason }));
      assert.equal(outcome.refused, true); assert.equal(outcome.reason, reason); assert.equal(writes, 1);
      assert.deepEqual(await readdir(directory), []); const mtime = (await stat(directory)).mtimeMs;
      const cold = new SkillManager({ pilotHome });
      assert.deepEqual((await cold.list({ scope: 'user' })).items, []);
      await assert.rejects(cold.read(input), { code: 'not_found' });
      await assert.rejects(cold.create(input), { code: 'conflict' });
      assert.equal(writes, 1); assert.equal((await stat(directory)).mtimeMs, mtime); assert.deepEqual(await readdir(directory), []);
      fs.promises.writeFile = nativeWrite;
      await cold.write({ ...input, content: 'Explicit recovered body' });
      const restored = new SkillManager({ pilotHome });
      assert.equal((await restored.read(input)).content, 'Explicit recovered body');
      assert.deepEqual((await restored.list({ scope: 'user' })).items.map(item => item.slug), ['owned']);
      const committed = await readFile(file, 'utf8'), committedMtime = (await stat(file)).mtimeMs;
      await assert.rejects(restored.create(input), { code: 'conflict' });
      assert.equal(await readFile(file, 'utf8'), committed); assert.equal((await stat(file)).mtimeMs, committedMtime);
      await restored.delete(input); await restored.delete(input);
      assert.deepEqual((await new SkillManager({ pilotHome }).list({ scope: 'user' })).items, []);
      console.log(JSON.stringify({ label, writeAttempts: writes, originalRefusalPreserved: true, reservedAfterRefusal: true, coldRepeat: 'conflict', explicitWriteRecovered: true }));
    } finally { fs.promises.writeFile = nativeWrite; }
  });
}
