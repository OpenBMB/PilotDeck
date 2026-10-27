import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { normalizePermissionEntry, normalizePermissionSettings, readPermissionSettings,
  writePermissionSettings, getPermissionSettingsPath } from '../../ui/server/services/permissionSettings.js';

async function fixture(t) {
  const root = await mkdtemp(join(process.env.W6_REMEDIATION_SNAPSHOT, '.w6-permissions-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return { env: { PILOT_HOME: root }, path: join(root, 'permissions.json') };
}
const modeSource = readFileSync('ui/server/pilotdeck-bridge.js', 'utf8')
  .match(/export function resolvePermissionMode\([\s\S]*?\n}/)[0].replace('export ', '');
const mode = vm.runInNewContext(modeSource + ';resolvePermissionMode;', {
  normalizePermissionMode: value => ['default', 'bypassPermissions', 'plan'].includes(value) ? value : '',
  WEB_DEFAULT_PERMISSION_MODE: 'default',
});

test('Only explicit boolean permission bypass enables normalized persisted runtime mode', () => {
  for (const value of ['false', 'true', 1, -1, [], {}, null, undefined, 0, '']) {
    const normalized = normalizePermissionSettings({ skipPermissions: value });
    assert.equal(normalized.skipPermissions, false);
    assert.equal(mode({}, () => normalized), 'default');
  }
  assert.equal(normalizePermissionSettings({ skipPermissions: true }).skipPermissions, true);
  assert.equal(normalizePermissionSettings({ skipPermissions: false }).skipPermissions, false);
  assert.equal(mode({}, () => normalizePermissionSettings({ skipPermissions: true })), 'bypassPermissions');
  assert.equal(mode({ permissionMode: 'plan' }, () => ({ skipPermissions: true })), 'plan');
});

test('Native selected settings read never promotes string false into permission bypass', async t => {
  const f = await fixture(t);
  await writeFile(f.path, JSON.stringify({ skipPermissions: 'false', allowedTools: ['Read'] }));
  const actual = readPermissionSettings(f.env);
  assert.equal(actual.skipPermissions, false); assert.deepEqual(actual.allowedTools, ['read_file']);
  assert.equal(mode({}, () => actual), 'default');
  assert.equal(getPermissionSettingsPath(f.env), f.path);
});

test('Native partial permission save preserves existing lists and writes literal boolean policy', async t => {
  const f = await fixture(t);
  const first = writePermissionSettings({ skipPermissions: true, allowedTools: ['Read', ' Read ', 'read_file'],
    askTools: ['Bash( git status )'], disallowedTools: ['Write'] }, f.env);
  assert.equal(first.skipPermissions, true); assert.deepEqual(first.allowedTools, ['read_file']);
  assert.equal(writePermissionSettings({ allowedTools: ['Read'] }, f.env).skipPermissions, true);
  const saved = writePermissionSettings({ skipPermissions: 'false' }, f.env);
  assert.equal(saved.skipPermissions, false); assert.deepEqual(saved.allowedTools, ['read_file']);
  assert.deepEqual(saved.askTools, ['bash:git status']); assert.deepEqual(saved.disallowedTools, ['write_file']);
  const persisted = JSON.parse(await readFile(f.path, 'utf8'));
  assert.deepEqual(persisted, saved); assert.ok(Number.isFinite(Date.parse(saved.lastUpdated)));
});

test('Permission aliases ordered dedup defaults and unknown names retain original compatibility', () => {
  const aliases = { Read: 'read_file', Write: 'write_file', Edit: 'edit_file', NotebookEdit: 'edit_notebook',
    MultiEdit: 'edit_file', Glob: 'glob', Grep: 'grep', Bash: 'bash', Task: 'agent', TodoWrite: 'todo_write',
    WebFetch: 'web_fetch', WebSearch: 'web_search' };
  for (const [input, expected] of Object.entries(aliases)) assert.equal(normalizePermissionEntry(' ' + input + ' '), expected);
  assert.equal(normalizePermissionEntry('Bash( )'), 'bash');
  assert.equal(normalizePermissionEntry('custom: exact'), 'custom: exact');
  assert.deepEqual(normalizePermissionSettings({ allowedTools: ['Read', 'read_file', null, 1, '', 'custom', 'Write'],
    askTools: 'wrong', disallowedTools: {}, lastUpdated: 'original' }), {
    version: 1, allowedTools: ['read_file', 'custom', 'write_file'], askTools: [], disallowedTools: [],
    skipPermissions: false, lastUpdated: 'original',
  });
});

test('Missing and malformed selected permission files retain explicit original defaults', async t => {
  const f = await fixture(t);
  for (const malformed of [undefined, '{invalid', 'null', '[]']) {
    if (malformed !== undefined) await writeFile(f.path, malformed);
    const actual = readPermissionSettings(f.env);
    assert.equal(actual.version, 1); assert.equal(actual.skipPermissions, false);
    assert.deepEqual(actual.allowedTools, []); assert.deepEqual(actual.askTools, []); assert.deepEqual(actual.disallowedTools, []);
  }
});

test('Fallback permission arrays belong to each read and never leak into later partial saves', async t => {
  const f = await fixture(t), first = readPermissionSettings(f.env);
  first.allowedTools.push('borrowed-allow'); first.askTools.push('borrowed-ask'); first.disallowedTools.push('borrowed-deny');
  const second = readPermissionSettings(f.env);
  assert.deepEqual(second.allowedTools, []); assert.deepEqual(second.askTools, []); assert.deepEqual(second.disallowedTools, []);
  assert.notEqual(first.allowedTools, second.allowedTools);
  const saved = writePermissionSettings({ skipPermissions: false }, f.env);
  assert.deepEqual(saved.allowedTools, []); assert.deepEqual(saved.askTools, []); assert.deepEqual(saved.disallowedTools, []);
  assert.equal((await readFile(f.path, 'utf8')).includes('borrowed-'), false);
});
