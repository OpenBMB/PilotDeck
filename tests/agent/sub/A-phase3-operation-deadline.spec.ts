import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { snapshotSubagentDescriptor, parseSubagentDescriptor, foldSubagentDescriptor } from "../../../src/agent/sub/SubagentDescriptor.js";
import { SubAgentSession } from "../../../src/agent/sub/SubAgentSession.js";
import { SubagentSessionHost } from "../../../src/agent/sub/SubagentSessionHost.js";
import { SubagentContinuationManager } from "../../../src/agent/sub/SubagentContinuationManager.js";
import { SubagentProviderRegistry } from "../../../src/agent/sub/SubagentProviderRegistry.js";
import { SUBAGENT_DEFINITIONS } from "../../../src/agent/sub/builtinSubagentTypes.js";
import { createSubagentProjectSessionStorage } from "../../../src/session/storage/ProjectSessionStorage.js";
import { AgentSessionEventRecorder } from "../../../src/agent/session/AgentSessionEventRecorder.js";
import { AgentTurnInbox } from "../../../src/agent/session/AgentTurnInbox.js";
import type { AgentHandle } from "../../../src/agent/scope/AgentHandle.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import type { AgentRuntimeDependencies } from "../../../src/agent/runtime/AgentRuntimeDependencies.js";
import { createAgentLoopDeploymentFactory, resolveAgentLoopDeploymentProfile } from "../../../src/agent/modules/transport/AgentLoopDeploymentProfile.js";
import { NullContextRuntime } from "../../../src/context/NullContextRuntime.js";
import { ToolRegistry } from "../../../src/tool/registry/ToolRegistry.js";

const descriptor = { mode: "continuable" as const, provider: "local", definitionId: "explore",
  parentSessionId: "parent", label: "original", agentProvider: "fixture", agentModel: "local", definitionMaxTurns: null };

test("descriptor preserves absolute deadlines and legacy absence while rejecting invalid values", () => {
  for (const deadline of [undefined, "2000-01-01T00:00:00Z", "2099-10-21T10:20:30.123+08:00"]) {
    const saved = snapshotSubagentDescriptor({ ...descriptor, ...(deadline === undefined ? {} : { operationDeadline: deadline }) });
    assert.equal(saved.operationDeadline, deadline);
    assert.equal(Object.hasOwn(saved, "operationDeadline"), deadline !== undefined);
    assert.deepEqual(parseSubagentDescriptor(saved), saved);
  }
  for (const invalid of [null, 42, "", "invalid", "2099-10-21", "2099-10-21T10:20:30", "2099-99-21T10:20:30Z"]) {
    assert.throws(() => snapshotSubagentDescriptor({ ...descriptor, operationDeadline: invalid as string }), /operationDeadline/);
    assert.throws(() => parseSubagentDescriptor({ ...descriptor, version: 2, operationDeadline: invalid }), /operationDeadline/);
  }
});

