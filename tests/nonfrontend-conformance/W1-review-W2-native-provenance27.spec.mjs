import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import path from "node:path";
import test from "node:test";

const root = process.env.W1_REVIEW27_ROOT;
assert.ok(root);
const load = (file) => import(pathToFileURL(path.join(root, file)).href);
const { DefaultContextRuntime } = await load("src/context/DefaultContextRuntime.ts");
const { readNativeContextPreparation, recordNativeContextPreparation } = await load("src/context/ContextRuntime.ts");
const { createDurableContextRuntime } = await load("src/agent/modules/context/durableContextRuntime.ts");
const { RuntimeObservation } = await load("src/agent/runtime/observation/RuntimeObservation.ts");
const input = () => ({ sessionId: "session-original", turnId: "turn-original", cwd: "/fixture",
  provider: "p", model: "m", permissionMode: "default", additionalWorkingDirectories: [],
  messages: [{ role: "user", content: [{ type: "text", text: "original" }] }], tools: [] });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };

test("independent companion is keyed to exact business result and owns nested snapshots", () => {
  const result = { messages: [], tools: [], metadata: { value: "business" } };
  const evidence = { request: { input: { nested: ["original"] }, output: result } };
  recordNativeContextPreparation(result, evidence);
  evidence.request.input.nested[0] = "caller mutation";
  result.metadata.value = "later business mutation";
  const first = readNativeContextPreparation(result);
  assert.equal(first.request.input.nested[0], "original");
  assert.equal(first.request.output.metadata.value, "business");
  first.request.input.nested[0] = "reader mutation";
  assert.equal(readNativeContextPreparation(result).request.input.nested[0], "original");
  assert.equal(readNativeContextPreparation(structuredClone(result)), undefined);
  recordNativeContextPreparation(result, { uncloneable: () => {} });
  assert.equal(readNativeContextPreparation(result).request.input.nested[0], "original");
});

test("independent optional sink and snapshot failures preserve native business preparation", async () => {
  const runtime = new DefaultContextRuntime();
  const observation = new RuntimeObservation({}, { emit() { throw new Error("optional sink failure"); } });
  try {
    const request = { ...input(), customSystemPrompt: "original business result", unsupported: () => {} };
    const result = await observation.run(() => runtime.prepareForModel(request));
    assert.match(result.systemPrompt, /original business result/);
    const evidence = readNativeContextPreparation(result);
    assert.equal(evidence.mapping, "unavailable");
    assert.ok(evidence.reasons.includes("native_snapshot_unserializable"));
    assert.equal(observation.droppedRecords, 1);
  } finally { runtime.dispose(); }
});

test("independent custom projector remains unavailable with exact original output", async () => {
  const runtime = new DefaultContextRuntime();
  const projector = runtime.messageProjector;
  class CustomProjector extends projector.constructor {}
  runtime.messageProjector = new CustomProjector();
  try {
    const result = await runtime.prepareForModel(input());
    const evidence = readNativeContextPreparation(result);
    assert.equal(evidence.mapping, "unavailable");
    assert.ok(evidence.reasons.includes("custom_message_projector_attribution_unavailable"));
    assert.deepEqual(evidence.request.output, result);
  } finally { runtime.dispose(); }
});

test("independent durable boundary waits for original materialization and preserves recorder failure", async () => {
  const entered = deferred(), release = deferred();
  const original = { messages: [], tools: [], materialization: { runtimeContexts: [] } };
  const failure = new Error("original durable failure");
  const calls = [];
  const runtime = createDurableContextRuntime({ async prepareForModel(value) {
    calls.push(value); return original;
  } }, { peekAdmissionStep() { return 17; }, async recordContextMaterialization(...args) {
    calls.push(args); entered.resolve(); await release.promise; throw failure;
  } });
  let settled = false;
  const pending = runtime.prepareForModel(input()).finally(() => { settled = true; });
  await entered.promise;
  assert.equal(settled, false);
  assert.equal(calls[0].stepId, 17);
  assert.deepEqual(calls[1].slice(0, 2), ["session-original", "turn-original"]);
  assert.equal(calls[1][2].stepId, 17);
  release.resolve();
  await assert.rejects(pending, error => error === failure);
  assert.equal(readNativeContextPreparation(original), undefined);
});

test("independent durable companion preserves admission input across pending materialization", async () => {
  const entered = deferred(), release = deferred();
  const delegate = new DefaultContextRuntime();
  const request = input();
  const originalInput = structuredClone(request);
  const calls = [];
  const runtime = createDurableContextRuntime(delegate, { peekAdmissionStep() { return 23; },
    async recordContextMaterialization(...args) { calls.push(args); entered.resolve(); await release.promise; } });
  try {
    const pending = runtime.prepareForModel(request);
    await entered.promise;
    request.sessionId = "later-session";
    request.turnId = "later-turn";
    request.messages[0].content[0].text = "later-text";
    release.resolve();
    const result = await pending;
    const evidence = readNativeContextPreparation(result);
    assert.equal(calls[0][0], originalInput.sessionId);
    assert.equal(calls[0][1], originalInput.turnId);
    assert.deepEqual(evidence.snapshots.delegate.request.input, { ...originalInput, stepId: 23 });
    assert.deepEqual(evidence.request.output, result);
    assert.deepEqual(evidence.request.input, originalInput);
  } finally { release.resolve(); delegate.dispose(); }
});
