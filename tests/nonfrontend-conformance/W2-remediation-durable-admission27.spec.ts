import assert from "node:assert/strict";
import test from "node:test";
import { DefaultContextRuntime } from "../../src/context/DefaultContextRuntime.js";
import { readNativeContextPreparation } from "../../src/context/ContextRuntime.js";
import { createDurableContextRuntime } from "../../src/agent/modules/context/durableContextRuntime.js";

const input = () => ({ sessionId: "original-session", turnId: "original-turn", cwd: "/fixture",
  provider: "p", model: "m", permissionMode: "default", additionalWorkingDirectories: [],
  messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "original" }] }], tools: [] });

test("durable admission owns evidence and recorder identity while delegate preparation is pending", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const native = new DefaultContextRuntime();
  const request = input();
  const admitted = structuredClone(request);
  const calls: unknown[][] = [];
  const runtime = createDurableContextRuntime({ async prepareForModel(value) {
    const prepared = await native.prepareForModel(value);
    await gate;
    return prepared;
  } }, { peekAdmissionStep: () => 29,
    async recordContextMaterialization(...args: unknown[]) { calls.push(args); } } as never);
  try {
    const pending = runtime.prepareForModel(request);
    request.sessionId = "later-session";
    request.turnId = "later-turn";
    request.messages[0]!.content[0]!.text = "later-content";
    release();
    const result = await pending;
    const evidence = readNativeContextPreparation(result) as any;
    assert.deepEqual(calls[0]!.slice(0, 2), [admitted.sessionId, admitted.turnId]);
    assert.deepEqual(evidence.request.input, admitted);
    assert.deepEqual(evidence.snapshots.delegate.request.input, { ...admitted, stepId: 29 });
    assert.deepEqual(evidence.request.output, result);
  } finally { release(); native.dispose(); }
});

for (const recorderFails of [false, true]) {
  test(`durable admission clone failure preserves business and recorder outcome (failure=${recorderFails})`, async () => {
    const native = new DefaultContextRuntime();
    const failure = new Error("original durable recorder failure");
    const calls: unknown[][] = [];
    const runtime = createDurableContextRuntime(native, { peekAdmissionStep: () => 31,
      async recordContextMaterialization(...args: unknown[]) {
        calls.push(args);
        if (recorderFails) throw failure;
      } } as never);
    try {
      const pending = runtime.prepareForModel({ ...input(), customSystemPrompt: "business survives",
        unsupportedLocalExtension: () => {} } as never);
      if (recorderFails) await assert.rejects(pending, error => error === failure);
      else {
        const result = await pending;
        assert.match(result.systemPrompt!, /business survives/);
        assert.equal(result.materialization!.stepId, 31);
        assert.equal(readNativeContextPreparation(result), undefined);
      }
      assert.equal(calls.length, 1);
      assert.deepEqual(calls[0]!.slice(0, 2), ["original-session", "original-turn"]);
    } finally { native.dispose(); }
  });
}
