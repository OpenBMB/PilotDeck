import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { SkillManager } from '../../src/extension/skills/SkillManager.js';
import { migrateSkillsToPilotDeck } from '../../src/extension/skills/migrateSkills.js';

const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
const content = (name: string) => `---\nname: ${name}\ndescription: Local migration evidence\n---\n\n# ${name}\n`;
async function skill(path: string, text: string) {
  await mkdir(path, { recursive: true }); await writeFile(join(path, 'SKILL.md'), text);
}

test('W5 1530 migration overwrite validates before replacement and cold reads preserve exact new bundle', async () => {
  const home = await mkdtemp(join(root!, 'migration-overwrite-'));
  const pilotHome = join(home, 'pilot'), source = join(home, 'sources', 'original');
  const old = content('old'), next = content('next'); await skill(source, old);
  const options = { pilotHome, include: [] as never[], customSources: [source], conflictMode: 'overwrite' as const };
  const first = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(first.summary.migrated, 1); const target = first.items[0].destinationPath!;
  await writeFile(join(target, 'old-only.txt'), 'remove with old bundle');
  const before = await stat(join(target, 'SKILL.md'));
  await writeFile(join(source, 'SKILL.md'), '# Invalid without frontmatter\n');
  const invalid = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(invalid.summary.error, 1); assert.match(invalid.items[0].reason, /^validation_failed:/);
  assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), old);
  assert.equal((await stat(join(target, 'SKILL.md'))).mtimeMs, before.mtimeMs);
  assert.equal(await readFile(join(target, 'old-only.txt'), 'utf8'), 'remove with old bundle');
  await writeFile(join(source, 'SKILL.md'), next);
  await mkdir(join(source, 'assets')); await writeFile(join(source, 'assets', 'new.txt'), 'new payload');
  const dry = await migrateSkillsToPilotDeck(options);
  assert.equal(dry.summary.would_migrate, 1); assert.equal(dry.items[0].destinationPath, target);
  assert.equal(await readFile(join(target, 'SKILL.md'), 'utf8'), old);
  assert.equal((await stat(join(target, 'SKILL.md'))).mtimeMs, before.mtimeMs);
  const result = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(result.summary.migrated, 1); assert.equal(result.items[0].destinationPath, target);
  assert.equal(existsSync(join(target, 'old-only.txt')), false);
  assert.equal(await readFile(join(target, 'assets', 'new.txt'), 'utf8'), 'new payload');
  assert.equal((await new SkillManager({ pilotHome }).read({ scope: 'user', slug: 'original' })).content, next);
  await writeFile(join(source, 'SKILL.md'), content('later source edit'));
  assert.equal((await new SkillManager({ pilotHome }).read({ scope: 'user', slug: 'original' })).content, next);
});

test('W5 1530 migration rename skips occupied suffixes and keeps user and project bundles isolated', async () => {
  const home = await mkdtemp(join(root!, 'migration-rename-'));
  const pilotHome = join(home, 'pilot'), source = join(home, 'sources', 'original'), projectKey = join(home, 'project');
  const text = content('source'); await skill(source, text);
  const options = { pilotHome, include: [] as never[], customSources: [source], conflictMode: 'rename' as const };
  const seeded = await migrateSkillsToPilotDeck({ ...options, execute: true });
  const targetRoot = seeded.targetRoot; const original = join(targetRoot, 'original', 'SKILL.md');
  await skill(join(targetRoot, 'original-imported'), content('occupied-one'));
  await skill(join(targetRoot, 'original-imported-2'), content('occupied-two'));
  const prior = await Promise.all(['original', 'original-imported', 'original-imported-2'].map(async slug => ({
    slug, text: await readFile(join(targetRoot, slug, 'SKILL.md'), 'utf8'), mtime: (await stat(join(targetRoot, slug, 'SKILL.md'))).mtimeMs,
  })));
  const dry = await migrateSkillsToPilotDeck(options);
  assert.equal(dry.items[0].slug, 'original-imported-3'); assert.equal(dry.summary.would_migrate, 1);
  assert.equal(existsSync(dry.items[0].destinationPath!), false);
  const actual = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(actual.summary.migrated, 1); assert.equal(actual.items[0].destinationPath, dry.items[0].destinationPath);
  const repeat = await migrateSkillsToPilotDeck({ ...options, execute: true });
  assert.equal(repeat.summary.migrated, 1); assert.equal(repeat.items[0].slug, 'original-imported-4');
  const scoped = await migrateSkillsToPilotDeck({ ...options, execute: true, scope: 'project', projectKey });
  assert.equal(scoped.summary.migrated, 1); assert.equal(scoped.items[0].slug, 'original');
  assert.notEqual(scoped.targetRoot, targetRoot);
  const cold = new SkillManager({ pilotHome });
  assert.equal((await cold.read({ scope: 'project', projectKey, slug: 'original' })).content, text);
  assert.equal((await cold.read({ scope: 'user', slug: 'original-imported-3' })).content, text);
  assert.equal((await cold.read({ scope: 'user', slug: 'original-imported-4' })).content, text);
  for (const item of prior) {
    assert.equal(await readFile(join(targetRoot, item.slug, 'SKILL.md'), 'utf8'), item.text);
    assert.equal((await stat(join(targetRoot, item.slug, 'SKILL.md'))).mtimeMs, item.mtime);
  }
  assert.equal(await readFile(original, 'utf8'), text); assert.equal(await readFile(join(source, 'SKILL.md'), 'utf8'), text);
});

test('W5 1530 migration serial batch deduplicates sources and retains per-item refusals before later valid copies', async () => {
  const home = await mkdtemp(join(root!, 'migration-batch-'));
  const pilotHome = join(home, 'pilot'), sources = join(home, 'sources');
  await skill(join(sources, 'a-invalid'), '# Missing frontmatter\n');
  await skill(join(sources, 'b..invalid-slug'), content('invalid slug'));
  await skill(join(sources, 'c-valid'), content('valid'));
  const empty = join(home, 'empty'); await mkdir(empty);
  const missing = join(home, 'missing');
  const report = await migrateSkillsToPilotDeck({ pilotHome, include: [], execute: true,
    customSources: [sources, sources, missing, empty] });
  assert.equal(report.sources.length, 3);
  assert.deepEqual(report.summary, { migrated: 1, would_migrate: 0, skipped: 2, conflict: 0, error: 2 });
  assert.deepEqual(report.items.map(item => [item.slug, item.status]), [
    ['a-invalid', 'error'], ['b..invalid-slug', 'error'], ['c-valid', 'migrated'], ['', 'skipped'], ['', 'skipped'],
  ]);
  assert.match(report.items[0].reason, /^validation_failed:/); assert.match(report.items[1].reason, /^Invalid slug/);
  assert.deepEqual(await readdir(report.targetRoot), ['c-valid']);
  assert.equal((await new SkillManager({ pilotHome }).read({ scope: 'user', slug: 'c-valid' })).content, content('valid'));
  assert.equal(existsSync(missing), false);
  assert.equal(await readFile(join(sources, 'a-invalid', 'SKILL.md'), 'utf8'), '# Missing frontmatter\n');
});
