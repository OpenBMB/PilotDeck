import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';

const content = (name: string) => `---\nname: ${name}\ndescription: Needle ${name}\n---\n\n# ${name}\n`;
async function seed(root: string, name: string) {
  const dir = join(root, name); await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'SKILL.md'), content(name)); return dir;
}

test('W5 1720 skill query cursor binds original project query and scope without cold file mutation', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-skill-cursor-'));
  try {
    const pilotHome = join(root, 'home'), project = join(root, 'project');
    const dirs = await Promise.all(['alpha', 'beta', 'gamma'].map(name => seed(join(project, '.pilotdeck', 'skills'), name)));
    const before = await Promise.all(dirs.map(async dir => ({ bytes: await readFile(join(dir, 'SKILL.md'), 'utf8'), mtime: (await stat(join(dir, 'SKILL.md'))).mtimeMs })));
    const manager = new SkillManager({ pilotHome });
    const input = { projectKey: project, scope: 'project' as const, query: 'NEEDLE', limit: 1 };
    const first = await manager.list(input); assert.equal(first.items[0]?.slug, 'alpha'); assert.ok(first.nextCursor);
    const cold = new SkillManager({ pilotHome });
    const second = await cold.list({ ...input, cursor: first.nextCursor });
    assert.equal(second.items[0]?.slug, 'beta'); assert.ok(second.nextCursor);
    const third = await cold.list({ ...input, cursor: second.nextCursor });
    assert.equal(third.items[0]?.slug, 'gamma'); assert.equal(third.nextCursor, undefined);
    assert.deepEqual(first.items[0]?.matches?.map(match => match.field), ['description']);
    for (const changes of [{ projectKey: join(root, 'foreign') }, { query: 'different' }, { scope: 'all' as const }, { cursor: 'invalid' }, { limit: 0 }]) {
      await assert.rejects(cold.list({ ...input, cursor: first.nextCursor, ...changes }), { code: 'invalid_input' });
    }
    assert.deepEqual((await cold.list({ ...input, scope: 'plugin' })).items, []);
    assert.deepEqual(await Promise.all(dirs.map(async dir => ({ bytes: await readFile(join(dir, 'SKILL.md'), 'utf8'), mtime: (await stat(join(dir, 'SKILL.md'))).mtimeMs }))), before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W5 1720 skill native validation and scan report original files without executing or rewriting them', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-skill-validation-'));
  try {
    const parent = join(root, 'bundle'), selected = await seed(parent, 'valid');
    await mkdir(join(parent, 'empty')); await symlink('missing-target', join(parent, 'broken'));
    await writeFile(join(selected, 'helper.sh'), 'exit 29\n');
    const file = join(selected, 'SKILL.md'), bytes = await readFile(file, 'utf8'), mtime = (await stat(file)).mtimeMs;
    const manager = new SkillManager({ pilotHome: join(root, 'home') });
    const valid = await manager.validate({ sourcePath: selected });
    assert.equal(valid.ok, true); assert.equal(valid.sourcePath, selected); assert.equal(valid.stats.fileCount, 2);
    assert.ok(valid.warnings.some(issue => issue.code === 'risky_extension'));
    const invalid = await manager.validate({ skillMdContent: content('manifest'), files: [
      { relativePath: 'SKILL.md', size: 60 }, { relativePath: '../outside', size: 1 }, { relativePath: 'large.bin', size: 11 * 1024 * 1024 },
    ] });
    assert.equal(invalid.ok, false);
    assert.deepEqual(invalid.hardFails.map(issue => issue.code), ['unsafe_path', 'file_too_large']);
    const scan = await manager.scan({ parentPath: parent });
    assert.deepEqual(scan.folders.map(folder => folder.folderName), ['valid', 'empty']);
    assert.equal(scan.folders[0]?.hasSkillMd, true); assert.equal(scan.folders[1]?.hasSkillMd, false);
    await assert.rejects(manager.scan({ parentPath: file }), { code: 'not_directory' });
    await assert.rejects(manager.scan({ parentPath: join(root, 'absent') }), { code: 'not_found' });
    await assert.rejects(manager.validate({} as never), { code: 'invalid_input' });
    assert.equal(await readFile(file, 'utf8'), bytes); assert.equal((await stat(file)).mtimeMs, mtime);
    assert.deepEqual((await readdir(selected)).sort(), ['SKILL.md', 'helper.sh']);
    assert.deepEqual((await readdir(root)).sort(), ['bundle']);
  } finally { await rm(root, { recursive: true, force: true }); }
});
