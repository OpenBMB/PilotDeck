import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { loadPluginFromPath } from '../../src/extension/plugins/loading/PluginLoader.js';

test('W5 3790 example compliance manifest exposes its configured audit report command through native loading', async () => {
  const root = resolve('products/_example/plugins/example-compliance');
  const files = ['plugin.json', 'hooks/hooks.json', 'commands/audit-report.md'].map(f => resolve(root, f));
  const before = await Promise.all(files.map(async file => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs })));
  const plugin = await loadPluginFromPath(root, 'project');
  assert.equal(plugin.name, 'example-compliance');
  assert.equal(plugin.hooksConfig?.PreToolUse?.[0]?.hooks[0]?.type, 'command');
  assert.deepEqual(await Promise.all(files.map(async file => ({ bytes: await readFile(file), mtime: (await stat(file)).mtimeMs }))), before);
  assert.equal(plugin.commands?.length, 1, 'The example manifest explicitly configures commands/audit-report.md;native load must expose that command.');
  assert.equal(plugin.commands?.[0]?.name, 'example-compliance:audit-report');
  assert.ok(plugin.commands?.[0]?.content.includes('/tmp/pilotdeck-audit.log'));
});
