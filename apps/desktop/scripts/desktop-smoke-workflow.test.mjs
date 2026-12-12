import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const { parse } = createRequire(new URL('../../../package.json', import.meta.url))('yaml');
const { jobs } = parse(readFileSync(new URL('../../../.github/workflows/desktop-smoke.yml', import.meta.url), 'utf8'));
const regression = jobs['checkpoint-regression'];
const { os, shard, include } = regression.strategy.matrix;

function runsFor(platform, index) {
  const runner = { os: { 'windows-latest': 'Windows', 'macos-latest': 'macOS', 'ubuntu-latest': 'Linux' }[platform] };
  return regression.steps
    .filter(step => step.run && (!step.if || runInNewContext(step.if, { runner, matrix: { os: platform, shard: index } })))
    .map(step => step.run);
}

test('Windows Web shards retain the full suite and leave only the five dedicated updater suites to Checks', () => {
  assert.equal(regression.strategy['fail-fast'], false);
  assert.deepEqual(shard, [1]);
  assert.deepEqual(include.map(({ os, shard }) => [os, shard]), [['windows-latest', 2]]);
  const updater = jobs['static-checks'].steps.find(step => step.run?.includes('exec vitest run')).run;
  const excluded = updater.split(/\s+/).filter(file => file.startsWith('server/'));
  assert.equal(new Set(excluded).size, 5);
  for (const index of [1, 2]) {
    const suites = runsFor('windows-latest', index).filter(command => command.includes('exec vitest run'));
    assert.equal(suites.length, 1, 'Windows focused tests already run in the full suite');
    const command = suites[0].replace('${{ matrix.shard }}', String(index));
    const [run, ...omitted] = command.trim().split(/\s+--exclude\s+/);
    assert.equal(run, `pnpm --dir ui exec vitest run --shard=${index}/2`);
    assert.deepEqual(omitted.map(file => file.replaceAll("'", '')).sort(), [...excluded].sort());
  }
});

test('only the Windows Web suite is split, with all native gates once per OS', () => {
  assert.deepEqual(os, ['macos-latest', 'windows-latest', 'ubuntu-latest']);
  for (const platform of os) {
    const windows = platform === 'windows-latest';
    const commands = (windows ? [1, 2] : [1]).flatMap(index => runsFor(platform, index));
    for (const gate of ['pnpm run test:mcp', 'pnpm run test:checkpoints', 'pnpm run test:terminal',
      'pnpm run test:remote', 'node --test apps/desktop/scripts/computer-use.test.mjs']) {
      assert.equal(commands.filter(run => run === gate).length, 1, platform + ' ' + gate);
    }
    if (!windows) {
      const files = commands.filter(command => command.includes('exec vitest run'))
        .flatMap(command => command.split(/\s+/).filter(file => /^(server|src)\//.test(file)));
      assert.ok(files.length >= 17, platform);
      assert.equal(new Set(files).size, files.length, platform);
      for (const file of files) {
        assert.match(file, /\.(test|spec)\.[jt]sx?$/);
        assert.ok(existsSync(new URL(`../../../ui/${file}`, import.meta.url)), file);
      }
    }
  }
});
