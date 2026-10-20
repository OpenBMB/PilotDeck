import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentLoop } from "../../../../src/agent/loop/AgentLoop.ts";
import { createSidecarAgentTurnCapabilities } from "../../../../src/agent/runtime/createSidecarAgentTurnCapabilities.ts";
import { createRouterModelInvokerPort } from "../../../../src/agent/modules/llm/routerModelInvokerAdapter.ts";
import { createRouterRuntime } from "../../../../src/router/RouterRuntime.ts";
import { parseRouterConfig } from "../../../../src/router/config/parseRouterConfig.ts";
import { parseModelConfig } from "../../../../src/model/config/parseModelConfig.ts";
import { createModelRuntime } from "../../../../src/model/ModelRuntime.ts";
import { createDefaultPermissionContext } from "../../../../src/permission/index.ts";
import { HookRuntime } from "../../../../src/extension/hooks/execution/HookRuntime.ts";
import { LifecycleRuntime } from "../../../../src/lifecycle/index.ts";
import { JsonlInvocationLogSink } from "../../../../src/storage/invocationStorage.ts";
import { createDurableModelInvokerPort } from "../../../../src/agent/modules/llm/durableModelInvokerPort.ts";
import { AgentSessionEventRecorder } from "../../../../src/agent/session/AgentSessionEventRecorder.ts";
import { JsonlTranscriptWriter } from "../../../../src/session/transcript/JsonlTranscriptWriter.ts";
import { commitTranscript } from "../../../../src/agent/runtime/context/CommitReceipt.ts";

