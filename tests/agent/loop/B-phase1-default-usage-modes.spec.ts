import assert from "node:assert/strict";
import test from "node:test";
import { AgentLoop, type AgentLoopRunResult } from "../../../src/agent/loop/AgentLoop.js";
import type { AgentLoopInput } from "../../../src/agent/loop/AgentLoopInput.js";
import { createHostModelInvokerPort, type HostModelModuleClient } from "../../../src/agent/modules/llm/hostModelInvokerPort.js";
import type { ModelInvokerPort } from "../../../src/agent/modules/protocol.js";
import type { AgentRuntimeConfig } from "../../../src/agent/runtime/AgentRuntimeConfig.js";
import { createSidecarAgentTurnCapabilities } from "../../../src/agent/runtime/createSidecarAgentTurnCapabilities.js";
import type { AgentEvent } from "../../../src/agent/protocol/events.js";
import type { CanonicalUsageMode } from "../../../src/model/protocol/canonical.js";
import { createDefaultPermissionContext } from "../../../src/permission/index.js";

for (const declaration of ["snapshot", "delta", "missing", "empty"] as const) {
  test(`default AgentLoop prepare consumes only ${declaration} port declaration`, async () => {
    const modes = declaration === "missing" ? undefined : declaration === "empty" ? [] : [declaration];
    const f = fixture(modes);
    const result = await drain(f.loop.run(f.input));
    const selected = declaration === "snapshot" || declaration === "delta" ? declaration : undefined;
    assert.equal(result.result.type, "success");
    assert.deepEqual(f.allowances, selected ? [[selected]] : [undefined]);
    assert.deepEqual(f.streamModes, [selected]);
    assert.equal(result.result.usage.inputTokens, 7);
    assert.equal(result.result.usage.outputTokens, 2);
    assert.equal(f.preparations(), 1);
    assert.equal(f.streams(), 1);
  });
}

test("each default preparation reads the current declared set without mutating it", async () => {
  const modes: CanonicalUsageMode[] = ["delta"];
  const f = fixture(modes);
  assert.equal((await drain(f.loop.run(f.input))).result.type, "success");
  modes.splice(0, modes.length, "snapshot");
  const nextInput = { ...f.input, turn: { ...f.input.turn, turnId: "next-turn" } };
  assert.equal((await drain(f.loop.run(nextInput))).result.type, "success");
  assert.deepEqual(f.allowances, [["delta"], ["snapshot"]]);
  assert.deepEqual(f.streamModes, ["delta", "snapshot"]);
  assert.deepEqual(modes, ["snapshot"]);
  assert.equal(f.preparations(), 2);
  assert.equal(f.streams(), 2);
});

test("a bridge declaration allows prepare without forcing an unsupported producer mode", async () => {
  const f = fixture(["snapshot", "delta"], false);
  const result = await drain(f.loop.run(f.input));
  assert.equal(result.result.type, "success");
  assert.deepEqual(f.allowances, [["snapshot", "delta"]]);
  assert.deepEqual(f.streamModes, [undefined]);
  assert.equal(result.result.usage.inputTokens, 7);
  assert.equal(result.result.usage.outputTokens, 2);
  assert.equal(f.streams(), 1);
});

function fixture(preparedUsageModes?: readonly CanonicalUsageMode[], producerSupportsMode = true) {
  const allowances: unknown[] = [];
  const streamModes: unknown[] = [];
  let preparations = 0;
  let streams = 0;
  let selected: CanonicalUsageMode | undefined;
  const client: HostModelModuleClient = async call => {
    if (call.payload.operation === "prepare") {
      preparations++;
      allowances.push(call.payload.usageModes);
      if (preparedUsageModes?.length) assert.notEqual(call.payload.usageModes, preparedUsageModes);
      selected = producerSupportsMode ? (call.payload.usageModes as readonly CanonicalUsageMode[] | undefined)?.[0] : undefined;
      return { kind: "response", messageId: "prepared", inReplyTo: call.requestId, ok: true,
        payload: { prepared: { request: call.payload.request, provider: "p", model: "m",
          ...(selected ? { usageMode: selected } : {}) } } };
    }
    assert.equal(call.payload.operation, "stream_next");
    streams++;
    const usageBinding = selected ? { usageMode: selected, attemptId: "original-attempt" } : {};
    return { kind: "response", messageId: "streamed", inReplyTo: call.requestId, ok: true, payload: {
      events: [
        { type: "request_started", provider: "p", model: "m", attemptId: "original-attempt" },
        { type: "usage", usage: { inputTokens: 7 }, ...usageBinding },
        { type: "usage", usage: selected === "snapshot" ? { inputTokens: 7, outputTokens: 2 } : { outputTokens: 2 }, ...usageBinding },
        { type: "text_delta", text: "done" },
        { type: "message_end", finishReason: "stop" },
      ], done: true,
    } };
  };
  const host = createHostModelInvokerPort(client, { methods: ["prepare", "stream_next"],
    ...(preparedUsageModes ? { preparedUsageModes } : {}),
  });
  const port: ModelInvokerPort = { ...host, async *stream(input) {
    streamModes.push(input.prepared.usageMode);
    yield* host.stream(input);
  } };
  const config: AgentRuntimeConfig = { provider: "p", model: "m", cwd: "/workspace", permissionMode: "bypassPermissions",
    permissionContext: createDefaultPermissionContext({ cwd: "/workspace", mode: "bypassPermissions", canPrompt: false, bypassAvailable: true }),
  };
  const loop = new AgentLoop(config, createSidecarAgentTurnCapabilities(config, {
    ports: { model: port, toolExecution: { list: () => [], executeAll: async () => assert.fail("unexpected tools") } },
  }));
  const input: AgentLoopInput = { turn: { sessionId: "s", turnId: "t",
    messages: [{ role: "user", content: [{ type: "text", text: "hello" }] }] },
    execution: { identity: { runId: "r", operationId: "o" } },
  };
  return { loop, input, allowances, streamModes, preparations: () => preparations, streams: () => streams };
}

async function drain(iterator: AsyncGenerator<AgentEvent, AgentLoopRunResult, unknown>): Promise<AgentLoopRunResult> {
  while (true) {
    const next = await iterator.next();
    if (next.done) return next.value;
  }
}
