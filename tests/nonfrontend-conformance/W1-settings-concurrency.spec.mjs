import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.env.W1_RUNTIME_ROOT;
assert.ok(root, 'W1_RUNTIME_ROOT must identify the isolated baseline snapshot');
const { updatePilotLocalSettings } = await import(pathToFileURL(resolve(root, 'dist/src/pilot/config/updateLocalSettings.js')));

test('two successful independent local settings updates retain both fields', async t => {
  const home = await mkdtemp(join(tmpdir(), 'W1-settings-'));
  t.after(() => rm(home, { recursive: true, force: true }));
  const path = join(home, 'pilotdeck.yaml');
  await writeFile(path, 'schemaVersion: 1\nagent:\n  model: test/test\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: https://fixture.test/v1\n      apiKey: fixture\n      models:\n        test: {}\n');
  const results = await Promise.all([
    updatePilotLocalSettings({ env: { PILOT_HOME: home }, settings: { agent: { maxContextTokens: 12000 } } }),
    updatePilotLocalSettings({ env: { PILOT_HOME: home }, settings: { extension: { includeHookEvents: true } } }),
  ]);
  assert.deepEqual(results.map(result => result.changedPaths), [['agent.maxContextTokens'], ['extension.includeHookEvents']]);
  const yaml = await import(pathToFileURL(resolve(root, 'node_modules/yaml/dist/index.js')));
  const saved = yaml.parse(await readFile(path, 'utf8'));
  assert.equal(saved.agent.maxContextTokens, 12000, 'first successful update must remain saved');
  assert.equal(saved.extension?.includeHookEvents, true, 'second successful update must remain saved');
});
