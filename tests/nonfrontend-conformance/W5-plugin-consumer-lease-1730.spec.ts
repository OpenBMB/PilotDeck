import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PluginRuntime } from '../../src/extension/plugins/runtime/PluginRuntime.js';
import { PluginRuntimeExtensionResolver } from '../../src/context/extension/PluginRuntimeExtensionResolver.js';

test('W5 1730 original Runtime session and catalog leases keep consumer generation until exact release drains disposal', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-plugin-consumer-'));
  const projectRoot = join(root, 'project'), plugin = join(projectRoot, '.pilotdeck', 'plugins', 'native');
  const command = join(plugin, 'commands', 'local.md'), skill = join(plugin, 'skills', 'local', 'SKILL.md');
  await mkdir(join(plugin, 'commands'), { recursive: true }); await mkdir(join(plugin, 'skills', 'local'), { recursive: true });
  await writeFile(join(plugin, 'plugin.json'), JSON.stringify({ name: 'native', version: '1' }));
  await writeFile(command, '---\ndescription: Original command\n---\nOriginal command body');
  await writeFile(skill, '---\nname: local\ndescription: Original skill\n---\nOriginal skill body');
  const runtime = new PluginRuntime({ projectRoot, pilotHome: join(root, 'home') });
  await runtime.refresh(); const session = runtime.acquireSessionContributions(), catalog = runtime.acquireCommandCatalog();
  const resolver = new PluginRuntimeExtensionResolver(session.contributions);
  let disposal: Promise<void> | undefined;
  try {
    assert.equal(session.generation, catalog.generation); assert.equal(resolver.generation, session.generation);
    assert.match(resolver.listCommands()[0]?.content ?? '', /Original command body/);
    assert.equal(resolver.listSkills()[0]?.description, 'Original skill');
    await writeFile(command, '---\ndescription: Later command\n---\nLater command body');
    await writeFile(skill, '---\nname: local\ndescription: Later skill\n---\nLater skill body');
    await runtime.refresh();
    const later = runtime.acquireSessionContributions();
    const current = new PluginRuntimeExtensionResolver(later.contributions);
    assert.ok(later.generation > session.generation);
    assert.match(current.listCommands()[0]?.content ?? '', /Later command body/);
    assert.equal(current.listSkills()[0]?.description, 'Later skill');
    assert.match(resolver.listCommands()[0]?.content ?? '', /Original command body/);
    assert.equal(resolver.listSkills()[0]?.description, 'Original skill');
    assert.match(catalog.contributions.commands[0]?.content ?? '', /Original command body/);
    const copy = resolver.listCommands(); copy[0]!.content = 'consumer mutation';
    assert.match(resolver.listCommands()[0]?.content ?? '', /Original command body/);
    await later.release();
    disposal = runtime.dispose(); assert.equal(runtime.dispose(), disposal);
    let drained = false; void disposal.then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    assert.throws(() => runtime.acquireSessionContributions(), /draining/);
    assert.throws(() => runtime.acquireCommandCatalog(), /draining/);
    const sessionRelease = session.release(); assert.equal(session.release(), sessionRelease);
    await new Promise(resolve => setImmediate(resolve)); assert.equal(drained, false);
    const catalogRelease = catalog.release(); assert.equal(catalog.release(), catalogRelease);
    await Promise.all([sessionRelease, catalogRelease, disposal]);
    assert.equal(runtime.lifecycleState, 'disposed');
    assert.match(resolver.listCommands()[0]?.content ?? '', /Original command body/);
  } finally {
    await Promise.allSettled([session.release(), catalog.release()]); await disposal; await runtime.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