const coldTranscript = process.argv.includes("--cold-transcript");
const root = await mkdtemp(join(tmpdir(), "c-loop-role-budget-"));
const results = [];
try {
  for (const threshold of [null, 0, 1]) {
    const name = threshold === null ? "no-cost-policy" : `cost-limit-${threshold}`;
    let fetchCalls = 0, toolCalls = 0;
    const counts = { stage: 0, append: 0 };
    const modelConfig = parseModelConfig({ providers: { audit: { protocol: "openai",
      url: "https://provider.invalid/v1", apiKey: "not-used",
      models: { "Qwen3.5-27B": { capabilities: { supportsStreaming: true, supportsToolUse: true } } },
    } } });
    const parsed = parseRouterConfig({ enabled: true, scenarios: { default: "audit/Qwen3.5-27B" },
      tokenSaver: { enabled: false }, stats: { enabled: false },
      autoOrchestrate: { enabled: false, triggerTiers: [], slimSystemPrompt: false, subagentMaxTokens: 1 },
      zeroUsageRetry: { enabled: false, maxAttempts: 1 },
      transientRetry: { enabled: false, maxAttempts: 1, baseDelayMs: 0, maxDelayMs: 0 },
    }, modelConfig);
    assert.deepEqual(parsed.diagnostics, []);
    const router = createRouterRuntime(parsed.config, { modelRuntime: createModelRuntime(modelConfig, {
      fetch: async () => { fetchCalls++; throw new Error("Unexpected send after admission rejection"); },
    }) });
    const nativeAttempts = [], preparedInputs = [], settlements = [], hookAccounting = [], lifecycleAccounting = [];
    const lifecycleCalls = [], callbackInputs = [], unitEvents = [];
    const adapter = createRouterModelInvokerPort({ ...router, execute(decision, request, context) {
      return router.execute(decision, request, { ...context, onAttemptAccounting(attempt) {
        nativeAttempts.push(structuredClone(attempt)); context.onAttemptAccounting?.(attempt);
      } });
    } }, { isMainAgent: true });
    const model = { ...adapter,
      async prepare(input) {
        const prepared = await adapter.prepare(input);
        preparedInputs.push({ tools: input.request.tools?.map(tool => tool.name), decision: structuredClone(prepared.opaque) });
        return prepared;
      },
      async settleInvocation(input) {
        const bill = await adapter.settleInvocation(input); settlements.push(structuredClone(bill)); return bill;
      },
    };
    const plugin = { id: "c-role-budget-observer", apiVersion: 2, create: () => ({ hooks: {
      afterModel(view) { hookAccounting.push({ stage: "afterModel", accounting: structuredClone(view.accounting) }); return {}; },
      afterInvocation(view) { hookAccounting.push({ stage: "afterInvocation", accounting: structuredClone(view.accounting) }); return {}; },
    } }) };
    const config = { provider: "audit", model: "Qwen3.5-27B", cwd: root, permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: root, mode: "default" }),
      agentLoop: { plugins: [{ id: plugin.id }] } };
    const hooks = new HookRuntime(threshold === null ? {} : {
      PostModelInvocation: [{ hooks: [{ type: "callback", name: "c-role-budget-cost-policy" }] }],
    });
    if (threshold !== null) hooks.getCallbackExecutor().register("c-role-budget-cost-policy", async ({ hookInput }) => {
      callbackInputs.push(structuredClone(hookInput));
      return JSON.stringify(hookInput.accounting.knownCostUsd > threshold
        ? { continue: false, stopReason: "C_ROLE_BUDGET_ESTIMATED_COST_LIMIT" } : {});
    });
    const lifecycle = new LifecycleRuntime(hooks);
    const writer = coldTranscript ? new JsonlTranscriptWriter({ path: join(root, `${name}.jsonl`) }) : undefined;
    const recorder = writer ? new AgentSessionEventRecorder(writer) : undefined;
    const sink = new JsonlInvocationLogSink({ root: join(root, name) });
    const countedSink = { stage(record) { counts.stage++; return sink.stage(record); },
      append(record) { counts.append++; return sink.append(record); } };
    const capabilities = createSidecarAgentTurnCapabilities(config, {
      ports: { model: recorder ? createDurableModelInvokerPort(model, recorder) : model, toolExecution: { list: () => [{ name: "audit_tool", kind: "custom", title: "Audit Tool",
        description: "Unused probe tool", inputSchema: { type: "object", properties: {} },
        execute: async () => { toolCalls++; throw new Error("Unexpected tool execution"); } }],
        executeAll: async () => { toolCalls++; throw new Error("Unexpected tool execution"); } } },
      context: { prepareForModel: async input => ({ messages: input.messages, tools: input.tools,
        systemPromptParts: [], diagnostics: [], boundaries: [] }) },
      lifecycle: { async dispatch(input) {
        lifecycleCalls.push(input.event);
        if (input.event === "PostModelInvocation") lifecycleAccounting.push(structuredClone(input.payload.accounting));
        return lifecycle.dispatch(input);
      } },
    });
    const loop = new AgentLoop(config, capabilities, [plugin]);
    const unsubscribe = loop.subscribeUnitEvents(event => unitEvents.push(structuredClone(event)));
    try {
      const events = [];
      const sessionId = `c-loop-role-${name}`, turnId = `${sessionId}:turn`;
      const messages = [{ role: "user", content: [{ type: "text", text: "Synthetic budget admission probe, do not call any tool." }] }];
      if (writer) { await writer.recordAcceptedInput(sessionId, turnId, messages); await recorder.startTurn(sessionId, turnId); }
      const iterator = loop.run({ turn: { sessionId, turnId, messages },
        execution: { workspaceId: "c-loop-role-workspace" }, host: { invocationLogSink: countedSink,
          ...(writer ? { persistence: { commitMessage(message, operationId) {
            return commitTranscript(writer, operationId, message, () => writer.recordDurableMessage(sessionId, turnId, message));
          } } } : {}) } });
      let result;
      while (true) { const next = await iterator.next(); if (next.done) { result = next.value; break; } events.push(next.value); }
      assert.equal(preparedInputs.length, 1);
      assert.deepEqual(preparedInputs[0].tools, ["audit_tool"]);
      assert.equal(preparedInputs[0].decision.isSubagent, true);
      assert.equal(fetchCalls, 0); assert.equal(toolCalls, 0);
      assert.deepEqual(counts, { stage: 0, append: 0 });
      assert.deepEqual(nativeAttempts, []);
      assert.equal(settlements.length, 1);
      const bill = settlements[0];
      assert.equal(bill.coverage, "single_attempt_estimate");
      assert.equal(bill.attempts[0].status, "failed");
      assert.equal(bill.attempts[0].usageSource, "estimated");
      assert.ok(bill.knownCostUsd > 0);
      assert.equal(lifecycleAccounting.length, 1);
      assert.deepEqual(lifecycleAccounting[0], bill);
      for (const hook of hookAccounting) assert.deepEqual(hook.accounting, bill);
      assert.deepEqual(hookAccounting.map(hook => hook.stage), threshold === 0 ? ["afterModel"] : ["afterModel", "afterInvocation"]);
      assert.equal(callbackInputs.length, threshold === null ? 0 : 1);
      if (callbackInputs.length) assert.deepEqual(callbackInputs[0].accounting, bill);
      assert.equal(result.result.type, "error");
      assert.deepEqual(result.result.usage, {});
      assert.equal(events.filter(event => event.type === "turn_completed").length, 1);
      if (threshold === 0) {
        assert.equal(result.result.stopReason, "tool_error");
        assert.equal(result.result.errors[0].message, "C_ROLE_BUDGET_ESTIMATED_COST_LIMIT");
        assert.equal(lifecycleCalls.includes("StopFailure"), false);
      } else { assert.match(JSON.stringify(result.result.errors), /subagent_budget_exceeded|Sub-agent budget exceeded/); }
      assert.equal(router.stats.snapshot().totalRequests, 0);
      let cold;
      if (writer) {
        await recorder.completeTurn(result.result); await writer.close();
        const path = join(root, `${name}.jsonl`), before = await readFile(path, "utf8");
        const source = `import {readFile} from "node:fs/promises";
          import {readTranscript} from "./src/session/transcript/TranscriptReader.ts";
          import {replayTranscriptEntries} from "./src/session/transcript/TranscriptReplay.ts";
          const path=process.argv[1],before=await readFile(path,"utf8");
          const history=await readTranscript(path),replay=replayTranscriptEntries(history.entries);
          console.log(JSON.stringify({pid:process.pid,entries:history.entries.length,readDiagnostics:history.diagnostics,
            replayDiagnostics:replay.diagnostics,results:history.entries.filter(e=>e.type==="turn_result"),
            modelEvents:history.entries.filter(e=>e.type==="model_stream_event").map(e=>({sequence:e.sequence,event:e.event})),
            operationEntries:history.entries.filter(e=>e.type.startsWith("agent_loop_operation_")).length,
            entryTypes:history.entries.map(e=>e.type),replayUsage:replay.usage,replayMessages:replay.messages.length,
            fileUnchanged:before===await readFile(path,"utf8")}));`;
        const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", source, path],
          { cwd: process.cwd(), stdio: ["ignore", "pipe", "pipe"] });
        const exit = new Promise((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
        let output = "", error = "";
        child.stdout.on("data", chunk => { output += String(chunk); }); child.stderr.on("data", chunk => { error += String(chunk); });
        const timer = setTimeout(() => child.kill("SIGKILL"), 30000);
        let code; try { code = await exit; } finally { clearTimeout(timer); }
        assert.equal(code, 0, error); cold = JSON.parse(output);
        assert.deepEqual(cold.readDiagnostics, []); assert.deepEqual(cold.replayDiagnostics, []);
        assert.equal(cold.results.length, 1);
        assert.deepEqual(cold.results[0].result, JSON.parse(JSON.stringify(result.result)));
        assert.ok(cold.results[0].runtimeCommit?.operationId);
        assert.deepEqual(cold.replayUsage, {});
        assert.equal(cold.modelEvents.filter(e => e.event.type === "usage").length, 0);
        assert.equal(cold.modelEvents.filter(e => e.event.type === "error").length, 1);
        assert.equal(cold.operationEntries, 0);
        assert.equal(cold.fileUnchanged, true); assert.equal(await readFile(path, "utf8"), before);
      }
      results.push({ name, threshold, preparedInputs, fetchCalls, toolCalls, counts, nativeAttempts, settlements,
        hookAccounting, lifecycleAccounting, lifecycleCalls, callbackInputs,
        afterModelUnits: unitEvents.filter(event => event.stage === "afterModel"),
        eventTypes: events.map(event => event.type), turnResult: result.result, cold });
    } finally { unsubscribe(); await writer?.close(); await lifecycle.dispose(); await router.shutdown(); }
  }
  assert.deepEqual((await readdir(root)).sort(), coldTranscript ? ["cost-limit-0.jsonl", "cost-limit-1.jsonl", "no-cost-policy.jsonl"] : []);
  console.log(JSON.stringify({ pid: process.pid, results, storageRootEmpty: !coldTranscript, coldTranscript,
    scope: "Production Loop/Router/native token meter/model port/default tool policy/HookRuntime; optional JSONL recorder and independent cold replay; controlled context and cost policy; no provider send, billing, operation ledger composition, Gateway permissions, ACP, crash, or old settlement restore" }, null, 2));
} finally { await rm(root, { recursive: true, force: true }); }
