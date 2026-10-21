import assert from "node:assert/strict";
import test from "node:test";
import { RuntimeEntityStore } from "../../src/agent/runtime/observation/EntityTracking.js";
import { RuntimeObservation } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { SessionExecutionTracking } from "../../src/sandbox/SessionExecutionTracking.js";
import type { SessionExecutionProvider, TrustedSessionBinding } from "../../src/sandbox/SessionExecutionProvider.js";

const binding: TrustedSessionBinding = {
  sessionKey: "D-phase2-session", sandboxKey: "D-phase2-sandbox", generation: 3,
  storage: { workspace: "/unused", home: "/unused", temp: "/unused" }, policy: { network: "deny" },
};

test("tracking requires an explicitly shared store instead of silently creating an isolated source", () => {
  const store = new RuntimeEntityStore();
  assert.equal(new SessionExecutionTracking(store).store, store);
  assert.throws(() => new SessionExecutionTracking(undefined as never), /requires a shared entity store/);
});

function fixture(create?: () => Promise<never>) {
  const calls = { create: 0, stop: 0, dispose: 0 };
  const provider: SessionExecutionProvider = {
    id: "D-phase2-fixture", contractVersion: 1,
    async probe() { return { ready: true, providerId: this.id }; },
    async createSession(input) {
      calls.create++;
      if (create) return create();
      return {
        sandboxKey: input.sandboxKey, generation: input.generation, guestCwd: "/workspace",
        world: {} as never,
        async stop() { calls.stop++; }, async dispose() { calls.dispose++; },
      };
    },
    async dispose() {},
  };
  return { provider, calls };
}

function assertSameSource(tracking: SessionExecutionTracking, projectId?: string) {
  const generic = tracking.store.query({ projectId, sessionId: binding.sessionKey, entityType: "session.execution" });
  const projected = tracking.query(binding.sessionKey, projectId);
  assert.equal(projected.completeness, generic.completeness);
  assert.equal(projected.durability, generic.durability);
  assert.deepEqual(projected.reasons, generic.reasons);
  assert.deepEqual(projected.records, generic.records.map(record => ({
    ...record.data.identity as object,
    schemaVersion: 1, eventId: record.eventId, producerId: record.producerId,
    producerSequence: record.producerSequence, operationId: record.correlation.operationId,
    operation: (record.data.entityChange as { action: string }).action,
    phase: (record.data.entityChange as { phase: string }).phase,
  })));
  return projected;
}

test("execution tracking inherits only its trusted host root across ambient scopes", async () => {
  const store = new RuntimeEntityStore();
  const scope = { projectId: "host-project", workspaceId: "host-workspace", actorId: "host-actor" };
  const tracking = new SessionExecutionTracking(store, scope);
  scope.projectId = "changed-after-binding";
  scope.workspaceId = "changed-after-binding";
  scope.actorId = "changed-after-binding";
  const ambient = new RuntimeObservation({
    projectId: "remote-project", workspaceId: "remote-workspace", actorId: "remote-actor",
    sessionId: "remote-session", operationId: "remote-operation",
  });
  const { provider, calls } = fixture();
  const handle = await ambient.run(() => tracking.wrap(provider).createSession(binding));
  await ambient.run(() => handle.stop("finished"));
  await handle.dispose();
  assert.deepEqual(calls, { create: 1, stop: 1, dispose: 1 });
  const records = store.query({ sessionId: binding.sessionKey }).records;
  assert.equal(records.length, 6);
  for (const record of records) {
    assert.equal(record.correlation.projectId, "host-project");
    assert.equal(record.correlation.workspaceId, "host-workspace");
    assert.equal(record.correlation.actorId, "host-actor");
    assert.equal(record.correlation.sessionId, binding.sessionKey);
  }
  assert.equal(records[0]!.correlation.traceId, ambient.correlation.traceId);
  assert.equal(records[0]!.correlation.parentOperationId, "remote-operation");
  assertSameSource(tracking);
});

test("legacy tracking never adopts ambient project workspace or actor as host attribution", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore());
  const ambient = new RuntimeObservation({ projectId: "peer-project", workspaceId: "peer-workspace", actorId: "peer-actor" });
  const handle = await ambient.run(() => tracking.wrap(fixture().provider).createSession(binding));
  await handle.dispose();
  const records = tracking.store.query({ sessionId: binding.sessionKey }).records;
  assert.equal(records.length, 4);
  for (const record of records) {
    assert.equal(record.correlation.projectId, undefined);
    assert.equal(record.correlation.workspaceId, undefined);
    assert.equal(record.correlation.actorId, undefined);
  }
  assertSameSource(tracking);
});

