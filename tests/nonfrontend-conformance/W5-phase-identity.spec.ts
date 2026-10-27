import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { createAlwaysOnRuntime } from '../../src/always-on/runtime/AlwaysOnRuntime.js';
import { defaultAlwaysOnConfig } from '../../src/always-on/config/parseAlwaysOnConfig.js';
import { AlwaysOnRunContextRegistry } from '../../src/always-on/runtime/AlwaysOnRunContextRegistry.js';
import { resolveAlwaysOnPaths } from '../../src/always-on/storage/AlwaysOnPaths.js';
import { DiscoveryFire } from '../../src/always-on/runtime/DiscoveryFire.js';

test('W5 phase abort preserves public parent identity and fences the exact Gateway phase', async () => {
  const root = await mkdtemp(join(tmpdir(), 'w5-phase-'));
  const project = join(root, 'project');
  const contexts = new AlwaysOnRunContextRegistry();
  const paths = resolveAlwaysOnPaths({ pilotHome: root, projectKey: project });
  const aborts: Array<{ sessionKey: string; runId?: string }> = [];
  const runtime = createAlwaysOnRuntime({ config: defaultAlwaysOnConfig(), pilotHome: root,
    projectKey: project, runContexts: contexts, skipToolCreation: true });
  runtime.bindAgentGateway({ async *submitTurn() {}, async abortTurn(input) { aborts.push(input); },
    async closeSession() {} });
  const derive = { discovery: DiscoveryFire.deriveDiscoverySessionKey, workspace: DiscoveryFire.deriveWorkspaceSessionKey,
    execution: DiscoveryFire.deriveExecutionSessionKey, report: DiscoveryFire.deriveReportSessionKey };
  try {
    for (const kind of ['discovery', 'workspace', 'execution', 'report'] as const) {
      const sessionKey = derive[kind](project, 'parent');
      contexts.register({ kind, sessionKey, runId: 'parent', projectKey: project, paths } as Parameters<typeof contexts.register>[0]);
      const result = await runtime.abortRun({ projectKey: project, sessionKey });
      assert.equal(result.runId, 'parent');
      assert.equal(result.aborted, true);
      assert.equal(aborts.at(-1)?.runId, `parent.${kind === 'execution' ? 'execute' : kind}`);
      contexts.unregister(sessionKey);
    }
    assert.equal((await runtime.abortRun({ projectKey: project, sessionKey: derive.execution(project, 'parent') })).aborted, false);
    assert.equal(aborts.length, 4);
  } finally {
    await runtime.stop();
    await rm(root, { recursive: true, force: true });
  }
});
