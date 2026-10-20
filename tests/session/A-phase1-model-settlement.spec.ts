import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { InMemoryTranscriptWriter } from "../../src/session/transcript/InMemoryTranscriptWriter.js";
import { JsonlTranscriptWriter } from "../../src/session/transcript/JsonlTranscriptWriter.js";
import type { ModelInvocationAccounting } from "../../src/model/protocol/accounting.js";
import { SessionRuntime } from "../../src/session/events/SessionRuntime.js";
import { validateSessionDomainLog } from "../../src/session/events/SessionDomainValidation.js";
import { AgentSessionEventRecorder } from "../../src/agent/session/AgentSessionEventRecorder.js";
import { createDurableModelInvokerPort } from "../../src/agent/modules/llm/durableModelInvokerPort.js";
import { withInvocationAccounting } from "../../src/agent/modules/llm/accountingModelInvokerPort.js";
import type { ModelInvocationSettlementPort } from "../../src/model/protocol/accounting.js";
import type { ModelInvokerPort } from "../../src/agent/modules/protocol.js";
import { randomUUID } from "node:crypto";

const identity = {
  sessionId: "settlement-session",
  turnId: "turn-1",
  runId: "run-1",
  operationId: "operation-1",
  invocationId: "invocation-1",
};

const accounting: ModelInvocationAccounting = {
  invocationId: identity.invocationId,
  coverage: "attempts",
  attempts: [{
    attemptId: "attempt-1",
    provider: "test",
    model: "model",
    status: "completed",
    usage: { inputTokens: 3, outputTokens: 2, totalTokens: 5 },
    usageSource: "provider",
    costUsd: 0.25,
    costSource: "provider_reported",
  }],
  knownCostUsd: 0.25,
};

test("settlement is idempotent by five-field identity and rejects conflicts", async () => {
  const writer = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  await Promise.all([
    recorder.recordModelInvocationSettlement(identity, accounting),
    recorder.recordModelInvocationSettlement(identity, accounting),
  ]);
  const found = await recorder.queryModelInvocationSettlement(identity);
  assert.equal(found.state, "settled");
  assert.equal((await writer.queryInvocationAccounting({ ...identity, operationId: "other" })).state, "unknown");
  await recorder.recordModelInvocationSettlement(identity, accounting);
  assert.equal(writer.entries.filter(entry => entry.type === "model_invocation_settled").length, 1);
  const conflict = structuredClone(accounting);
  conflict.knownCostUsd = 0.5;
  await assert.rejects(() => recorder.recordModelInvocationSettlement(identity, conflict), /conflicts|knownCostUsd/);
});

