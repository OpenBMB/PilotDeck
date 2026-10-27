import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';

const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(done => { resolve = done; }); return { promise, resolve }; };

test('W5 successful native skill import retains earlier validation while source changes before original copy', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'skills-source-window-'));
  const pilotHome = join(root, 'home'), source = join(root, 'source'), target = join(pilotHome, 'skills/owned');
  await mkdir(source);
  const initial = '---\nname: original\ndescription: Initial valid body\n---\n\nInitial body\n';
  await writeFile(join(source, 'SKILL.md'), initial); await writeFile(join(source, 'payload.txt'), 'Initial payload');
  const manager = new SkillManager({ pilotHome }), input = { scope: 'user' as const, slug: 'owned', sourcePath: source, mode: 'copy' as const };
  const nativeCp = fs.promises.cp, entered = deferred(), release = deferred(); let copies = 0;
  fs.promises.cp = (async (...args: Parameters<typeof fs.promises.cp>) => {
    if (String(args[0]) === source && String(args[1]) === target) { copies++; entered.resolve(); await release.promise; }
    return nativeCp(...args);
  }) as typeof fs.promises.cp;
  const pending = manager.import(input), settled = Promise.allSettled([pending]);
  try {
    await entered.promise;
    await assert.rejects(readFile(join(target, 'SKILL.md')), { code: 'ENOENT' });
    const later = 'Changed source without frontmatter\n';
    await writeFile(join(source, 'SKILL.md'), later); await writeFile(join(source, 'payload.txt'), 'Changed payload');
    release.resolve(); const result = await pending;
    assert.equal(result.ok, true); assert.equal(result.validation.ok, true); assert.deepEqual(result.validation.hardFails, []);
    assert.equal(copies, 1); assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), later);
    assert.equal(await readFile(join(target, 'payload.txt'), 'utf8'), 'Changed payload');
    const cold = new SkillManager({ pilotHome });
    assert.equal((await cold.read(input)).content, later);
    const actual = await cold.validate({ sourcePath: target });
    assert.equal(actual.ok, false); assert.ok(actual.hardFails.some(issue => issue.code === 'frontmatter_missing'));
    await writeFile(join(source, 'SKILL.md'), initial);
    assert.equal((await cold.read(input)).content, later, 'copy remains detached from later source recovery');
    t.diagnostic(JSON.stringify({ copies, importAck: true, returnedValidationOk: result.validation.ok,
      copiedBody: later, copiedPayload: 'Changed payload', coldValidation: 'frontmatter_missing', sourceRecoveryChangesCopy: false,
      boundary: 'Actual public import/native validation and native fs.cp;controlled barrier before invoking original cp. Source file mutation is local fixture action,not OS snapshot/crash or remote input.' }));
  } finally { release.resolve(); await settled; fs.promises.cp = nativeCp; }
});
