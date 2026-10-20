import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import type { HostModuleCapabilities, ModelInvokerPort, ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import type { CanonicalModelEvent, CanonicalUsageMode } from "../../../src/model/protocol/canonical.js";
import type { ModelRuntimeOptions } from "../../../src/model/streaming/streamModel.js";

for (const usageMode of [undefined, "snapshot", "delta"] as const) {
  test(`usage capability ${usageMode ?? "legacy"} is explicit and leaves original attempt events intact`, async () => {
    const consumerOptions: ModelRuntimeOptions = usageMode === undefined ? {} : { usageMode };
    const events: CanonicalModelEvent[] = [
      { type: "request_started", provider: "fixture", model: "m", attemptId: "original-attempt" },
      { type: "usage", usage: { inputTokens: 3 }, ...(usageMode ? { usageMode, attemptId: "original-attempt" } : {}) },
      { type: "message_end", finishReason: "stop" },
    ];
    const model: ModelInvokerPort = {
      ...(usageMode ? { usageMode } : {}),
      async prepare({ request }) { return { request, provider: "fixture", model: "m" }; },
      async *stream() { yield* events; },
    };
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config: { provider: "fixture", model: "m", cwd: process.cwd(), permissionMode: "default",
        permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }) },
      input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
      steerCommit: new HostSteerCommit(undefined, message => message), checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: { onCapabilityResults: async () => undefined }, planTodoHandler: async () => ({}),
      modules: createSidecarModuleComposition({ model, toolExecution: { list: () => [], executeAll: async () => [] } }),
    });
    const call = (operation: string): ModuleCallRequest => ({ kind: "request", messageId: operation,
      method: "module_call", module: "model", runId: "r", operationId: "o", requestId: operation,
      payload: { operation, preparationId: "prepared", request: { provider: "fixture", model: "m", messages: [] } } });
    try {
      const advertised = dispatcher.manifest.hostModules as HostModuleCapabilities;
      assert.equal(advertised.model!.usageMode, usageMode);
      assert.equal(Object.hasOwn(advertised.model!, "usageMode"), usageMode !== undefined);
      assert.equal(consumerOptions.usageMode, usageMode);
      const selected: CanonicalUsageMode | undefined = consumerOptions.usageMode === advertised.model!.usageMode
        ? consumerOptions.usageMode : undefined;
      assert.equal(selected, usageMode);
      assert.equal(({} as ModelRuntimeOptions).usageMode, undefined);
      await dispatcher.handlers.model!(call("prepare"));
      assert.deepEqual((await dispatcher.handlers.model!(call("stream"))).events, events);
    } finally { await dispatcher.dispose(); }
  });
}
