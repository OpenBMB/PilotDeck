import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { ProjectAutomationBundle } from '../../dist/src/cli/ProjectAutomationBundle.js';
import { createCronManager } from '../../dist/src/cron/runtime/CronManager.js';
import { createNativeCronProjectStorageProvider } from '../../dist/src/cron/runtime/CronProjectStorageProvider.js';
import { defaultCronConfig } from '../../dist/src/cron/config/parseCronConfig.js';
import { defaultAlwaysOnConfig } from '../../dist/src/always-on/config/parseAlwaysOnConfig.js';

function record(id) {
  return { moduleId: id, instanceId: id, implementationId: id, contract: id, contractVersion: '1',
    scope: { kind: 'process', id: 'finite-automation' }, instancePolicy: 'single', owner: 'selected-provider',
    provides: [{ port: id, version: '1', methods: [], capabilities: [] }], requires: [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], state: [],
    lifecycle: Object.fromEntries(['activate', 'ready', 'stopAccepting', 'drain', 'dispose', 'rollback'].map(key => [key, 'original owner'])),
    observation: { tracking: 'incomplete', producer: id, entities: [], queryScope: 'selected', gaps: 'controlled selected graph' } };
}
for (const invalid of ['throwing-reader', 'duplicate-authority', 'mixed-dependency-ownership-cycle']) {
  test(`W5 compiled automation ${invalid} refuses before manager factory acquisition`, () => {
    let acquired = 0;
    const a = record('a'), b = record('b');
    const options = { config: { cron: defaultCronConfig() }, pilotHome: process.env.PILOT_HOME,
      createCronManager() { acquired++; assert.fail('Invalid selected graph acquired manager'); } };
    if (invalid === 'throwing-reader') {
      const original = new Error('selected original reader failed');
      options.cronStorageProvider = { getModuleAssemblySnapshot() { throw original; } };
      assert.throws(() => new ProjectAutomationBundle(options), error => error === original);
    } else {
      const snapshot = { records: [a, b], bindings: [] };
      if (invalid === 'duplicate-authority') {
        const state = { entity: 'cron.task', field: 'task/run/event files', kind: 'authority', source: 'selected', revision: '0', persistenceOwner: 'original' };
        a.state = [state]; b.state = [state];
      } else {
        a.requires = [{ providerId: 'b', port: 'b', version: '1', methods: [] }];
        snapshot.ownership = [{ owner: b, member: a }];
      }
      options.moduleAssembly = snapshot;
      assert.throws(() => new ProjectAutomationBundle(options), invalid === 'duplicate-authority' ? /Duplicate state owner/ : /Cyclic module ownership/);
    }
    assert.equal(acquired, 0);
  });
}
test('W5 compiled automation Cron migration refusal drains prior acquired AO resource before publication', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'automation-partial-'));
  const config = defaultAlwaysOnConfig(); config.projects = { [join(home, 'project')]: { enabled: true } };
  const events = [], original = new Error('selected native Cron migration refusal');
  const provider = createNativeCronProjectStorageProvider();
  provider.migrateLegacy = async () => { events.push('cron:migrate'); throw original; };
  let resources = 0, publications = 0, managers = 0;
  const bundle = new ProjectAutomationBundle({ pilotHome: home, config: { alwaysOn: config, cron: defaultCronConfig() },
    cronStorageProvider: provider,
    createAlwaysOnManager: () => ({ getTools: () => [], bindAgentGateway() {},
      async start() { resources++; events.push('ao:start'); },
      async stop() { resources--; events.push('ao:stop'); } }),
    createCronManager(options) {
      managers++;
      const manager = createCronManager(options), stop = manager.stop.bind(manager);
      manager.stop = async () => { events.push('cron:stop'); await stop(); };
      return manager;
    } });
  bundle.attach({ agentGateway: { async *submitTurn() { assert.fail('No business dispatch during failed startup'); },
    async abortTurn() {}, async closeSession() {} }, updateSubsystems() { publications++; } });
  await assert.rejects(bundle.start(), error => error === original || error.cause === original || error.errors?.includes(original));
  assert.deepEqual(events, ['ao:start', 'cron:migrate', 'cron:stop', 'ao:stop']);
  assert.equal(resources, 0); assert.equal(publications, 0); assert.equal(managers, 1);
});
