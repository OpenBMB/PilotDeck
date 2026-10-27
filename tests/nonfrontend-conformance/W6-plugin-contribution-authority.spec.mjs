import assert from 'node:assert/strict';
import test from 'node:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, realpath, rename, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';

const execute = promisify(execFile);
const moduleUrl = new URL('../../src/cli/PluginContributionAuthority.ts', import.meta.url).href;
const child = (database, root, release = false) => execute(process.execPath,
  ['--import', 'tsx', '--input-type=module', '-e', `
    import { PluginContributionAuthority } from ${JSON.stringify(moduleUrl)};
    const owner = new PluginContributionAuthority(process.argv[1]);
    owner.claimDirectory(process.argv[2]);
    if (process.argv[3] === 'release') owner.releaseAfterDrain();
    console.log('claimed');
  `, database, root, release ? 'release' : 'retain']);

test('W6 real child process refuses second authority until confirmed release', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-authority-live-')));
  const plugins = join(root, 'plugins'); await mkdir(plugins);
  const database = join(root, 'authority.sqlite');
  const owner = new PluginContributionAuthority(database);
  try {
    owner.claimDirectory(plugins);
    await assert.rejects(child(database, plugins), /ownership is unconfirmed/);
    assert.equal(owner.assertDirectory(plugins), plugins);
    const separate = join(root, 'separate'); await mkdir(separate);
    assert.throws(() => new PluginContributionAuthority(database).claimDirectory(separate), { code: 'result_unknown' });
    owner.releaseAfterDrain();
    assert.match((await child(database, plugins, true)).stdout, /claimed/);
  } finally { owner.releaseAfterDrain(); await rm(root, { recursive: true, force: true }); }
});

test('W6 real exited owner leaves persistent refusal without automatic takeover', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-authority-exit-')));
  const plugins = join(root, 'plugins'); await mkdir(plugins);
  const database = join(root, 'authority.sqlite');
  try {
    assert.match((await child(database, plugins)).stdout, /claimed/);
    const replacement = new PluginContributionAuthority(database);
    assert.throws(() => replacement.claimDirectory(plugins), { code: 'result_unknown' });
    await assert.rejects(child(database, plugins), /ownership is unconfirmed/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('W6 canonical aliases, nested roots and replaced directory identity cannot split owners', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'w6-authority-path-')));
  const plugins = join(root, 'plugins'); const nested = join(plugins, 'held');
  await mkdir(nested, { recursive: true }); await symlink(plugins, join(root, 'alias'));
  const database = join(root, 'authority.sqlite'); const owner = new PluginContributionAuthority(database);
  try {
    assert.equal(owner.claimDirectory(join(root, 'alias')), plugins);
    for (const path of [plugins, nested, root, join(root, 'alias')]) {
      assert.throws(() => new PluginContributionAuthority(database).claimDirectory(path), { code: 'result_unknown' });
    }
    await rename(plugins, join(root, 'original')); await mkdir(plugins);
    assert.throws(() => owner.assertDirectory(plugins), /original authority claim/);
    assert.throws(() => owner.claimDirectory(plugins), { code: 'result_unknown' });
  } finally { owner.releaseAfterDrain(); await rm(root, { recursive: true, force: true }); }
});
