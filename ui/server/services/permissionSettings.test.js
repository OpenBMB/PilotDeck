import { afterEach, beforeEach, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getPermissionSettingsPath, readPermissionSettings, writePermissionSettings } from './permissionSettings.js';
import * as runtime from '../../../src/permission/settings.ts';

let env;
beforeEach(() => { env = { PILOT_HOME: mkdtempSync(join(tmpdir(), 'pd-pref-')) }; });
afterEach(() => rmSync(env.PILOT_HOME, { recursive: true, force: true }));

it.each([true, false])('migrates v1 skipPermissions=%s without opting into review', skipPermissions => {
  writeFileSync(getPermissionSettingsPath(env), JSON.stringify({
    version: 1, skipPermissions, allowedTools: ['Read'], askTools: ['Bash(rm:*)'],
  }));
  const expected = { mode: skipPermissions ? 'bypassPermissions' : 'default', skipPermissions,
    allowedTools: ['read_file'], askTools: ['bash:rm:*'] };
  expect(readPermissionSettings(env)).toMatchObject(expected);
  expect(runtime.readPermissionSettings(env)).toMatchObject(expected);
  writePermissionSettings({ disallowedTools: ['Write'] }, env);
  expect(runtime.readPermissionSettings(env)).toMatchObject({ ...expected, version: 2, disallowedTools: ['write_file'] });
});

it('round trips the reviewer across UI and gateway and respects legacy explicit writes', () => {
  writePermissionSettings({ mode: 'autoReview' }, env);
  runtime.writePermissionSettings({ askTools: ['web_search'] }, env);
  expect(readPermissionSettings(env)).toMatchObject({ mode: 'autoReview', skipPermissions: false, askTools: ['web_search'] });
  writePermissionSettings({ allowedTools: ['read_file'] }, env);
  expect(runtime.readPermissionSettings(env).mode).toBe('autoReview');
  runtime.writePermissionSettings({ skipPermissions: true }, env);
  expect(readPermissionSettings(env).mode).toBe('bypassPermissions');
  writePermissionSettings({ skipPermissions: false }, env);
  expect(runtime.readPermissionSettings(env)).toMatchObject({ mode: 'default', askTools: ['web_search'], allowedTools: ['read_file'] });
});

it('never turns malformed or unsupported modes into full access', () => {
  writeFileSync(getPermissionSettingsPath(env), '{"mode":"unknown","skipPermissions":true}');
  expect(runtime.readPermissionSettings(env).mode).toBe('default');
  expect(readPermissionSettings(env).mode).toBe('default');
});

it('keeps global rules and other projects when adding and removing a project override', () => {
  const empty = { allowedTools: [], askTools: [], disallowedTools: [] };
  writePermissionSettings({ allowedTools: ['web_search'] }, env);
  writePermissionSettings({ ...empty, projectKey: '/a', allowedTools: ['bash:npm test'] }, env);
  writePermissionSettings({ ...empty, projectKey: '/b', askTools: ['agent:type:explore'] }, env);
  writePermissionSettings({ ...empty, projectKey: '/a' }, env);
  runtime.writePermissionSettings({ mode: 'autoReview' }, env);
  const result = readPermissionSettings(env);
  expect(result.projectRules).toEqual({ '/b': { ...empty, askTools: ['agent:type:explore'] } });
  expect(result.allowedTools).toEqual(['web_search']);
  expect(result).toEqual(runtime.readPermissionSettings(env));
});

it('edits only the selected rules when the gateway saved a grant after the editor loaded', () => {
  const empty = { allowedTools: [], askTools: [], disallowedTools: [] };
  const grant = 'task_create:pnpm test';
  runtime.writePermissionSettings({ projectRules: { demo: { ...empty, allowedTools: [grant] } } }, env);
  const updated = writePermissionSettings({ projectKey: 'demo', previousProjectRules: null,
    ...empty, askTools: ['write_file'] }, env);
  expect(updated.projectRules.demo).toEqual({ ...empty, allowedTools: [grant], askTools: ['write_file'] });
  const previousProjectRules = updated.projectRules.demo;
  runtime.writePermissionSettings({ projectRules: { demo: { ...empty, askTools: ['write_file'] } } }, env);
  const edited = writePermissionSettings({ projectKey: 'demo', previousProjectRules,
    ...empty, allowedTools: [grant], disallowedTools: ['write_file'] }, env);
  expect(edited.projectRules.demo).toEqual({ ...empty, disallowedTools: ['write_file'] });
});

it('preserves the original file when either writer cannot parse it', () => {
  const path = getPermissionSettingsPath(env);
  const partial = '{"disallowedTools":[';
  writeFileSync(path, partial);
  expect(() => writePermissionSettings({ allowedTools: ['read_file'] }, env)).toThrow();
  expect(() => runtime.writePermissionSettings({ mode: 'default' }, env)).toThrow();
  expect(readFileSync(path, 'utf8')).toBe(partial);
});

it('keeps old overlapping restrictions until the user edits the exception', () => {
  const file = getPermissionSettingsPath(env);
  writeFileSync(file, JSON.stringify({ version: 2, disallowedTools: ['bash'], allowedTools: ['bash:git status:*'] }));
  const original = runtime.readPermissionSettings(env);
  expect(original).toEqual(readPermissionSettings(env));
  expect(original.legacyRuleKeys).toHaveLength(2);
  writePermissionSettings({ mode: 'autoReview' }, env);
  expect(runtime.readPermissionSettings(env).legacyRuleKeys).toEqual(original.legacyRuleKeys);
  writePermissionSettings({ allowedTools: [], reviewTools: ['bash:git status:*'] }, env);
  expect(runtime.readPermissionSettings(env).legacyRuleKeys).toHaveLength(1);
  expect(runtime.readPermissionSettings(env).reviewTools).toEqual(['bash:git status:*']);
  const changed = writePermissionSettings({ projectKey: 'one', allowedTools: [], askTools: [],
    disallowedTools: [], reviewTools: ['read_file'] }, env);
  expect(changed.projectRules.one.reviewTools).toEqual(['read_file']);
  expect(runtime.readPermissionSettings(env)).toEqual(changed);
});
