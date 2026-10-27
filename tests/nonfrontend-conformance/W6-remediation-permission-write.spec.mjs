import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, readlink, stat, chmod } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import vm from 'node:vm';

const source = fs.readFileSync('ui/server/services/permissionSettings.js', 'utf8')
  .replace(/^import .*?;\n/gm, '').replaceAll('export function ', 'function ');
async function fixture(t, phase, { cleanupError, uuid = randomUUID } = {}) {
  const root = await mkdtemp(path.join(process.env.W6_REMEDIATION_SNAPSHOT, '.w6-permission-write-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const env = { PILOT_HOME: root }, file = path.join(root, 'permissions.json');
  const original = JSON.stringify({ version: 1, allowedTools: ['read_file'], askTools: [],
    disallowedTools: ['write_file'], skipPermissions: false, lastUpdated: 'original' }) + '\n';
  await writeFile(file, original); const failure = new Error('controlled ' + phase);
  const shim = new Proxy(fs, { get(target, key) {
    if (key === 'writeFileSync' && phase === 'write') return (selected, data, options) => {
      fs.writeFileSync(selected, String(data).slice(0, 12), options); throw failure;
    };
    if ((key === 'fsyncSync' && phase === 'sync') || (key === 'renameSync' && phase === 'rename'))
      return () => { throw failure; };
    if (key === 'closeSync' && phase === 'close') return descriptor => { fs.closeSync(descriptor); throw failure; };
    if (key === 'unlinkSync' && cleanupError !== undefined) return () => { throw cleanupError; };
    return target[key];
  } });
  const api = vm.runInNewContext(source + ';({writePermissionSettings,readPermissionSettings});', {
    fs: shim, path, randomUUID: uuid, process, Error, AggregateError,
    resolvePilotHome: selected => selected.PILOT_HOME, logUiServerCatch() {}, console: { error() {} },
  });
  return { root, env, file, original, failure, api };
}

for (const phase of ['write', 'sync', 'rename', 'close']) test('Permission ' + phase + ' failure preserves original file and cleans owned candidate', async t => {
  const f = await fixture(t, phase);
  assert.throws(() => f.api.writePermissionSettings({ skipPermissions: true }, f.env), error => error === f.failure);
  assert.equal(await readFile(f.file, 'utf8'), f.original);
  assert.deepEqual(await readdir(f.root), ['permissions.json']);
});

test('Successful permission replacement retains mode and existing unrelated normalized fields', async t => {
  const f = await fixture(t); await chmod(f.file, 0o640);
  const result = f.api.writePermissionSettings({ askTools: ['Bash( git status )'] }, f.env);
  const actual = JSON.parse(await readFile(f.file, 'utf8'));
  assert.deepEqual(actual.allowedTools, ['read_file']); assert.deepEqual(actual.disallowedTools, ['write_file']);
  assert.deepEqual(actual.askTools, ['bash:git status']); assert.equal(result.skipPermissions, false);
  assert.equal((await stat(f.file)).mode & 0o777, 0o640);
  assert.deepEqual(await readdir(f.root), ['permissions.json']);
});

test('Existing permission symlink remains linked while its selected target is updated', async t => {
  const f = await fixture(t), target = path.join(f.root, 'selected', 'permissions.json');
  await mkdir(path.dirname(target)); await writeFile(target, f.original); await rm(f.file); await symlink('selected/permissions.json', f.file);
  f.api.writePermissionSettings({ skipPermissions: true }, f.env);
  assert.equal(await readlink(f.file), 'selected/permissions.json');
  assert.equal(JSON.parse(await readFile(target, 'utf8')).skipPermissions, true);
  assert.deepEqual(await readdir(path.dirname(target)), ['permissions.json']);
});

test('New permission files publish complete settings with no residual candidate', async t => {
  const f = await fixture(t); await rm(f.file);
  f.api.writePermissionSettings({ allowedTools: ['Read'], skipPermissions: true }, f.env);
  assert.equal(JSON.parse(await readFile(f.file, 'utf8')).skipPermissions, true);
  assert.deepEqual(await readdir(f.root), ['permissions.json']);
});

test('Cleanup failure retains exact primary cause and owned candidate without publishing it', async t => {
  for (const cleanupError of [false, new Error('unlink failure')]) {
    const f = await fixture(t, 'write', { cleanupError });
    assert.throws(() => f.api.writePermissionSettings({ skipPermissions: true }, f.env), error => {
      assert.ok(error instanceof AggregateError); assert.deepEqual(error.errors, [f.failure, cleanupError]);
      assert.equal(error.cause, f.failure); return true;
    });
    assert.equal(await readFile(f.file, 'utf8'), f.original);
    const names = await readdir(f.root);
    assert.equal(names.length, 2); assert.equal(names.filter(name => name.endsWith('.tmp')).length, 1);
  }
});

test('Exclusive temporary-name collision never deletes or overwrites an unowned candidate', async t => {
  const f = await fixture(t, undefined, { uuid: () => 'reserved' });
  const candidate = path.join(f.root, '.permissions.json.reserved.tmp');
  await writeFile(candidate, 'owned elsewhere');
  assert.throws(() => f.api.writePermissionSettings({ skipPermissions: true }, f.env), error => error.code === 'EEXIST');
  assert.equal(await readFile(candidate, 'utf8'), 'owned elsewhere');
  assert.equal(await readFile(f.file, 'utf8'), f.original);
});