test("per-create host resolver binds same-session projects for the entire handle lifetime", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(), { projectId: "gateway-default" });
  const a = { ...binding, sandboxKey: "project-a-sandbox" };
  const b = { ...binding, sandboxKey: "project-b-sandbox" };
  const scopeA = { projectId: "project-a", workspaceId: "workspace-a", actorId: "actor-a" };
  const scopeB = { projectId: "project-b", workspaceId: "workspace-b", actorId: "actor-b" };
  const mappings = new Map([[a, scopeA], [b, scopeB]]);
  const resolved: TrustedSessionBinding[] = [];
  const { provider, calls } = fixture();
  const wrapped = tracking.wrap(provider, input => { resolved.push(input); return mappings.get(input); });
  const peer = new RuntimeObservation({ projectId: "peer", workspaceId: "peer", actorId: "peer" });
  const [handleA, handleB] = await peer.run(() => Promise.all([wrapped.createSession(a), wrapped.createSession(b)]));
  const created = ["project-a", "project-b"].flatMap(projectId =>
    tracking.store.query({ projectId, sessionId: binding.sessionKey }).records);
  const entities = new Map(created.map(record => [record.correlation.projectId,
    (record.data.identity as { entityId: string }).entityId]));
  scopeA.projectId = "mutated";
  scopeA.workspaceId = "mutated";
  scopeA.actorId = "mutated";
  mappings.clear();
  await peer.run(() => Promise.all([handleB.stop("finished"), handleA.stop("finished")]));
  await peer.run(() => Promise.all([handleA.dispose(), handleB.dispose(), handleA.dispose()]));
  assert.deepEqual(resolved, [a, b]);
  assert.deepEqual(calls, { create: 2, stop: 2, dispose: 2 });
  const ambiguous = assertSameSource(tracking);
  assert.equal(ambiguous.completeness, "incomplete");
  assert.deepEqual(ambiguous.reasons, ["project_ambiguous"]);
  assert.deepEqual(ambiguous.records, []);
  for (const [projectId, workspaceId, actorId] of [
    ["project-a", "workspace-a", "actor-a"], ["project-b", "workspace-b", "actor-b"],
  ]) {
    const owned = tracking.store.query({ projectId, sessionId: binding.sessionKey }).records;
    assert.equal(owned.length, 6);
    assert.ok(owned.every(record => (record.data.identity as { entityId: string }).entityId === entities.get(projectId)));
    assert.ok(owned.every(record => record.correlation.projectId === projectId
      && record.correlation.workspaceId === workspaceId && record.correlation.actorId === actorId));
    assert.deepEqual(owned.map(record => (record.data.entityChange as { action: string }).action),
      ["create", "create", "stop", "stop", "dispose", "dispose"]);
    assert.equal(assertSameSource(tracking, projectId).records.length, 6);
  }
  assert.deepEqual(assertSameSource(tracking, "other-project").records, []);
});

test("missing host mapping does not fall back to a gateway-wide project", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(), {
    projectId: "wrong-default", workspaceId: "wrong-default", actorId: "wrong-default",
  });
  const peer = new RuntimeObservation({ projectId: "wire-project", workspaceId: "wire-workspace", actorId: "wire-actor" });
  const handle = await peer.run(() => tracking.wrap(fixture().provider, () => undefined).createSession(binding));
  await handle.stop("finished");
  await handle.dispose();
  const records = tracking.store.query({ sessionId: binding.sessionKey }).records;
  assert.equal(records.length, 6);
  assert.ok(records.every(record => record.correlation.projectId === undefined
    && record.correlation.workspaceId === undefined && record.correlation.actorId === undefined));
});

test("resolver failure stays auxiliary and preserves the provider original error without retry", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(), { projectId: "wrong-default" });
  const providerError = new Error("provider original");
  const { provider, calls } = fixture(async () => { throw providerError; });
  let resolutions = 0;
  const wrapped = tracking.wrap(provider, () => { resolutions++; throw new Error("mapping unavailable"); });
  await assert.rejects(wrapped.createSession(binding), error => error === providerError);
  assert.equal(resolutions, 1);
  assert.equal(calls.create, 1);
  const records = tracking.store.query({ sessionId: binding.sessionKey }).records;
  assert.deepEqual(records.map(record => (record.data.entityChange as { phase: string }).phase), ["started", "result_unknown"]);
  assert.ok(records.every(record => record.correlation.projectId === undefined));
});

test("execution lifecycle queries share identities and return independent copies", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore());
  const { provider, calls } = fixture();
  const handle = await tracking.wrap(provider).createSession(binding);
  await handle.stop("finished");
  await Promise.all([handle.dispose(), handle.dispose()]);
  assert.deepEqual(calls, { create: 1, stop: 1, dispose: 1 });
  const history = assertSameSource(tracking);
  assert.equal(history.completeness, "process_local");
  assert.deepEqual(history.records.map(record => [record.operation, record.phase]), [
    ["create", "started"], ["create", "confirmed"], ["stop", "started"],
    ["stop", "confirmed"], ["dispose", "started"], ["dispose", "confirmed"],
  ]);
  assert.equal(new Set(history.records.map(record => record.entityId)).size, 1);
  assert.equal(new Set(history.records.map(record => record.operationId)).size, 3);
  assert.ok(history.records.every(record => record.sessionKey === binding.sessionKey
    && record.generation === binding.generation && record.providerId === provider.id));
  history.records[0]!.phase = "result_unknown";
  history.reasons.push("caller_mutation");
  const again = assertSameSource(tracking);
  assert.equal(again.records[0]!.phase, "started");
  assert.deepEqual(again.reasons, []);
});

