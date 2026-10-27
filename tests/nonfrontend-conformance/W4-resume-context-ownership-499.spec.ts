import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { AgentContextRuntime } from '../../src/context/ContextRuntime.js';
import type { AgentRuntimeDependencies } from '../../src/agent/runtime/AgentRuntimeDependencies.js';
import { unwrapDurableContextRuntime } from '../../src/agent/modules/context/durableContextRuntime.js';
import { resumeAgentSession, type ResumeSessionDependencyExtension } from '../../src/session/resume/resumeAgentSession.js';
import { ToolRegistry } from '../../src/tool/registry/ToolRegistry.js';

for (const asyncExtension of [false, true]) {
  test(`W4 499 original resume preserves selected Context ownership for ${asyncExtension ? 'async' : 'sync'} extension`, async () => {
    for (const scenario of [
      { name: 'owned', base: false, extension: true, replace: true, expected: true },
      { name: 'borrowed', base: true, extension: false, replace: true, expected: false },
      { name: 'omitted-owned', base: true, extension: undefined, replace: true, expected: true },
      { name: 'omitted-borrowed', base: false, extension: undefined, replace: true, expected: false },
      { name: 'ownership-only', base: false, extension: true, replace: false, expected: true },
    ]) {
      const home = await mkdtemp(join(tmpdir(), 'w4-resume-499-'));
      let baseDisposed = 0, selectedDisposed = 0;
      const base: AgentContextRuntime = {
        async prepareForModel() { return { messages: [], systemPromptParts: [], tools: [], diagnostics: [], boundaries: [] }; },
        dispose() { baseDisposed++; },
      };
      const selected: AgentContextRuntime = {
        async prepareForModel() { return { messages: [], systemPromptParts: [], tools: [], diagnostics: [], boundaries: [] }; },
        dispose() { selectedDisposed++; },
      };
      const extension = {
        ...(scenario.replace ? { context: selected } : {}),
        ...(scenario.extension === undefined ? {} : { ownedContext: scenario.extension }),
      };
      const extendDependencies: ResumeSessionDependencyExtension = asyncExtension
        ? async () => extension
        : () => extension;
      const dependencies: AgentRuntimeDependencies = {
        router: {} as never,
        tools: { registry: new ToolRegistry(), scheduler: { async executeAll() { throw new Error('Unexpected tool execution'); } } },
        context: base, ownedContext: scenario.base,
      };
      let composed: AgentRuntimeDependencies | undefined;
      const sessionId = `resume-${asyncExtension}-${scenario.name}`;
      const resumed = await resumeAgentSession({ sessionId, projectStorage: { projectRoot: home, pilotHome: home },
        config: { provider: 'test', model: 'test', cwd: home, permissionMode: 'default',
          permissionContext: { mode: 'default', cwd: home, additionalWorkingDirectories: [], canPrompt: false,
            bypassAvailable: false, rules: { allow: [], deny: [], ask: [] } } },
        dependencies, extendDependencies,
        __agentLoopFactory(input) {
          composed = input.dependencies;
          return { async *run() {}, abort() {} } as never;
        },
      });
      try {
        assert.ok(composed?.context);
        assert.equal(unwrapDurableContextRuntime(composed.context), scenario.replace ? selected : base, scenario.name);
        assert.equal(composed.ownedContext, scenario.expected, scenario.name);
        assert.equal(dependencies.context, base);
        assert.equal(dependencies.ownedContext, scenario.base);
        assert.equal(baseDisposed + selectedDisposed, 0);
      } finally {
        await resumed.handle.dispose('w4_resume_499');
      }
      assert.equal(baseDisposed, !scenario.replace && scenario.expected ? 1 : 0, scenario.name);
      assert.equal(selectedDisposed, scenario.replace && scenario.expected ? 1 : 0, scenario.name);
      await resumed.handle.dispose('w4_resume_499_duplicate');
      assert.equal(baseDisposed + selectedDisposed, scenario.expected ? 1 : 0, scenario.name);
    }
  });
}
