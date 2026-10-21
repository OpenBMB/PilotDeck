import assert from "node:assert/strict";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createAgentTool } from "../../src/tool/builtin/agent.js";
import { createWriteFileTool } from "../../src/tool/builtin/writeFile.js";
import { ToolRegistry } from "../../src/tool/registry/ToolRegistry.js";
import { ToolRuntime } from "../../src/tool/execution/ToolRuntime.js";
import { ConcurrentToolScheduler } from "../../src/tool/scheduler/ConcurrentToolScheduler.js";
import { createNodeExecutionWorldBundle, createExecutionWorldBundleWithOwner } from "../../src/tool/execution-world/ExecutionWorldBundle.js";
import { PermissionRuntime } from "../../src/permission/decision/PermissionRuntime.js";
import { createDefaultPermissionContext } from "../../src/permission/protocol/types.js";
import { createOneShotSubagentPort } from "../../src/agent/sub/OneShotSubagentPort.js";
import type { SubagentProvider, SubagentReport } from "../../src/agent/sub/SubagentProvider.js";
import type { AgentRuntimeDependencies } from "../../src/agent/runtime/AgentRuntimeDependencies.js";
import type { AgentRuntimeConfig } from "../../src/agent/runtime/AgentRuntimeConfig.js";
import type { PilotDeckToolRuntimeContext } from "../../src/tool/protocol/types.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("concurrent agent tools drain cancelled child handles without dropping completed effects or releasing borrowed world", { timeout: 10000 }, async () => {
  const root = await mkdtemp(join(tmpdir(), "pd-D-child-owner-"));
  const native = createNodeExecutionWorldBundle({ sandboxMode: "danger-full-access" });
  let worldDisposals = 0, providerDisposals = 0, nextChild = 0;
  const world = createExecutionWorldBundleWithOwner(native, async () => { worldDisposals++; await native.dispose(); });
  const controller = new AbortController();
  const slowReady = deferred(), slowDisposing = deferred(), slowRelease = deferred(), fastCompleted = deferred();
  const writes: string[] = [], disposals: string[] = [], sidechainDisposals: string[] = [];
  const identities: { child: string; session: string; parentSession: string; parentTurn: string; parentCall?: string }[] = [];
  const childRegistry = new ToolRegistry();
  childRegistry.register(createWriteFileTool({ fs: { ...world.fs, writeText: async (...args) => {
    writes.push(args[0]); return world.fs.writeText(...args);
  } } }));
  const childRuntime = new ToolRuntime(childRegistry, new PermissionRuntime());
  const childContext = (sessionId: string, mode: "default" | "bypassPermissions"): PilotDeckToolRuntimeContext => ({
    sessionId, turnId: `${sessionId}-turn`, cwd: root, permissionMode: mode,
    permissionContext: createDefaultPermissionContext({ cwd: root, mode, canPrompt: false }),
  });
  const provider: SubagentProvider = {
    name: "D-controlled-child", capabilities: { continuation: false, depthLimit: true, toolFilter: true },
    async start(request) {
      const label = request.directive;
      identities.push({ child: request.subagentId, session: request.subagentSessionId,
        parentSession: request.parentSessionId, parentTurn: request.parentTurnId, parentCall: request.parentToolCallId });
      const result = (async (): Promise<SubagentReport> => {
        if (label === "fast") {
          const denied = await childRuntime.execute({ id: "child-denied", name: "write_file",
            input: { file_path: join(root, "denied"), content: "must not write" } }, childContext(request.subagentSessionId, "default"));
          assert.equal(denied.type, "error", "parent agent approval cannot approve the child write");
          if (denied.type === "error") assert.equal(denied.error.code, "permission_required");
          await assert.rejects(access(join(root, "denied")), { code: "ENOENT" });
        }
        const written = await childRuntime.execute({ id: `child-${label}-write`, name: "write_file",
          input: { file_path: join(root, label), content: `${label} child bytes` } }, childContext(request.subagentSessionId, "bypassPermissions"));
        assert.equal(written.type, "success");
        if (label === "slow") {
          slowReady.resolve();
          await new Promise<never>((_resolve, reject) => {
            if (request.abortSignal?.aborted) reject(request.abortSignal.reason);
            else request.abortSignal?.addEventListener("abort", () => reject(request.abortSignal?.reason), { once: true });
          });
        }
        return { subagentId: request.subagentId, definitionId: request.definition.id, markdown: `${label} completed`,
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, turns: 1, durationMs: 1 };
      })();
      return { result, dispose: async () => {
        if (label === "slow") { slowDisposing.resolve(); await slowRelease.promise; }
        disposals.push(label);
      } };
    },
    async dispose() { providerDisposals++; },
  };
  const parentRegistry = new ToolRegistry();
  parentRegistry.register(createAgentTool({ uuid: () => `child-${++nextChild}` }));
  class ObservedParentRuntime extends ToolRuntime {
    override async execute(...args: Parameters<ToolRuntime["execute"]>) {
      const result = await super.execute(...args);
      if (result.toolCallId === "parent-fast") fastCompleted.resolve();
      return result;
    }
  }
  const parentRuntime = new ObservedParentRuntime(parentRegistry, new PermissionRuntime());
  const scheduler = new ConcurrentToolScheduler(parentRuntime, parentRegistry);
  const config: AgentRuntimeConfig = { provider: "fixture", model: "fixture", cwd: root,
    runMode: "agent", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: root, mode: "bypassPermissions" }) };
  const dependencies: AgentRuntimeDependencies = {
    router: {} as never, tools: { registry: parentRegistry, scheduler }, subagentProvider: provider,
    subagentTranscript: {
      subagentTranscriptResolver: id => ({ recordAcceptedInput() {}, recordDurableMessage() {},
        transcriptRelativePath: `subagents/${id}.jsonl`,
        async dispose() { sidechainDisposals.push(id); } }),
    },
  };
  const fork = createOneShotSubagentPort({ config, dependencies }).createForkApi({ sessionId: "parent", turnId: "parent-turn" });
  let settled = false;
  const pending = scheduler.executeAll(["fast", "slow"].map(label => ({ id: `parent-${label}`, name: "agent",
    input: { description: label, prompt: label, subagent_type: "general-purpose" } })), {
    ...childContext("parent", "bypassPermissions"), turnId: "parent-turn", subagent: fork, abortSignal: controller.signal,
  }).then(results => { settled = true; return results; });
  try {
    await Promise.all([fastCompleted.promise, slowReady.promise]);
    controller.abort(new Error("parent cancelled"));
    await slowDisposing.promise;
    assert.equal(settled, false, "batch must wait for the cancelled child's actual handle cleanup");
    assert.deepEqual(disposals, ["fast"]);
    assert.equal(sidechainDisposals.length, 1);
    assert.equal(providerDisposals, 0);
    assert.equal(worldDisposals, 0);
    assert.equal(await world.fs.readFile(join(root, "fast")).then(bytes => Buffer.from(bytes).toString()), "fast child bytes");
    assert.equal(await readFile(join(root, "slow"), "utf8"), "slow child bytes");
    slowRelease.resolve();
    const results = await pending;
    assert.deepEqual(results.map(result => [result.toolCallId, result.type]), [["parent-fast", "success"], ["parent-slow", "error"]]);
    if (results[1]!.type === "error") assert.equal(results[1]!.error.code, "tool_aborted");
    assert.deepEqual(disposals, ["fast", "slow"]);
    assert.equal(new Set(sidechainDisposals).size, 2);
    assert.deepEqual(writes.sort(), [join(root, "fast"), join(root, "slow")].sort());
    assert.equal(new Set(identities.map(identity => identity.session)).size, 2);
    assert.deepEqual(identities.map(identity => identity.parentCall), ["parent-fast", "parent-slow"]);
    assert.ok(identities.every(identity => identity.parentSession === "parent" && identity.parentTurn === "parent-turn" && identity.session !== "parent"));
    await world.fs.writeText(join(root, "parent-still-live"), "parent retains resource");
    assert.equal(providerDisposals, 0);
    assert.equal(worldDisposals, 0);
    await provider.dispose!();
    await world.dispose();
    assert.deepEqual([providerDisposals, worldDisposals], [1, 1]);
    if (process.env.PILOTDECK_D_AGENT_ARTIFACT_DIR) {
      await mkdir(process.env.PILOTDECK_D_AGENT_ARTIFACT_DIR, { recursive: true });
      await writeFile(join(process.env.PILOTDECK_D_AGENT_ARTIFACT_DIR, "owner-drain.json"), JSON.stringify({
        identities, results: results.map(result => ({ id: result.toolCallId, type: result.type })),
        childWrites: writes, handleDisposals: disposals, sidechainDisposals, providerDisposals, worldDisposals,
        deniedChildWrite: "no effect despite parent approval", cleanupGateBlockedBatch: true,
        scope: "Real agent builtin/ToolRuntime/scheduler/OneShot/SubAgentSession and file tools, controlled provider handles; no model/sidecar/Linux/remote or full child-wait routing certification",
      }, null, 2));
    }
  } finally {
    controller.abort(); slowRelease.resolve();
    await Promise.allSettled([pending]);
    await world.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