test("one-shot Session supplies the original deadline and child identity to the official stdio runner", { timeout: 45_000 }, async t => {
  const registry = new ToolRegistry();
  t.after(() => registry.dispose());
  const deadline = "2099-10-21T10:20:30.123+08:00";
  const seen: Array<string | undefined> = [];
  let modelCalls = 0;
  const officialFactory = createAgentLoopDeploymentFactory(resolveAgentLoopDeploymentProfile({ env: {} }));
  const config: AgentRuntimeConfig = { provider: "fixture", model: "local", cwd: process.cwd(),
    permissionMode: "bypassPermissions", permissionContext: { mode: "bypassPermissions", cwd: process.cwd(),
      canPrompt: false, bypassAvailable: true, additionalWorkingDirectories: [], rules: { allow: [], deny: [], ask: [] } } };
  const dependencies: AgentRuntimeDependencies = { context: new NullContextRuntime(),
    subagentComposition: { createContext: () => new NullContextRuntime() },
    agentLoopFactory: input => {
      const runner = officialFactory(input);
      return { snapshotFileState: () => runner.snapshotFileState(), async dispose() { await runner.dispose?.(); },
        async *run(turnInput) {
          seen.push(turnInput.execution?.identity?.operationDeadline);
          if (turnInput.execution?.identity) {
            assert.equal(turnInput.execution.identity.runId, `${turnInput.turn.sessionId}:${turnInput.turn.turnId}:run`);
            assert.equal(turnInput.execution.identity.operationId, undefined);
            assert.equal(turnInput.execution.identity.idempotencyKey, undefined);
          }
          return yield* runner.run(turnInput);
        } };
    },
    tools: { registry, scheduler: { async executeAll() { assert.fail("no tools"); } } },
    router: { async *stream() { assert.fail("must execute prepared request"); },
      async decide({ request }) { return { provider: request.provider, model: request.model, scenarioType: "default",
        isSubagent: true, orchestrating: false, resolvedFrom: "fallback", mutations: {} }; },
      async *execute() {
        modelCalls++;
        yield { type: "text_delta", text: "Result: bounded" };
        yield { type: "message_end", finishReason: "stop" };
      } } };
  for (const operationDeadline of [deadline, undefined]) {
    await new SubAgentSession({ definition: SUBAGENT_DEFINITIONS.explore, directive: "Inspect deadline",
      parentConfig: config, parentDependencies: dependencies, parentSessionId: "parent", parentTurnId: "parent-turn",
      subagentSessionId: `child-${seen.length}`, subagentId: `child-${seen.length}`,
      ...(operationDeadline === undefined ? {} : { operationDeadline }) }).runSidecar();
  }
  assert.deepEqual(seen, [deadline, undefined]);
  assert.equal(modelCalls, 2);
});

test("native child admission retains a stricter deadline and cold Manager rejects it before resume", async t => {
  const root = await mkdtemp(join(tmpdir(), "A-deadline-native-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const parent = { sessionId: "parent", state: "active" } as AgentHandle;
  const host = new SubagentSessionHost();
  host.bindParent({ parent, config: {} as AgentRuntimeConfig, dependencies: {} as AgentRuntimeDependencies,
    projectStorage: { projectRoot: root, pilotHome: root } });
  const providers = new SubagentProviderRegistry();
  let resumes = 0;
  const manager = new SubagentContinuationManager({ providers, agents: { get: id => id === "parent" ? parent : undefined },
    host: { create: async () => assert.fail("must not create"), inspect: request => host.inspect(request),
      resume: async () => { resumes++; return assert.fail("expired admission must reject before resume"); } } });
  t.after(async () => { await manager.dispose(); await providers.dispose(); });
  for (const originalDeadline of ["2099-10-21T10:20:30Z", undefined]) {
    const childSessionId = originalDeadline === undefined ? "legacy" : "bounded";
    const storage = createSubagentProjectSessionStorage({ projectRoot: root, pilotHome: root,
      parentSessionId: "parent", sessionId: childSessionId });
    const saved = snapshotSubagentDescriptor({ ...descriptor,
      ...(originalDeadline === undefined ? {} : { operationDeadline: originalDeadline }) });
    await storage.transcript.recordSessionEvent(childSessionId, "creation", { type: "subagent_descriptor", descriptor: saved });
    const inbox = new AgentTurnInbox({ sessionId: childSessionId, recorder: new AgentSessionEventRecorder(storage.transcript) });
    const queued = { itemId: "tightened", turnId: "followup", input: { type: "text" as const, text: "Continue" },
      submitOptions: { execution: { runId: `${childSessionId}:followup:run`, operationDeadline: "2000-01-01T00:00:00Z" } } };
    await inbox.enqueue(queued);
    await storage.dispose();
    const bytes = await readFile(storage.transcriptPath, "utf8");
    const entries = (await host.inspect({ parent, childSessionId })).entries;
    assert.deepEqual(foldSubagentDescriptor(entries), saved);
    const coldInbox = new AgentTurnInbox({ sessionId: childSessionId,
      recorder: new AgentSessionEventRecorder(storage.transcript), restoredEntries: entries });
    assert.deepEqual(coldInbox.peek(), queued);
    await assert.rejects(manager.followup({ parent, childSessionId, input: { type: "text", text: "Cold continue" },
      operationDeadline: "2099-12-31T00:00:00Z" }), /operation deadline exceeded/);
    assert.deepEqual((await host.inspect({ parent, childSessionId })).entries, entries);
    assert.equal(await readFile(storage.transcriptPath, "utf8"), bytes);
  }
  assert.equal(resumes, 0);
});
