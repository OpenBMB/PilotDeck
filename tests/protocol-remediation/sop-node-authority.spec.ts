import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { AgentHandle } from '../../src/agent/scope/AgentHandle.js';
import type { AgentTurnResult } from '../../src/agent/protocol/result.js';
import { TurnRunner, type AgentLoopRunner } from '../../src/agent/turn/TurnRunner.js';
import { InMemoryTranscriptWriter } from '../../src/session/transcript/InMemoryTranscriptWriter.js';
import type { SopCall } from '../../src/sop/execution/SopExecutionClient.js';
import { createSopNodeExecutor } from '../../src/sop/execution/createSopNodeExecutor.js';

for (const scenario of ['success', 'SessionEnd failure', 'aborted after effect'] as const) {
  test(`C independent: SOP respects original host result for ${scenario}`, async () => {
    const scope = await mkdtemp(join(tmpdir(), 'sop-host-authority-'));
    let hostType: AgentTurnResult['type'] | undefined;
    let effects = 0;
    let disposals = 0;
    const loop: AgentLoopRunner = {
      snapshotFileState: () => ({}),
      async *run(input) {
        effects++;
        const aborted = scenario === 'aborted after effect';
        const result: AgentTurnResult = {
          type: aborted ? 'aborted' : 'success', sessionId: input.turn.sessionId,
          turnId: input.turn.turnId, stopReason: aborted ? 'aborted_tools' : 'completed',
          usage: {}, permissionDenials: [], turns: 1,
          startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
          ...(aborted ? {} : { structuredOutput: { status: 'completed', output: { marker: 'candidate' } } }),
        };
        return { result, messages: input.turn.messages };
      },
    };
    const runner = new TurnRunner(loop, new InMemoryTranscriptWriter(), undefined, undefined,
      undefined, { cwd: scope, transcriptPath: '', collectFileArtifacts: false });
    const handle: Pick<AgentHandle, 'abort' | 'dispose' | 'submit'> = {
      abort() {},
      async dispose() { disposals++; await runner.dispose(); },
      async *submit(input, options = {}) {
        for await (const event of runner.run({
          sessionId: 'original-node', turnId: options.turnId ?? 'turn', input, messages: [],
          hostLifecycle: {
            async start() {},
            async end() { if (scenario === 'SessionEnd failure') throw new Error('C SessionEnd fault'); },
            settle() {},
          },
        })) {
          if (event.type === 'turn_completed') hostType = event.result.type;
          yield event;
        }
      },
    };
    const execute = createSopNodeExecutor({
      defaultModel: () => ({ provider: 'test', model: 'deterministic' }),
      createSession: async () => handle as AgentHandle,
    });
    const call: SopCall = {
      id: 'call', runId: 'run', executionId: 'execution', nodeId: 'node', invocation: 1,
      attempt: 1, scope, input: {}, history: [], node: {}, lease: { token: 'original-lease' },
    };
    try {
      const result = await execute(call, new AbortController().signal);
      assert.equal(hostType, scenario === 'success' ? 'success' : scenario === 'SessionEnd failure' ? 'error' : 'aborted');
      assert.equal(result.status, scenario === 'success' ? 'completed' : 'result_unknown');
      assert.equal(effects, 1);
      assert.equal(disposals, 1);
    } finally {
      await runner.dispose();
      await rm(scope, { recursive: true, force: true });
    }
  });
}
