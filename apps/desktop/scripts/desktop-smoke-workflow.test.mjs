import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  const excluded = updater.split(/\s+/).filter(file => file.startsWith('server/')).sort();
  assert.equal(excluded.length, 5);
  for (const index of [1, 2]) {
    const suites = runsFor('windows-latest', index).filter(command => command.includes('exec vitest run'));
    assert.equal(suites.length, 1, 'Windows focused tests already run in the full suite');
    const [command] = suites;
    assert.match(command, /^pnpm --dir ui exec vitest run --shard=\$\{\{ matrix\.shard \}\}\/2 /);
    const args = command.slice(command.indexOf('/2 ') + 3).trim();
    assert.deepEqual(args.split(/\s*--exclude\s+/).slice(1).map(file => file.replaceAll("'", '')).sort(), excluded);
    assert.ok(args.startsWith('--exclude '));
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
      assert.equal(new Set(files).size, 17, platform);
      for (const file of files) assert.match(file, /\.(test|spec)\.[jt]sx?$/);
    }
  }
});
