import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, realpath, rename, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.ts';

const moduleUrl = new URL('../../src/cli/PluginContributionAuthority.ts', import.meta.url).href;
async function fixture() {
  const root = await realpath(await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'authority-')));
  const plugins = join(root, 'plugins'); await mkdir(plugins);
  return { root, plugins, database: join(root, 'authority.sqlite') };
}
function worker(f) {
  const script = `import { PluginContributionAuthority } from ${JSON.stringify(moduleUrl)};
    const authority = new PluginContributionAuthority(process.argv[1]);
    authority.claimDirectory(process.argv[2]);
    process.send({ready:true});
    process.once('message', action => { if(action==='release') authority.releaseAfterDrain(); process.disconnect(); });`;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script, f.database, f.plugins],
    { stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
  let output = ''; child.stderr.on('data', data => { output += data; });
  const exited = once(child, 'exit');
  const ready = new Promise((resolve, reject) => {
    child.once('message', resolve);
    child.once('error', reject);
    child.once('exit', code => reject(new Error(`Worker exited ${code}: ${output}`)));
  });
  return { child, ready, async finish(action) { child.send(action); assert.deepEqual(await exited, [0, null], output); } };
}

test('multiple real processes register shared roots and deletion waits every original contributor', async () => {
  const f = await fixture(), a = worker(f), b = worker(f);
  const owner = new PluginContributionAuthority(f.database);
  try {
    await Promise.all([a.ready, b.ready]);
    assert.notEqual(a.child.pid, b.child.pid);
    owner.claimDirectory(f.plugins);
    assert.equal(owner.assertDirectory(f.plugins), f.plugins);
    assert.throws(() => owner.assertOwnerCoverage([]), { code: 'result_unknown' });
    assert.throws(() => owner.sealDeletion(join(f.plugins, 'held'), 'op'), { code: 'result_unknown' });
    await a.finish('release');
    assert.throws(() => owner.assertOwnerCoverage([]), { code: 'result_unknown' });
    await b.finish('release');
    owner.assertOwnerCoverage([]);
    owner.sealDeletion(join(f.plugins, 'held'), 'op');
    assert.throws(() => new PluginContributionAuthority(f.database).claimDirectory(f.plugins), { code: 'result_unknown' });
    owner.finishDeletion(join(f.plugins, 'held'), 'op');
    owner.releaseAfterDrain();
  } finally {
    for (const w of [a, b]) if (w.child.exitCode === null) { w.child.kill(); await once(w.child, 'exit'); }
  }
});

test('unconfirmed exited contributor stays registered without blocking new Gateway admission or permitting deletion', async () => {
  const f = await fixture(), held = worker(f); await held.ready; await held.finish('retain');
  const owner = new PluginContributionAuthority(f.database); owner.claimDirectory(f.plugins);
  assert.throws(() => owner.assertOwnerCoverage([]), { code: 'result_unknown' });
  assert.throws(() => owner.sealDeletion(join(f.plugins, 'held'), 'op'), { code: 'result_unknown' });
  owner.releaseAfterDrain();
  const database = new DatabaseSync(f.database);
  try { assert.equal(database.prepare('SELECT COUNT(*) AS n FROM contribution_claims').get().n, 1); }
  finally { database.close(); }
});

test('legacy original claims refuse takeover and shared protocol marker fences old hosts until final drain', async () => {
  const f = await fixture(), owner = new PluginContributionAuthority(f.database); owner.claimDirectory(f.plugins);
  let database = new DatabaseSync(f.database);
  try {
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM claims').get().n, 1);
    database.prepare('INSERT INTO claims VALUES (?,?,?,?)').run(join(f.root, 'legacy'), 'old', 'old', 'legacy-original');
  } finally { database.close(); }
  assert.throws(() => new PluginContributionAuthority(f.database).claimDirectory(f.plugins), { code: 'result_unknown' });
  assert.throws(() => owner.sealDeletion(f.plugins, 'op'), { code: 'result_unknown' });
  database = new DatabaseSync(f.database);
  try { database.prepare('DELETE FROM claims WHERE authority=?').run('legacy-original'); }
  finally { database.close(); }
  owner.releaseAfterDrain();
  database = new DatabaseSync(f.database);
  try {
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM claims').get().n, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS n FROM contribution_protocol').get().n, 0);
  } finally { database.close(); }
});

test('shared canonical aliases retain directory identity and cannot bypass foreign deletion fence', async () => {
  const f = await fixture(); await symlink(f.plugins, join(f.root, 'alias'));
  const owner = new PluginContributionAuthority(f.database), other = new PluginContributionAuthority(f.database);
  owner.claimDirectory(f.plugins); assert.equal(other.claimDirectory(join(f.root, 'alias')), f.plugins);
  assert.throws(() => owner.assertOwnerCoverage([]), { code: 'result_unknown' });
  other.releaseAfterDrain(); owner.sealDeletion(join(f.plugins, 'held'), 'op');
  assert.throws(() => other.claimDirectory(f.plugins));
  assert.throws(() => new PluginContributionAuthority(f.database).claimDirectory(f.root), { code: 'result_unknown' });
  owner.finishDeletion(join(f.plugins, 'held'), 'op');
  await rename(f.plugins, join(f.root, 'old')); await mkdir(f.plugins);
  assert.throws(() => owner.assertDirectory(f.plugins), /original authority claim/);
  assert.throws(() => new PluginContributionAuthority(f.database).claimDirectory(f.plugins), { code: 'result_unknown' });
  owner.releaseAfterDrain();
});
