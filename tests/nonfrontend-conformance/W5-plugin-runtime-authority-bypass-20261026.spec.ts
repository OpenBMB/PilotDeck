import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import { PluginContributionAuthority } from '../../src/cli/PluginContributionAuthority.js';
import { loadPluginFromPath, loadPluginOutputStylesFromPath, loadSkillFromPath } from '../../src/extension/plugins/loading/PluginLoader.js';

test('W5 raw runtime cannot publish a live builtin from the original authority managed tree during deletion', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'runtime-authority-'));
  const pilotHome = join(root, 'home'), managed = join(pilotHome, 'plugins'), target = join(managed, 'held');
  await mkdir(target, { recursive: true });
  const authority = new PluginContributionAuthority(join(root, 'authority.sqlite'));
  authority.claimDirectory(managed);
  const originalOwner = {}, release = authority.retainOwner(originalOwner);
  authority.sealDeletion(target, 'original-delete');
  let resourceClosed = false, invocations = 0;
  const runtime = new PluginRuntime({ projectRoot: join(root, 'project'), pilotHome,
    builtinPlugins: [{ name: 'held', path: target, source: 'builtin', manifest: { name: 'held' },
      routerContributions: [{ id: 'resource', createCustomRouter: () => ({ id: 'resource', async decide() {
        invocations++; assert.equal(resourceClosed, false); return { model: 'untracked-live-resource' };
      } }) }], dispose() { resourceClosed = true; } }] });
  try {
    // If refresh publishes, use its actual callback before asserting refusal.
    let refusal: unknown;
    try { await runtime.refresh(); } catch (error) { refusal = error; }
    const router = runtime.createView().lookupRouter('resource');
    if (router) await router.decide({} as never);
    authority.assertOwnerCoverage([originalOwner]);
    assert.equal(invocations, 0, 'Raw runtime published a callback outside the original owner set during durable deletion');
    assert.equal((refusal as { code?: string })?.code, 'result_unknown');
    assert.equal(router, undefined);
  } finally {
    await runtime.dispose(); authority.finishDeletion(target, 'original-delete'); release(); authority.releaseAfterDrain();
  }
});

test('W5 pure plugin skill and style parsing remains available without acquiring runtime resources or authority', async () => {
  assert.ok(process.env.W5_ARTIFACT_ROOT);
  const root = await mkdtemp(join(process.env.W5_ARTIFACT_ROOT, 'pure-plugin-'));
  const pluginPath = join(root, 'plugin'), skillPath = join(root, 'skill');
  await mkdir(join(pluginPath, 'output-styles'), { recursive: true });
  await mkdir(skillPath);
  await writeFile(join(pluginPath, 'plugin.json'), JSON.stringify({ name: 'pure', mcpServers: { inspect: { command: 'never-executed' } } }));
  await writeFile(join(pluginPath, 'output-styles', 'quiet.md'), 'PURE_STYLE');
  await writeFile(join(skillPath, 'SKILL.md'), 'PURE_SKILL');
  const plugin = await loadPluginFromPath(pluginPath, 'project');
  const style = await loadPluginOutputStylesFromPath(pluginPath, 'project');
  const skill = await loadSkillFromPath(skillPath, 'project');
  assert.equal(plugin.dispose, undefined); assert.equal(plugin.rebuild, undefined);
  assert.equal(plugin.routerContributions, undefined); assert.equal(plugin.toolContributions, undefined);
  assert.deepEqual(plugin.mcpServers, { inspect: { command: 'never-executed' } });
  assert.equal(style.outputStyles[0]?.content, 'PURE_STYLE');
  assert.equal(skill.skills?.[0]?.content, 'PURE_SKILL');
});
