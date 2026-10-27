import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import type { PilotDeckLoadedPlugin } from '../../src/extension/plugins/protocol/plugin.js';
import { PluginRuntimeExtensionResolver } from '../../src/context/extension/PluginRuntimeExtensionResolver.js';
import type { ExtensionResolver } from '../../src/context/extension/ExtensionResolver.js';
import { SessionToolCompositionBundle } from '../../src/cli/SessionToolCompositionBundle.js';
import { ToolRegistry, type PilotDeckToolDefinition } from '../../src/tool/index.js';
import { registerExtensionToolContributions } from '../../src/tool/registry/registerExtensionToolContributions.js';
import { getPilotExtensionPaths } from '../../src/pilot/paths.js';

function tool(name: string): PilotDeckToolDefinition {
  return {
    name,
    description: `${name} extension tool`,
    kind: 'custom',
    inputSchema: { type: 'object', properties: {} },
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    execute: async () => ({ content: [{ type: 'text', text: name }] }),
  };
}

function plugin(name: string, toolName: string): PilotDeckLoadedPlugin {
  return {
    name,
    path: `/w5-extension-factory/${name}`,
    source: 'builtin',
    manifest: { name, version: '1.0.0' },
    toolContributions: [{ tools: [tool(toolName)] }],
  };
}

async function compose(extension: Pick<ExtensionResolver, 'listToolContributions'>, base?: ToolRegistry) {
  return new SessionToolCompositionBundle({
    composeMcpTools: async () => base ?? new ToolRegistry(),
    extension,
    availability: { cwd: process.cwd(), env: {} },
    isAlwaysOnSession: false,
  }).compose();
}

test('W5 extension factory retains old registration on failed activation and revokes it before replacement', async () => {
  const builtinPlugins = [plugin('old-generation', 'w5_old_tool')];
  const runtime = new PluginRuntime({
    projectRoot: '/w5-extension-factory-project',
    pilotHome: '/w5-extension-factory-home',
    builtinPlugins,
  });
  let oldSession: Awaited<ReturnType<typeof compose>> | undefined;
  let newSession: Awaited<ReturnType<typeof compose>> | undefined;
  let oldLease: ReturnType<PluginRuntime['acquireSessionContributions']> | undefined;
  let newLease: ReturnType<PluginRuntime['acquireSessionContributions']> | undefined;
  try {
    await runtime.refresh();
    oldLease = runtime.acquireSessionContributions();
    oldSession = await compose(new PluginRuntimeExtensionResolver(oldLease.contributions));
    assert.equal(oldSession.registry.has('w5_old_tool'), true);
    assert.equal(oldSession.registry.has('w5_new_tool'), false);

    const failedActivationBase = new ToolRegistry();
    failedActivationBase.register(tool('activation_conflict'));
    await assert.rejects(
      compose({
        listToolContributions: () => [
          { namespace: 'new-generation', tool: tool('w5_new_tool') },
          { namespace: 'new-generation', tool: tool('activation_conflict') },
        ],
      }, failedActivationBase),
      /conflicts with an existing tool/,
    );
    assert.equal(failedActivationBase.state, 'disposed', 'failed activation rolls back its staged session registry');
    assert.equal(oldSession.registry.has('w5_old_tool'), true, 'failed activation does not revoke the captured old registration');

    builtinPlugins[0] = plugin('new-generation', 'w5_new_tool');
    await runtime.refresh();
    newLease = runtime.acquireSessionContributions();
    assert.notEqual(newLease.generation, oldLease.generation);
    assert.equal(oldSession.registry.has('w5_old_tool'), true, 'old session retains its original registration until released');

    await oldSession.registry.dispose();
    await oldLease.release();
    assert.equal(oldSession.registry.has('w5_old_tool'), false, 'old registration is revoked through its original registry owner');

    newSession = await compose(new PluginRuntimeExtensionResolver(newLease.contributions));
    assert.equal(newSession.registry.has('w5_new_tool'), true);
    assert.equal(newSession.registry.has('w5_old_tool'), false);
  } finally {
    await newSession?.registry.dispose();
    await oldSession?.registry.dispose();
    await newLease?.release();
    await oldLease?.release();
    await runtime.dispose();
  }
});

