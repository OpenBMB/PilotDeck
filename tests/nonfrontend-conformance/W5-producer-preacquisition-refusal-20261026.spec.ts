import assert from 'node:assert/strict';
import test from 'node:test';
import { nativeAutomationStorageAssembly } from '../../src/always-on/runtime/NativeAutomationStorageAssembly.js';
import { CronRuntime } from '../../src/cron/runtime/CronRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { createAlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createStandaloneAlwaysOnControl } from '../../src/always-on/runtime/createApplyHandler.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { SessionConfigOverrides } from '../../src/always-on/runtime/SessionConfigOverrides.js';
import { NativePlanTodoRuntime } from '../../src/plan-todo/runtime/NativePlanTodoRuntime.js';

test('W5 supplied full graph refuses before direct runtime, configured Manager, standalone or PlanTodo effects', () => {
  let effects = 0;
  const selected = nativeAutomationStorageAssembly({ moduleId: 'RefusalFixture', value: {}, methods: [], state: [],
    lifecycle: { activate: 'none', ready: 'none', stopAccepting: 'none', drain: 'none', dispose: 'none', rollback: 'none' } });
  const original = selected.records[0]!;
  const record = { ...original, requires: [{ providerId: 'absent', port: 'Absent', version: '1', methods: [] }] };
  const moduleAssembly = { records: [record], bindings: [{ value: {}, record }] };
  const projectKey = '/private/tmp/w5-never-acquired', pilotHome = '/private/tmp/w5-never-home';
  const catalog = { async list() { effects++; return []; } };
  const reader = { async read() { effects++; return { entries: [], diagnostics: [] }; },
    async readUserPromptDigest() { effects++; return { prompts: [] }; } };
  const provider = { create() { effects++; throw new Error('must not acquire'); } };
  const common = { projectKey, pilotHome, moduleAssembly, sessionCatalog: catalog, sessionTranscriptReader: reader,
    alwaysOnStorageProvider: provider };
  const config = defaultAlwaysOnConfig(); config.projects[projectKey] = { enabled: true };
  const factories = [
    () => new CronRuntime({ config: defaultCronConfig(), projectKey, pilotHome, moduleAssembly,
      cronStorageProvider: { ...provider, async migrateLegacy() { effects++; }, async listProjectKeys() { effects++; return []; }, async recordProjectKey() { effects++; } } }),
    () => createAlwaysOnRuntime({ ...common, config }),
    () => createAlwaysOnManager({ ...common, config }),
    () => createStandaloneAlwaysOnControl({ ...common, sessionOverrides: new SessionConfigOverrides(),
      agentGateway: { async *submitTurn() { effects++; }, async abortTurn() { effects++; }, async closeSession() { effects++; } } }),
    () => new NativePlanTodoRuntime({ sessionId: 'refusal', moduleAssembly,
      transcript: { recordSessionEvent() { effects++; } } as never, projections: { snapshot() { effects++; } } as never }),
  ];
  for (const factory of factories) {
    assert.throws(factory, /Unsatisfied module dependency/);
    assert.equal(effects, 0);
  }
});
