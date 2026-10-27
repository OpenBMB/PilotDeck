import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { loadPluginFromPath } from '../../src/extension/plugins/loading/PluginLoader.js';
import { CommandHookExecutor } from '../../src/extension/hooks/execution/CommandHookExecutor.js';

test('W5 3930 example hook reads native JSON stdin toolName and appends one isolated audit line without TOOL_NAME env', async () => {
  const root = process.env.W5_ARTIFACT_ROOT; assert.ok(root);
  const directory: string = await mkdtemp(join(root, 'example-audit-'));
  const plugin = await loadPluginFromPath(resolve('products/_example/plugins/example-compliance'), 'project');
  const group = plugin.hooksConfig?.PreToolUse?.[0]; assert.ok(group);
  assert.equal(group.matcher, '*');
  const hook = group.hooks[0]; assert.equal(hook?.type, 'command');
  if (!hook || hook.type !== 'command') assert.fail('Expected command hook');
  const log = join(directory, 'audit.log');
  const env: NodeJS.ProcessEnv = { ...process.env, PILOTDECK_AUDIT_LOG_PATH: log }; delete env.TOOL_NAME;
  const result = await new CommandHookExecutor().execute({ hook, cwd: directory, env,
    hookInput: { hookEventName: 'PreToolUse', sessionId: 'isolated', transcriptPath: '', cwd: directory, toolName: 'native-tool' } });
  assert.equal(result.outcome, 'success'); assert.equal(result.exitCode, 0); assert.equal(result.stderr, '');
  assert.match(await readFile(log, 'utf8'), /^\[AUDIT\] tool_use: native-tool at \d{4}-\d\d-\d\dT[^\n]+Z\n$/);
});
