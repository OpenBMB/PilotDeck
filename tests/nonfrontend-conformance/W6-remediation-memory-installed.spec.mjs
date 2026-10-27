import assert from 'node:assert/strict';
import { readFile, readdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { registerHooks } from 'node:module';
import test from 'node:test';

const installed = join(process.env.W6_ARTIFACT_ROOT, 'current-consumer/node_modules/@pilotdeck/protocols');
const memory = join(installed, 'node_modules/edgeclaw-memory-core');
registerHooks({ resolve(specifier, context, nextResolve) {
  if (specifier === 'edgeclaw-memory-core') return { url: pathToFileURL(join(memory, 'lib/index.js')).href, shortCircuit: true };
  return nextResolve(specifier, context);
} });

test('ProjectMemoryBundle consumes installed tracked lib and forwards host execution without an SDK fallback', async () => {
  let files = 0;
  async function compare(relative = '') {
    for (const entry of await readdir(join(memory, 'lib', relative), { withFileTypes: true })) {
      const path = join(relative, entry.name);
      if (entry.isDirectory()) await compare(path);
      else { assert.ok((await readFile(join(memory, 'lib', path))).equals(await readFile(join('src/context/memory/edgeclaw-memory-core/lib', path))), path); files++; }
    }
  }
  await compare();
  assert.ok(files > 10);
  const { ProjectMemoryBundle } = await import(pathToFileURL(join(installed, 'dist/src/cli/ProjectMemoryBundle.js')).href);
  const { parseModelConfig } = await import(pathToFileURL(join(installed, 'dist/src/model/config/parseModelConfig.js')).href);
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT, 'memory-installed-'));
  const bundle = new ProjectMemoryBundle({ projectRoot: root,
    config: { enabled: true, provider: 'edgeclaw', captureStrategy: 'last_turn', includeAssistant: false, rootDir: join(root, 'store'), model: 'fixture/model' },
    modelConfig: parseModelConfig({ providers: { fixture: { protocol: 'openai-responses', url: 'http://127.0.0.1:1', apiKey: 'local-only', models: { model: {} } } } }),
  });
  try {
    const resources = bundle.stage();
    assert.equal(resources.memoryMaintenanceRequiresScope, true);
    const calls = [];
    const execution = { sessionId: 's', turnId: 't', runId: 'r', operationId: 'o' };
    await resources.memory.retrieve({ query: 'recall project context', sessionId: 's', projectRoot: root, recentMessages: [], modelCallRequired: true,
      modelExecution: execution, modelCall: async input => { calls.push(input.execution); return '{"route":"none"}'; } });
    assert.deepEqual(calls, [execution]);
    const controller = new AbortController(); controller.abort(new Error('controlled cancellation'));
    await assert.rejects(resources.memory.retrieve({ query: 'another context', sessionId: 's', projectRoot: root, recentMessages: [], signal: controller.signal,
      modelCallRequired: true, modelExecution: execution, modelCall: async () => assert.fail('preabort must not invoke host') }));
    assert.equal(calls.length, 1);
    const first = bundle.dispose(); assert.equal(bundle.dispose(), first); await first;
  } finally { await bundle.dispose(); await rm(root, { recursive: true, force: true }); }
});
