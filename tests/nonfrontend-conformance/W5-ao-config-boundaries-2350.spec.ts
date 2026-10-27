import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig, parseAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import type { PilotConfigDiagnostic } from '../../src/pilot/config/types.js';

test('W5 2350 config distinguishes absent and malformed sections while retaining fatal diagnostics', () => {
  const absent: PilotConfigDiagnostic[] = [];
  assert.equal(parseAlwaysOnConfig(undefined, absent), undefined); assert.deepEqual(absent, []);
  for (const value of [null, [], 'invalid', false]) {
    const diagnostics: PilotConfigDiagnostic[] = [];
    assert.equal(parseAlwaysOnConfig(value, diagnostics), undefined);
    assert.deepEqual(diagnostics.map(({ code, severity, path, recoverable }) => ({ code, severity, path, recoverable })),
      [{ code: 'ALWAYS_ON_CONFIG_INVALID', severity: 'fatal', path: 'alwaysOn', recoverable: false }]);
  }
  const diagnostics: PilotConfigDiagnostic[] = [];
  const parsed = parseAlwaysOnConfig({ trigger: [], projects: null }, diagnostics);
  assert.deepEqual(parsed, defaultAlwaysOnConfig());
  assert.deepEqual(diagnostics.map(item => [item.code, item.severity, item.path, item.recoverable]), [
    ['ALWAYS_ON_TRIGGER_INVALID', 'fatal', 'alwaysOn.trigger', false],
    ['ALWAYS_ON_PROJECTS_INVALID', 'fatal', 'alwaysOn.projects', false],
  ]);
});

test('W5 2350 config numeric boundaries retain zero budgets and finite fractions only where accepted', () => {
  const defaults = defaultAlwaysOnConfig().trigger;
  const fields = ['tickIntervalMinutes', 'cooldownMinutes', 'dailyBudget', 'heartbeatStaleSeconds', 'recentUserMsgMinutes'] as const;
  for (const field of fields) {
    const acceptsZero = !['tickIntervalMinutes', 'heartbeatStaleSeconds'].includes(field);
    const acceptsFraction = field !== 'dailyBudget';
    for (const value of [0, 0.5, -1, NaN, Infinity, '1']) {
      const diagnostics: PilotConfigDiagnostic[] = [];
      const config = parseAlwaysOnConfig({ trigger: { [field]: value } }, diagnostics)!;
      const valid = value === 0 ? acceptsZero : value === 0.5 && acceptsFraction;
      assert.equal(config.trigger[field], valid ? value : defaults[field]);
      assert.deepEqual(diagnostics.map(item => [item.code, item.path, item.severity, item.recoverable]), valid ? []
        : [['ALWAYS_ON_NUMBER_INVALID', 'alwaysOn.trigger.' + field, 'warning', true]]);
    }
  }
  const diagnostics: PilotConfigDiagnostic[] = [];
  assert.equal(parseAlwaysOnConfig({ trigger: { preferChannel: '  selected  ' } }, diagnostics)!.trigger.preferChannel, '  selected  ');
  assert.deepEqual(diagnostics, []);
  const invalidChannelDiagnostics: PilotConfigDiagnostic[] = [];
  assert.equal(parseAlwaysOnConfig({ trigger: { preferChannel: '' } }, invalidChannelDiagnostics)!.trigger.preferChannel, 'web');
  assert.equal(invalidChannelDiagnostics[0].code, 'ALWAYS_ON_TRIGGER_PREFER_CHANNEL_INVALID');
});

test('W5 2350 config removes legacy fields without granting enablement and resolves duplicate project spellings in order', () => {
  const artifact = process.env.W5_ARTIFACT_ROOT; assert.ok(artifact);
  const project = join(artifact!, 'project'), alias = project + '/child/..';
  const diagnostics: PilotConfigDiagnostic[] = [];
  const raw = { enabled: true, discovery: {}, plan: {}, cron: {}, dormancy: {}, workspace: {}, execution: {}, extra: true,
    language: 'invalid', trigger: { enabled: true }, projects: {
      [alias]: { enabled: true, sessionKey: 'legacy', workspace: {}, extra: true },
      [project]: { enabled: 'true' }, bad: null, ' ': { enabled: true },
    } };
  const before = JSON.stringify(raw), parsed = parseAlwaysOnConfig(raw, diagnostics)!;
  assert.deepEqual(parsed.projects, { [resolve(project)]: { enabled: false } });
  assert.equal(parsed.language, undefined); assert.equal(JSON.stringify(raw), before);
  assert.equal(diagnostics.filter(item => item.code === 'ALWAYS_ON_FIELD_REMOVED').length, 10);
  assert.ok(diagnostics.some(item => item.code === 'ALWAYS_ON_UNKNOWN_FIELD' && item.path === 'alwaysOn.extra'));
  assert.ok(diagnostics.some(item => item.code === 'ALWAYS_ON_PROJECT_UNKNOWN_FIELD' && item.path?.endsWith('.extra')));
  assert.ok(diagnostics.some(item => item.code === 'ALWAYS_ON_PROJECT_INVALID' && item.severity === 'fatal'));
  const first = defaultAlwaysOnConfig(), second = defaultAlwaysOnConfig();
  first.trigger.dailyBudget = 99; first.projects[project] = { enabled: true };
  assert.equal(second.trigger.dailyBudget, 4); assert.deepEqual(second.projects, {});
});
