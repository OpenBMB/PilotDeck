import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { AlwaysOnManager } from '../../src/always-on/runtime/AlwaysOnManager.js';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultCronConfig } from '../../src/cron/config/parseCronConfig.js';
import { CronManager } from '../../src/cron/runtime/CronManager.js';
import { createCronRuntime } from '../../src/cron/runtime/CronRuntime.js';

const sessionCatalog = { async list() { return []; } };
const sessionTranscriptReader = {
  async read() { return { entries: [], diagnostics: [] }; },
  async readUserPromptDigest() { return { prompts: [] }; },
};
const names = (value: { getTools(): readonly { name: string }[] }) => value.getTools().map(tool => tool.name);

function alwaysOnOptions(config: ReturnType<typeof defaultAlwaysOnConfig>, pilotHome: string) {
  return { config, pilotHome, sessionCatalog, sessionTranscriptReader, logger: { info() {}, warn() {} } };
}

test('W5 current Always-On Manager owns one four-tool set across empty, disabled and enabled projects', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'ao-tool-assembly-gate-'));
  const project = join(home, 'project');
  const expected = ['always_on_discovery_plan', 'always_on_report', 'always_on_prepare_workspace', 'always_on_read_chat_history'];
  const cases = [
    ['empty', {}],
    ['disabled', { [project]: { enabled: false } }],
    ['enabled', { [project]: { enabled: true } }],
  ] as const;
  for (const [label, projects] of cases) {
    const config = defaultAlwaysOnConfig(); config.projects = projects;
    const manager = new AlwaysOnManager(alwaysOnOptions(config, home));
    try {
      assert.deepEqual(names(manager), expected, `${label} manager tool set`);
      const children = (manager as unknown as { runtimes: Array<{ getTools(): readonly unknown[] }> }).runtimes;
      assert.equal(children.length, label === 'enabled' ? 1 : 0, `${label} child count`);
      assert.ok(children.every(child => child.getTools().length === 0), `${label} child tools are manager-owned`);
    } finally { await manager.stop(); }
  }

  const config = defaultAlwaysOnConfig(); config.projects = { [project]: { enabled: true } };
  const direct = createAlwaysOnRuntime({ ...alwaysOnOptions(config, home), projectKey: project });
  const child = createAlwaysOnRuntime({ ...alwaysOnOptions(config, home), projectKey: project, skipToolCreation: true });
  try {
    assert.deepEqual(names(direct), expected, 'direct runtime owns tools when requested');
    assert.deepEqual(names(child), [], 'manager-created child mode contributes no duplicate tools');
  } finally { await direct.stop(); await child.stop(); }
});

test('W5 current Cron Manager gate exposes six tools only when enabled and child runtime stays tool-free', async () => {
  const home = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT!, 'cron-tool-assembly-gate-'));
  const project = join(home, 'project');
  const expected = ['cron_create', 'cron_list', 'cron_update', 'cron_delete', 'cron_stop', 'cron_run_now'];
  for (const enabled of [true, false]) {
    const config = { ...defaultCronConfig(), enabled };
    const manager = new CronManager({ config, pilotHome: home, logger: { info() {}, warn() {} } });
    try {
      assert.deepEqual(names(manager), enabled ? expected : [], `manager enabled=${enabled}`);
      if (enabled) {
        const child = await (manager as unknown as { ensureRuntime(projectKey: string): Promise<{ getTools(): readonly { name: string }[] }> }).ensureRuntime(project);
        assert.deepEqual(names(child), [], 'manager-created child contributes no duplicate tools');
        assert.deepEqual([...new Set([...names(manager), ...names(child)])], expected);
      }
    } finally { await manager.stop(); }
  }

  const direct = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey: project });
  const child = createCronRuntime({ config: defaultCronConfig(), pilotHome: home, projectKey: project, skipToolCreation: true });
  try {
    assert.deepEqual(names(direct), expected, 'direct runtime owns tools when requested');
    assert.deepEqual(names(child), [], 'skipToolCreation removes child duplicate registration');
  } finally { await direct.stop(); await child.stop(); }
});
