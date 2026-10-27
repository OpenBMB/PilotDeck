import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SkillManager, SkillValidationError } from '../../src/extension/skills/SkillManager.js';

const content = (name: string) => `---\nname: ${name}\ndescription: Import ${name}\n---\n\n# ${name}\n`;
async function seed(dir: string, name: string) {
  await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'SKILL.md'), content(name)); return dir;
}
async function snapshot(dir: string): Promise<unknown[]> {
  return Promise.all((await readdir(dir)).sort().map(async name => {
    const path = join(dir, name), info = await stat(path);
    return { name, mtime: info.mtimeMs, content: info.isDirectory() ? await snapshot(path) : await readFile(path, 'utf8') };
  }));
}

test('W5 2030 native skill import refusals and invalid force preserve original target bytes and mtimes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-import-refusal-'));
  try {
    const pilotHome = join(root, 'home'), projectKey = join(root, 'project');
    const target = await seed(join(projectKey, '.pilotdeck', 'skills', 'target'), 'original');
    await writeFile(join(target, 'old-only.txt'), 'original retained file\n');
    const source = await seed(join(root, 'source'), 'replacement');
    const empty = join(root, 'empty'); await mkdir(empty);
    const plain = join(root, 'plain.txt'); await writeFile(plain, 'plain source\n');
    const invalid = join(root, 'invalid'); await mkdir(invalid); await writeFile(join(invalid, 'SKILL.md'), 'no frontmatter\n');
    const manager = new SkillManager({ pilotHome });
    const input = { scope: 'project' as const, projectKey, sourcePath: source, slug: 'target', force: true };
    const before = await snapshot(join(projectKey, '.pilotdeck'));
    for (const [changes, code] of [
      [{ scope: 'builtin' as const }, 'read_only'], [{ sourcePath: ' ' }, 'invalid_input'],
      [{ sourcePath: join(root, 'missing') }, 'source_missing'], [{ sourcePath: plain }, 'source_not_directory'],
      [{ sourcePath: empty }, 'no_skill_md'], [{ slug: '../outside' }, 'invalid_slug'],
      [{ sourcePath: target }, 'self_import'], [{ force: false }, 'conflict'],
    ] as const) {
      await assert.rejects(manager.import({ ...input, ...changes }), { code });
      assert.deepEqual(await snapshot(join(projectKey, '.pilotdeck')), before);
    }
    await assert.rejects(manager.import({ ...input, sourcePath: invalid }), error => {
      assert.ok(error instanceof SkillValidationError);
      assert.ok(error.validation.hardFails.some(issue => issue.code === 'frontmatter_missing')); return true;
    });
    assert.deepEqual(await snapshot(join(projectKey, '.pilotdeck')), before);
    assert.deepEqual((await readdir(root)).sort(), ['empty', 'invalid', 'plain.txt', 'project', 'source']);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W5 2030 native forced skill copy replaces old bundle and cold reads remain independent of source writes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-import-force-'));
  try {
    const pilotHome = join(root, 'home'), projectKey = join(root, 'project');
    const target = await seed(join(projectKey, '.pilotdeck', 'skills', 'target'), 'original');
    await writeFile(join(target, 'old-only.txt'), 'old\n');
    const source = await seed(join(root, 'source'), 'replacement');
    await mkdir(join(source, 'assets')); await writeFile(join(source, 'assets', 'new.txt'), 'new bundle\n');
    const sourceBefore = await snapshot(source);
    const manager = new SkillManager({ pilotHome });
    const result = await manager.import({ scope: 'project', projectKey, sourcePath: source, slug: 'target', force: true, mode: 'copy' });
    assert.equal(result.ok, true); assert.equal(result.mode, 'copy'); assert.equal(result.validation.ok, true);
    assert.equal(result.skillPath, target); assert.equal(result.sourcePath, source);
    assert.deepEqual((await readdir(target)).sort(), ['SKILL.md', 'assets']);
    assert.equal(await readFile(join(target, 'assets', 'new.txt'), 'utf8'), 'new bundle\n');
    assert.deepEqual(await snapshot(source), sourceBefore);
    const targetBefore = await snapshot(target);
    await writeFile(join(source, 'SKILL.md'), content('later-source')); await writeFile(join(source, 'assets', 'new.txt'), 'later source\n');
    const cold = new SkillManager({ pilotHome });
    assert.equal((await cold.read({ scope: 'project', projectKey, slug: 'target' })).content, content('replacement'));
    assert.deepEqual((await cold.list({ scope: 'project', projectKey })).items.map(item => item.slug), ['target']);
    assert.deepEqual(await snapshot(target), targetBefore);
  } finally { await rm(root, { recursive: true, force: true }); }
});