test("compatibility query preserves a missing producer sequence without inventing truncation", async () => {
  const source = new SessionExecutionTracking(new RuntimeEntityStore());
  await source.wrap(fixture().provider).createSession(binding);
  const records = source.store.query({ sessionId: binding.sessionKey }).records;
  const receiver = new RuntimeEntityStore();
  receiver.emit(records[1]!);
  const tracking = new SessionExecutionTracking(receiver);
  const history = assertSameSource(tracking);
  assert.equal(history.completeness, "incomplete");
  assert.deepEqual(history.reasons, ["sequence_gap"]);
  receiver.emit(records[0]!);
  assert.equal(assertSameSource(tracking).completeness, "process_local");
});

test("compatibility query reports incomplete execution records without inventing typed identity", async () => {
  const source = new SessionExecutionTracking(new RuntimeEntityStore());
  await source.wrap(fixture().provider).createSession(binding);
  const original = source.store.query({ sessionId: binding.sessionKey }).records[0]!;
  const confirmed = source.store.query({ sessionId: binding.sessionKey }).records[1]!;
  for (const malformed of [
    { ...original, data: { ...original.data, identity: undefined } },
    { ...original, correlation: { ...original.correlation, operationId: undefined } },
    { ...original, data: { ...original.data, entityChange: {
      ...original.data.entityChange as object, action: "unsupported-operation",
    } } },
    { ...original, data: { ...original.data, identity: {
      ...original.data.identity as object, sessionKey: "another-session",
    } } },
  ]) {
    const store = new RuntimeEntityStore();
    store.emit(malformed);
    assert.equal(store.query({ sessionId: binding.sessionKey }).records.length, 1,
      "the shared store accepts the generic entity envelope");
    const history = new SessionExecutionTracking(store).query(binding.sessionKey);
    assert.equal(history.completeness, "incomplete");
    assert.deepEqual(history.reasons, ["invalid_execution_record"]);
    assert.deepEqual(history.records, []);
    store.emit(confirmed);
    const mixed = new SessionExecutionTracking(store).query(binding.sessionKey);
    assert.equal(mixed.completeness, "incomplete");
    assert.deepEqual(mixed.reasons, ["invalid_execution_record"]);
    assert.equal(mixed.records.length, 1, "valid records remain available beside the malformed record");
    assert.equal(mixed.records[0]!.eventId, confirmed.eventId);
    assert.equal(store.query({ sessionId: binding.sessionKey }).records.length, 2,
      "the compatibility projection must not rewrite its source");
  }
});

test("compatibility query keeps record conflict evidence and the original event", async () => {
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore());
  await tracking.wrap(fixture().provider).createSession(binding);
  const original = tracking.store.query({ sessionId: binding.sessionKey }).records[0]!;
  const conflict = { ...original, data: {
    ...original.data, identity: { ...original.data.identity as object, generation: 99 },
  } };
  tracking.store.emit(conflict);
  const history = assertSameSource(tracking);
  assert.equal(history.completeness, "incomplete");
  assert.deepEqual(history.reasons, ["record_conflict"]);
  assert.equal(history.records.length, 2);
  assert.equal(history.records[0]!.generation, binding.generation);
});

test("buffer loss retains its reasons and provider unknown outcome without retry", async () => {
  const original = new Error("provider outcome unknown");
  const { provider, calls } = fixture(async () => { throw original; });
  const tracking = new SessionExecutionTracking(new RuntimeEntityStore(1));
  await assert.rejects(tracking.wrap(provider).createSession(binding), error => error === original);
  assert.equal(calls.create, 1);
  const history = assertSameSource(tracking);
  assert.equal(history.completeness, "incomplete");
  assert.deepEqual(history.reasons, ["buffer_overflow", "sequence_gap"]);
  assert.deepEqual(history.records.map(record => record.phase), ["result_unknown"]);
});

for (const failure of ["emit", "flush"] as const) {
  test(`downstream ${failure} failure preserves query reasons and provider result`, async () => {
    const attempts = { emit: 0, flush: 0 };
    const store = new RuntimeEntityStore(10, {
      emit() { attempts.emit++; if (failure === "emit") throw new Error("sink emit unavailable"); },
      async flush() { attempts.flush++; if (failure === "flush") throw new Error("sink flush unavailable"); },
    });
    const tracking = new SessionExecutionTracking(store);
    const original = new Error("provider result unknown");
    const { provider, calls } = fixture(async () => { throw original; });
    await assert.rejects(tracking.wrap(provider).createSession(binding), error => error === original);
    await store.flush();
    assert.equal(calls.create, 1);
    assert.deepEqual(attempts, { emit: 2, flush: 1 });
    const history = assertSameSource(tracking);
    assert.equal(history.completeness, "incomplete");
    assert.deepEqual(history.reasons, ["downstream_failed"]);
    assert.deepEqual(history.records.map(record => record.phase), ["started", "result_unknown"]);
  });
}