test("JSONL settlement remains queryable after writer release", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-settlement-"));
  const path = join(root, "session.jsonl");
  try {
    const writer = new JsonlTranscriptWriter({ path });
    await writer.recordSessionEvent(identity.sessionId, identity.turnId, {
      type: "model_invocation_settled",
      schemaVersion: 1,
      runId: identity.runId,
      operationId: identity.operationId,
      invocationId: identity.invocationId,
      accounting,
    });
    await writer.close();
    const cold = new JsonlTranscriptWriter({ path });
    assert.deepEqual(await cold.queryInvocationAccounting(identity), { state: "settled", accounting });
    await cold.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("invalid settlement facts are rejected before runtime state advances", async () => {
  const runtime = new SessionRuntime();
  await assert.rejects(() => runtime.append(identity.sessionId, identity.turnId, {
    type: "model_invocation_settled",
    schemaVersion: 1,
    runId: identity.runId,
    operationId: identity.operationId,
    invocationId: identity.invocationId,
    accounting: { ...accounting, knownCostUsd: Number.NaN },
  }), /knownCostUsd/);
  assert.deepEqual(runtime.snapshotState(), { sequence: 0, lastEntryId: null });
});

test("domain validation accepts settlement without a turn and rejects malformed history", () => {
  const entry = {
    sessionId: identity.sessionId,
    turnId: identity.turnId,
    sequence: 1,
    createdAt: "2026-10-20T00:00:00.000Z",
    type: "model_invocation_settled" as const,
    schemaVersion: 1 as const,
    runId: identity.runId,
    operationId: identity.operationId,
    invocationId: identity.invocationId,
    accounting,
  };
  assert.doesNotThrow(() => validateSessionDomainLog([entry]));
  assert.throws(() => validateSessionDomainLog([{ ...entry, schemaVersion: 2 as 1 }]));
});

test("native replacement retains settlement facts and rejects loss", async () => {
  await import("../../src/session/storage/ProjectSessionStorage.js");
  const { nodeProjectSessionReplacementPort } = await import("../../src/session/replacement/NodeProjectSessionReplacementPort.js");
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-settlement-replacement-"));
  const chatDir = join(root, "chats");
  await mkdir(chatDir, { recursive: true });
  const sessionId = "replacement-session";
  const originalEntry = {
    sessionId,
    turnId: identity.turnId,
    sequence: 1,
    createdAt: "2026-10-20T00:00:00.000Z",
    entryId: "entry-1",
    parentEntryId: null,
    type: "model_invocation_settled" as const,
    schemaVersion: 1 as const,
    runId: identity.runId,
    operationId: identity.operationId,
    invocationId: identity.invocationId,
    accounting,
  };
  const transcriptPath = join(chatDir, `${sessionId}.jsonl`);
  await writeFile(transcriptPath, `${JSON.stringify(originalEntry)}\n`);
  const base = {
    projectRoot: root,
    pilotHome: root,
    chatDir,
    sessionId,
    replacementTurnId: "replacement-turn",
    preparedAt: "2026-10-20T00:00:00.000Z",
    originalEntries: [originalEntry],
  };
  try {
    await assert.rejects(() => nodeProjectSessionReplacementPort.prepare({
      ...base,
      transactionId: randomUUID(),
      replacementEntries: [],
    }), /does not retain model settlement/);
    const transactionId = randomUUID();
    await nodeProjectSessionReplacementPort.prepare({
      ...base,
      transactionId,
      replacementEntries: [originalEntry],
    });
    await nodeProjectSessionReplacementPort.finalize({ ...base, transactionId, action: "rollback" });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("native main and auxiliary settlement share one owner and durable forwarding does not duplicate it", async () => {
  const writer = new InMemoryTranscriptWriter();
  const recorder = new AgentSessionEventRecorder(writer);
  const prepared = { request: { provider: "test", model: "model", messages: [] }, provider: "test", model: "model" };
  const settlementPort: ModelInvocationSettlementPort = {
    record: (nextIdentity, nextAccounting) => recorder.recordModelInvocationSettlement(nextIdentity, nextAccounting),
    query: (nextIdentity) => recorder.queryModelInvocationSettlement(nextIdentity),
  };
  const delegate: ModelInvokerPort = {
    prepare: async () => prepared,
    stream: async function* () { yield { type: "message_end" as const, finishReason: "stop" as const }; },
    settleInvocation: async ({ context }) => ({
      ...structuredClone(accounting),
      invocationId: context.invocationId ?? accounting.invocationId,
    }),
  };
  const accountingPort = withInvocationAccounting(delegate, undefined, settlementPort);
  const durableMainPort = createDurableModelInvokerPort(accountingPort, recorder);
  const mainContext = { ...identity, invocationId: "main-invocation" };
  const auxiliaryContext = { ...identity, invocationId: "summary-invocation" };
  const drain = async (stream: AsyncIterable<unknown>) => { for await (const _event of stream) {} };

  await recorder.startTurn(identity.sessionId, identity.turnId);
  const mainPrepared = await durableMainPort.prepare({ request: prepared.request, context: mainContext });
  await drain(durableMainPort.stream({ prepared: mainPrepared, context: mainContext }));
  const auxiliaryPrepared = await accountingPort.prepare({ request: prepared.request, context: auxiliaryContext });
  await drain(accountingPort.stream({ prepared: auxiliaryPrepared, context: auxiliaryContext }));

  const mainIdentity = { ...mainContext, operationId: identity.operationId };
  const auxiliaryIdentity = { ...auxiliaryContext, operationId: identity.operationId };
  assert.deepEqual(await settlementPort.query(mainIdentity), {
    state: "settled",
    accounting: { ...accounting, invocationId: mainIdentity.invocationId },
  });
  assert.deepEqual(await settlementPort.query(auxiliaryIdentity), {
    state: "settled",
    accounting: { ...accounting, invocationId: auxiliaryIdentity.invocationId },
  });
  assert.equal(writer.entries.filter(entry => entry.type === "model_invocation_settled").length, 2);
  assert.deepEqual(await durableMainPort.queryInvocationAccounting!(mainIdentity), await settlementPort.query(mainIdentity));
});