test('W5 PluginRuntime staging keeps a loaded disk generation and its leased callback on invalid refresh', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-runtime-'));
  const pilotHome = join(root, 'pilot-home');
  const paths = getPilotExtensionPaths(root, pilotHome);
  const diskPlugin = join(paths.projectPluginsDir, 'disk-plugin');
  await mkdir(diskPlugin, { recursive: true });
  const manifestPath = join(diskPlugin, 'plugin.json');
  await writeFile(manifestPath, JSON.stringify({ name: 'disk-plugin', version: '1.0.0' }));

  let callbackCalls = 0;
  let disposerCalls = 0;
  const callback = async () => {
    callbackCalls += 1;
    return { content: [{ type: 'text' as const, text: 'callback' }] };
  };
  const callbackTool = {
    ...tool('w5_runtime_callback'),
    execute: callback,
  };
  const injected: PilotDeckLoadedPlugin = {
    name: 'injected-plugin',
    path: join(root, 'injected-plugin'),
    source: 'builtin',
    manifest: { name: 'injected-plugin', version: '1.0.0' },
    toolContributions: [{ tools: [callbackTool] }],
    dispose: async () => { disposerCalls += 1; },
  };
  const runtime = new PluginRuntime({ projectRoot: root, pilotHome, builtinPlugins: [injected] });
  let lease: ReturnType<PluginRuntime['acquireSessionContributions']> | undefined;
  try {
    const first = await runtime.refreshWithReport();
    assert.equal(first.stagedFailures.length, 0);
    assert.ok(first.next.some(plugin => plugin.name === 'disk-plugin'));
    const generation = runtime.generation;
    const published = runtime.snapshot();
    const publishedInjected = published.find(plugin => plugin.name === 'injected-plugin');
    assert.equal(publishedInjected, injected);
    lease = runtime.acquireSessionContributions();
    const leasedTool = lease.contributions.tools.find(entry => entry.tool.name === 'w5_runtime_callback')?.tool;
    assert.notEqual(leasedTool, callbackTool, 'the contribution snapshot may clone the definition');
    assert.equal(leasedTool?.execute, callback);

    await writeFile(manifestPath, JSON.stringify({ version: 'staging-failure' }));
    const failed = await runtime.refreshWithReport();
    assert.ok(failed.stagedFailures.some(failure => failure.path === diskPlugin && failure.kind === 'plugin'));
    assert.equal(failed.generation, generation);
    assert.deepEqual(runtime.snapshot(), published, 'published generation remains unchanged');
    assert.equal(runtime.snapshot().find(plugin => plugin.name === 'injected-plugin'), injected);
    const retainedTool = lease.contributions.tools.find(entry => entry.tool.name === 'w5_runtime_callback')?.tool;
    assert.notEqual(retainedTool, callbackTool);
    assert.equal(retainedTool?.execute, callback);
    await leasedTool?.execute({}, {} as never);
    assert.equal(callbackCalls, 1, 'the original leased callback remains callable');
    assert.equal(disposerCalls, 0, 'staging failure does not dispose the published plugin');
  } finally {
    await lease?.release();
    await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
  assert.equal(disposerCalls, 1, 'the published disposer runs only at final owner disposal');
});

test('W5 extension registration rollback disposes each acquired handle after a later contribution fails', () => {
  class CapturingRegistry extends ToolRegistry {
    readonly captured: Array<ReturnType<ToolRegistry['register']>> = [];
    override register(definition: PilotDeckToolDefinition) {
      const registration = super.register(definition);
      this.captured.push(registration);
      return registration;
    }
  }
  const registry = new CapturingRegistry();
  registry.register(tool('w5_existing_conflict'));
  registry.captured.length = 0;
  assert.throws(() => registerExtensionToolContributions(registry, {
    listToolContributions: () => [
      { namespace: 'first', tool: tool('w5_acquired_first') },
      { namespace: 'later', tool: tool('w5_existing_conflict') },
    ],
  }), /conflicts with an existing tool/);
  assert.equal(registry.captured.length, 1);
  assert.equal(registry.captured[0]?.active, false, 'the acquired registration handle is disposed during rollback');
  assert.equal(registry.get('w5_acquired_first'), undefined, 'the partially registered tool is removed');
  assert.equal(registry.get('w5_existing_conflict')?.name, 'w5_existing_conflict');
  registry.dispose();
});
