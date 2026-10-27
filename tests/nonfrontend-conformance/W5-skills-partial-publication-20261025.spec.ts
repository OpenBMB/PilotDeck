import assert from 'node:assert/strict';
import fs from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';

const body = (name: string) => `---\nname: ${name}\ndescription: Local ${name}\n---\n\n# ${name}\n`;

for (const copiedBody of [false, true]) {
  test(`W5 forced skill copy ${copiedBody ? 'partly publishes' : 'fails before publication'} after old target removal and cold recovery is explicit`, async t => {
    assert.ok(process.env.W5_ARTIFACT_ROOT);
    const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'skills-copy-failure-'));
    const pilotHome = join(root, 'home'), source = join(root, 'source'), target = join(pilotHome, 'skills/owned');
    await mkdir(source, { recursive: true }); await mkdir(target, { recursive: true });
    await writeFile(join(source, 'SKILL.md'), body('replacement')); await writeFile(join(source, 'payload.txt'), 'Required source payload');
    await writeFile(join(target, 'SKILL.md'), body('original')); await writeFile(join(target, 'old-only.txt'), 'Original bundle');
    const sourceBefore = { body: await readFile(join(source, 'SKILL.md')), payload: await readFile(join(source, 'payload.txt')),
      bodyMtime: (await stat(join(source, 'SKILL.md'))).mtimeMs, payloadMtime: (await stat(join(source, 'payload.txt'))).mtimeMs };
    const manager = new SkillManager({ pilotHome }), input = { scope: 'user' as const, slug: 'owned', sourcePath: source, mode: 'copy' as const, force: true };
    const reason = Object.assign(new Error('Original native copy publication refused'), { code: 'EIO' });
    const nativeCp = fs.promises.cp; let attempts = 0;
    fs.promises.cp = (async (...args: Parameters<typeof fs.promises.cp>) => {
      if (String(args[0]) === source && String(args[1]) === target) {
        attempts++;
        await assert.rejects(stat(target), { code: 'ENOENT' });
        if (copiedBody) { await mkdir(target); await copyFile(join(source, 'SKILL.md'), join(target, 'SKILL.md')); }
        throw reason;
      }
      return nativeCp(...args);
    }) as typeof fs.promises.cp;
    try {
      const outcome = await manager.import(input).then(() => ({ ok: true, reason: null as unknown }), error => ({ ok: false, reason: error }));
      assert.equal(outcome.ok, false); assert.equal(outcome.reason, reason); assert.equal(attempts, 1);
      const cold = new SkillManager({ pilotHome });
      await assert.rejects(readFile(join(target, 'old-only.txt')), { code: 'ENOENT' });
      await assert.rejects(readFile(join(target, 'payload.txt')), { code: 'ENOENT' });
      if (copiedBody) {
        assert.deepEqual(await readdir(target), ['SKILL.md']);
        assert.equal((await cold.read(input)).content, body('replacement'));
        assert.deepEqual((await cold.list({ scope: 'user' })).items.map(item => item.slug), ['owned']);
        await assert.rejects(cold.import({ ...input, force: false }), { code: 'conflict' });
      } else {
        assert.deepEqual((await cold.list({ scope: 'user' })).items, []);
        await assert.rejects(cold.read(input), { code: 'not_found' });
      }
      assert.equal(attempts, 1, 'queries and refused conflict do not retry failed copy');
      assert.deepEqual({ body: await readFile(join(source, 'SKILL.md')), payload: await readFile(join(source, 'payload.txt')),
        bodyMtime: (await stat(join(source, 'SKILL.md'))).mtimeMs, payloadMtime: (await stat(join(source, 'payload.txt'))).mtimeMs }, sourceBefore);
      fs.promises.cp = nativeCp;
      const recovered = await cold.import(input); assert.equal(recovered.ok, true);
      assert.deepEqual((await readdir(target)).sort(), ['SKILL.md', 'payload.txt']);
      assert.equal(await readFile(join(target, 'payload.txt'), 'utf8'), 'Required source payload');
      assert.equal((await new SkillManager({ pilotHome }).read(input)).content, body('replacement'));
      t.diagnostic(JSON.stringify({ copiedBody, copyAttemptsBeforeExplicitRecovery: attempts, originalReasonPreserved: true,
        oldBundleRetained: false, coldVisible: copiedBody, absentPayloadBeforeRecovery: true, explicitForcedRecovery: true,
        boundary: 'Controlled fs.cp refusal at actual import destination;partial branch performs native mkdir/copyFile before throwing;not native cp internal syscall failure or OS crash' }));
    } finally { fs.promises.cp = nativeCp; }
  });
}

test('W5 existing skill write partial native body failure remains cold visible until explicit write recovery', async t => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'skills-body-partial-')), pilotHome = join(root, 'home');
  const manager = new SkillManager({ pilotHome }), input = { scope: 'user' as const, slug: 'owned' };
  await manager.create({ ...input, content: body('original') });
  const file = join(pilotHome, 'skills/owned/SKILL.md'), prefix = 'Partial replacement body';
  const nativeWrite = fs.promises.writeFile, reason = Object.assign(new Error('Original native body write refused after bytes'), { code: 'EIO' });
  let attempts = 0;
  fs.promises.writeFile = (async (...args: Parameters<typeof fs.promises.writeFile>) => {
    if (String(args[0]) === file) { attempts++; await nativeWrite(file, prefix, 'utf8'); throw reason; }
    return nativeWrite(...args);
  }) as typeof fs.promises.writeFile;
  try {
    const outcome = await manager.write({ ...input, content: body('replacement') }).then(() => ({ ok: true, reason: null as unknown }), error => ({ ok: false, reason: error }));
    assert.equal(outcome.ok, false); assert.equal(outcome.reason, reason); assert.equal(attempts, 1);
    const cold = new SkillManager({ pilotHome }), beforeRead = { bytes: await readFile(file), mtime: (await stat(file)).mtimeMs };
    assert.equal((await cold.read(input)).content, prefix);
    assert.deepEqual((await cold.list({ scope: 'user' })).items.map(item => item.slug), ['owned']);
    const validation = await cold.validate({ sourcePath: join(pilotHome, 'skills/owned') });
    assert.equal(validation.ok, false); assert.ok(validation.hardFails.some(issue => issue.code === 'frontmatter_missing'));
    assert.deepEqual({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }, beforeRead);
    await assert.rejects(cold.create({ ...input, content: body('replacement') }), { code: 'conflict' });
    assert.equal(attempts, 1); fs.promises.writeFile = nativeWrite;
    await cold.write({ ...input, content: body('recovered') });
    assert.equal((await new SkillManager({ pilotHome }).read(input)).content, body('recovered'));
    t.diagnostic(JSON.stringify({ originalReasonPreserved: true, nativePrefixBytes: prefix.length, attempts,
      coldRead: prefix, listContainsSlug: true, validation: 'frontmatter_missing', queryRewrite: false, explicitRecovery: true,
      boundary: 'Controlled native prefix write then explicit EIO;not disk-full/kernel partial syscall or power-loss durability' }));
  } finally { fs.promises.writeFile = nativeWrite; }
});
