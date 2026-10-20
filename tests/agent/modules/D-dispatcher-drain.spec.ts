import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";
import { HostSteerCommit } from "../../../src/agent/modules/steer/HostSteerCommit.js";
import { HostToolCheckpoint } from "../../../src/agent/modules/checkpoint/hostToolCheckpoint.js";
import { createSidecarModuleComposition } from "../../../src/agent/modules/transport/sidecarHostModulePorts.js";
import { createSidecarDefaultModuleDispatcher } from "../../../src/agent/modules/transport/sidecarDefaultModuleDispatcher.js";
import type { ModuleCallRequest } from "../../../src/agent/modules/protocol.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";

for (const mode of ["close_stream", "dispose"] as const) {
  test(`D: dispatcher ${mode} drains all provider cleanup yields`, async () => {
    let cleaned = false;
    const config: AgentRuntimeConfig = {
      provider: "test", model: "test", cwd: process.cwd(), permissionMode: "default",
      permissionContext: createDefaultPermissionContext({ cwd: process.cwd(), canPrompt: false }),
    };
    const dispatcher = createSidecarDefaultModuleDispatcher({
      config, input: { turn: { sessionId: "s", turnId: "t", messages: [] } },
      steerCommit: new HostSteerCommit(undefined, message => message),
      checkpoint: new HostToolCheckpoint({}),
      capabilityResultObserver: { onCapabilityResults: async () => undefined },
      planTodoHandler: async () => ({}),
      modules: createSidecarModuleComposition({
        model: {
          async prepare({ request }) { return { request, provider: request.provider, model: request.model }; },
          async *stream() {
            try { yield { type: "text_delta", text: "first" }; }
            finally {
              yield { type: "text_delta", text: "cleanup event" };
              yield { type: "text_delta", text: "second cleanup event" };
              cleaned = true;
            }
          },
        },
        toolExecution: { list: () => [], executeAll: async () => [] },
      }),
    });
    const call = (operation: string): ModuleCallRequest => ({
      kind: "request", messageId: operation, method: "module_call", module: "model",
      runId: "r", operationId: "o", requestId: operation,
      payload: { operation, preparationId: "p", request: { provider: "test", model: "test", messages: [] } },
    });
    try {
      await dispatcher.handlers.model!(call("prepare"));
      const first = await dispatcher.handlers.model!(call("stream_next"));
      assert.equal(first.done, false);
      if (mode === "close_stream") await dispatcher.handlers.model!(call("close_stream"));
      else await dispatcher.dispose();
      assert.equal(cleaned, true);
    } finally {
      await dispatcher.dispose();
    }
  });
}
