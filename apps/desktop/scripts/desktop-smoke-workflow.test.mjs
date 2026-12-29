import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { matchesGlob } from 'node:path';
import { runInNewContext } from 'node:vm';
import { classifyCiChanges } from './classify-ci-changes.mjs';

const { parse } = createRequire(new URL('../../../package.json', import.meta.url))('yaml');
const workflow = name => parse(readFileSync(new URL(`../../../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
const { jobs } = workflow('desktop-smoke');
const web = workflow('web-regression').jobs.web;
const computerUse = 'node --test apps/desktop/scripts/computer-use.test.mjs';

function context(files) {
  const outputs = files ? Object.fromEntries(Object.entries(classifyCiChanges(files)).map(([k, v]) => [k, String(v)])) : {};
  return { github: { event_name: files ? 'pull_request' : 'workflow_dispatch' }, needs: { changes: { outputs } } };
}

function enabled(condition, values) {
  return !condition || runInNewContext(condition.replace(/^\$\{\{|\}\}$/g, ''), values);
}

const regression = jobs['checkpoint-regression'];
const { os, shard, include } = regression.strategy.matrix;

function runsFor(platform, index, values = context([])) {
  const runner = { os: { 'windows-latest': 'Windows', 'macos-latest': 'macOS', 'ubuntu-latest': 'Linux' }[platform] };
  return regression.steps
    .filter(step => step.run && enabled(step.if, { ...values, runner, matrix: { os: platform, shard: index } }))
    .map(step => step.run);
}

const focused = commands => commands.filter(run => run.includes('exec vitest run'))
  .flatMap(run => run.split(/\s+/).filter(file => /^(server|src)\//.test(file))).sort();

test('Windows Web shards retain the full suite and leave only the dedicated updater suites to Checks', () => {
  assert.equal(regression.strategy['fail-fast'], false);
  assert.deepEqual(shard, [1]);
  assert.deepEqual(include.map(({ os, shard }) => [os, shard]), [['windows-latest', 2]]);
  const updater = jobs['static-checks'].steps.find(step => step.run?.includes('exec vitest run')).run;
  const excluded = updater.split(/\s+/).filter(file => file.startsWith('server/'));
  assert.ok(excluded.length);
  assert.equal(new Set(excluded).size, excluded.length);
  const webCommand = web.steps.find(step => step.run?.includes('exec vitest run')).run;
  assert.deepEqual(webCommand.split(/\s+--exclude\s+/).slice(1).map(file => file.trim().replaceAll("'", '')).sort(), [...excluded].sort());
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
      'pnpm run test:remote', computerUse]) {
      assert.equal(commands.filter(run => run === gate).length, 1, platform + ' ' + gate);
    }
    if (!windows) {
      const files = focused(commands);
      assert.ok(files.some(file => file.startsWith('src/')), platform);
      assert.ok(files.some(file => file.startsWith('server/')), platform);
      assert.equal(new Set(files).size, files.length, platform);
      for (const file of files) {
        assert.match(file, /\.(test|spec)\.[jt]sx?$/);
        assert.ok(existsSync(new URL(`../../../ui/${file}`, import.meta.url)), file);
      }
    }
  }
});

test('only the full Ubuntu backend can replace compiled checkpoint suites on a PR', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url)));
  const patterns = [...scripts['test:backend'].matchAll(/"(dist\/tests\/[^"]+)"/g)].map(match => match[1]);
  const compiled = runsFor('ubuntu-latest', 1).filter(run =>
    ['pnpm run test:mcp', 'pnpm run test:checkpoints', 'pnpm run test:terminal'].includes(run) ||
    run.includes('temp-path-diagnostic.spec.js'));
  assert.equal(compiled.length, 4);
  for (const command of compiled) {
    const args = scripts[command.split(' ')[2]] ?? command;
    const files = args.replaceAll('"', '').split(/\s+/).filter(arg => arg.startsWith('dist/tests/'));
    assert.ok(files.length);
    for (const file of files) assert.ok(patterns.some(pattern => matchesGlob(file, pattern)), file);
  }
  const backend = web.steps.find(s => s.run === 'pnpm run test:backend');
  assert.ok(backend && !backend.if);
  for (const files of [null, ['apps/desktop/scripts/computer-use.test.mjs'], ['src/session/store.ts'], ['package.json']]) {
    const values = context(files);
    assert.ok(enabled(regression.if, values));
    for (const platform of os) {
      const commands = runsFor(platform, 1, values);
      const delegated = platform === 'ubuntu-latest' && !!files && enabled(web.if, values);
      for (const command of compiled) assert.equal(commands.includes(command), !delegated, command);
      assert.ok(commands.includes('pnpm run test:remote'));
    }
  }
});

test('checkpoint jobs defer only to selected Web, Checks and native suites', () => {
  const all = focused(runsFor('ubuntu-latest', 1));
  const mac = workflow('desktop-package-macos').jobs.macos;
  const permissions = focused(mac.steps.map(step => step.run || '')).filter(file => all.includes(file));
  assert.ok(permissions.length);
  assert.ok(jobs['static-checks'].steps.some(s => s.run?.includes('tests/app-icons.spec.mjs')));
  for (const files of [
    ['src/gateway/SessionRouter.ts'], ['apps/desktop/scripts/computer-use.test.mjs'],
    ['src/cli/pilotdeck.ts', 'apps/desktop/resources/entitlements.mac.plist'],
    ['src/cli/pilotdeck.ts', 'apps/desktop/scripts/verify-update-download.cjs'],
    ['package.json'], null,
  ]) {
    const values = context(files);
    assert.ok(enabled(regression.if, values));
    const ubuntuWeb = files && enabled(web.if, values);
    const linux = runsFor('ubuntu-latest', 1, values);
    assert.deepEqual(focused(linux), ubuntuWeb ? [] : all);
    const macCommands = runsFor('macos-latest', 1, values);
    assert.deepEqual([...focused(macCommands), ...(enabled(jobs.macos.if, values) ? permissions : [])].sort(), all);
    assert.ok(macCommands.includes('node --test tests/scripts/node-pty-install.test.mjs'));
    for (const [platform, owner] of [['ubuntu', 'static-checks'], ['windows', 'windows'], ['macos', 'macos']]) {
      const runs = runsFor(platform + '-latest', 1, values);
      assert.equal(runs.includes(computerUse), !enabled(jobs[owner].if, values), platform + ' ' + files);
    }
  }
});

test('Python changes reach their suites without duplicating package or Windows shard work', () => {
  for (const file of ['src/runtime/pythonRuntime.ts', 'tests/runtime/python-native.spec.ts',
    'tests/runtime/fixtures/python-workload.py', 'tests/runtime/fixtures/python-mcp.py']) {
    const values = context([file]);
    for (const job of [jobs.assets, jobs.linux, jobs.macos, jobs.windows]) assert.ok(enabled(job.if, values), file);
  }
  const spec = 'tests/runtime/python-runtime.spec.ts';
  const values = context([spec]);
  assert.ok(enabled(regression.if, values));
  assert.equal(enabled(jobs.assets.if, values), false);
  const runtime = 'pnpm run test:python:runtime';
  const mixed = context([spec, 'apps/desktop/resources/entitlements.mac.plist']);
  for (const platform of os) {
    assert.ok(runsFor(platform, 1, values).includes(runtime));
    assert.equal(runsFor(platform, 1, mixed).includes(runtime), platform !== 'macos-latest');
    assert.equal(runsFor(platform, 1, context(['src/session/store.ts'])).includes(runtime), false);
    assert.equal(runsFor(platform, 1, context(['package.json'])).includes(runtime), false);
  }
  assert.equal(runsFor('windows-latest', 2, values).includes(runtime), false);
});

test('Python groups partition the local suite and retain native checks for each package', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url)));
  const files = name => scripts[name].split(/\s+/).filter(arg => arg.endsWith('.spec.ts'));
  assert.deepEqual(['contracts', 'runtime', 'native'].flatMap(group => files('test:python:' + group)).sort(),
    files('test:python').sort());
  const assets = workflow('desktop-assets');
  const contracts = 'pnpm run test:python:contracts';
  assert.equal(assets.on.workflow_call.inputs.web_contracts.default, false);
  const step = assets.jobs.renderer.steps.find(s => s.run === contracts);
  assert.ok(web.steps.some(s => s.run === 'pnpm run test:backend'));
  assert.ok(scripts.test.includes('npm run test:backend'));
  const patterns = [...scripts['test:backend'].matchAll(/"(dist\/tests\/[^"]+)"/g)].map(match => match[1]);
  for (const source of [...files('test:python:contracts'), 'tests/cron/cron-schedule.test.ts']) {
    const compiled = 'dist/' + source.replace(/\.ts$/, '.js');
    assert.ok(patterns.some(pattern => matchesGlob(compiled, pattern)), source);
  }
  for (const paths of [null, ['package.json'], ['apps/desktop/src/main.ts']]) {
    const values = context(paths);
    const delegated = enabled(jobs.assets.with.web_contracts, values);
    assert.equal(enabled(step.if, { inputs: { web_contracts: delegated } }), !(paths && enabled(web.if, values)));
  }
  for (const platform of ['linux', 'macos', 'windows']) {
    const packages = Object.values(workflow('desktop-package-' + platform).jobs);
    assert.ok(packages.some(job => job.steps.some(s => s.run === computerUse)));
    for (const architecture of platform === 'linux' ? ['all', 'arm64', 'x64'] : ['all']) {
      let runtime = 0;
      for (const job of packages) {
        const rows = job.strategy.matrix.include ?? (architecture === 'all' ? [{ arch: 'x64' }, { arch: 'arm64' }] : [{ arch: architecture }]);
        for (const matrix of rows) {
          const python = job.steps.filter(s => s.run?.includes('pnpm run test:python') && enabled(s.if, { matrix, inputs: { architecture } }));
          runtime += python.filter(s => s.run === 'pnpm run test:python:runtime').length;
          const native = python.filter(s => s.run.includes('pnpm run test:python:native'));
          assert.equal(native.length, 1);
          assert.ok(native[0].env?.PILOTDECK_PYTHON_TEST_ROOT || native[0].run.includes('PILOTDECK_PYTHON_TEST_ROOT='));
        }
      }
      assert.equal(runtime, 1, platform + ' ' + architecture);
    }
  }
});

test('worker integration runs once for affected PRs even without installers', () => {
  const standalone = jobs['remote-worker'];
  const packaged = workflow('desktop-assets').jobs.worker;
  assert.equal(standalone.uses, './.github/workflows/remote-worker.yml');
  assert.equal(packaged.uses, standalone.uses);
  assert.equal(jobs.changes.outputs.worker, '${{ steps.paths.outputs.worker }}');
  for (const file of ['src/tool/builtin/writeFile.ts', 'src/runtime/workspace/SshWorkspace.ts',
    'src/session/checkpoints/WorkspaceCheckpoints.ts', 'tests/runtime/remote-workspace.spec.ts',
    'src/pilot/config/parseToolsConfig.ts', 'tests/gateway/write-snapshot-policy.spec.ts']) {
    const values = context([file]);
    assert.equal(enabled(standalone.if, values), true, file);
    assert.equal(enabled(jobs.assets.if, values), false, file);
  }
  for (const files of [null, ['packages/remote-worker/src/main.rs'], ['package.json', 'src/tool/registry/index.ts']]) {
    assert.equal(enabled(standalone.if, context(files)), false);
    assert.equal(enabled(jobs.assets.if, context(files)), true);
  }
  assert.equal(enabled(standalone.if, context(['ui/src/App.tsx'])), false);
});

test('Windows-only subprocess cases run on exactly one Windows shard', () => {
  for (const suite of ['tool/command-shell', 'tool/bash-command-runner', 'task/background-task-runtime']) {
    for (const platform of os) {
      const commands = [1, 2].flatMap(index => runsFor(platform, index));
      assert.equal(commands.filter(run => run.includes('dist/tests/' + suite + '.spec.js')).length,
        platform === 'windows-latest' ? 1 : 0, suite);
    }
  }
});

test('host-specific packaging helpers keep their native checks', () => {
  for (const platform of ['linux', 'macos', 'windows']) {
    const packages = Object.values(workflow('desktop-package-' + platform).jobs);
    const suites = packages.flatMap(job => job.steps.flatMap(step =>
      step.run?.match(/apps\/desktop\/scripts\/[\w-]+\.(?:test|spec)\.mjs/g) ?? []));
    assert.ok(suites.length);
    for (const suite of suites) assert.ok(classifyCiChanges([suite])[platform], suite + ' on ' + platform);
  }
});

test('browser steps collect each Playwright spec exactly once', async () => {
  const directory = new URL('../../../ui/e2e/', import.meta.url);
  const expected = readdirSync(directory).filter(file => file.endsWith('.spec.mjs'));
  const collected = [];
  for (const step of web.steps) {
    const config = step.run?.match(/playwright test -c e2e\/([\w-]+\.config\.mjs)/)?.[1];
    if (!config) continue;
    const { default: { testMatch } } = await import(new URL(config, directory));
    collected.push(...[testMatch].flat());
  }
  assert.deepEqual(collected.sort(), expected.sort());
});
