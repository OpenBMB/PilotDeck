import assert from "node:assert/strict";
import test from "node:test";
import { createPilotDeckClientWithTransportFactory, createQueryWithTransport } from "../src/client.js";
import type { GatewayTransportClient } from "../src/transport.js";
import { PilotDeckError, type PilotDeckMessage } from "../src/types.js";

function fixture(events: PilotDeckMessage[]): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote", capabilities: [] }; },
    async request(method) { return method === "new_session" ? { sessionKey: "session" } : {}; },
    stream: () => ({ async *[Symbol.asyncIterator]() { yield* events; } }),
    close() {},
  };
}

for (const [resultType, expected] of [
  ["success", "completed"],
  ["error", "failed"],
  ["aborted", "aborted"],
  ["max_turns", "failed"],
] as const) {
  test(`E12 live explicit ${resultType} preserves the host classification`, async () => {
    const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, fixture([
      { type: "turn_completed", usage: {}, finishReason: resultType, resultType, ...(resultType === "error" || resultType === "max_turns" ? { errors: [{ code: resultType === "max_turns" ? "agent_max_turns_reached" : "agent_model_error", message: "host error" }] } : {}) },
    ]));
    try {
      assert.equal((await query.result()).status, expected);
      const result = await query.result();
      assert.equal("resultType" in result ? result.resultType : undefined, resultType);
    } finally { query.close(); }
  });
}

test("E12 live legacy error remains a candidate until explicit completion and unknown stays fail-closed", async () => {
  const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, fixture([
    { type: "error", code: "agent_model_error", message: "diagnostic" },
    { type: "turn_completed", usage: {}, finishReason: "max_turns", resultType: "max_turns", errors: [{ code: "agent_max_turns_reached", message: "limit" }] },
  ]));
  try {
    assert.equal((await query.result()).status, "failed");
    const result = await query.result();
    assert.equal("resultType" in result ? result.resultType : undefined, "max_turns");
  } finally { query.close(); }

  const unknown = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, fixture([
    { type: "error", code: "result_unknown", message: "uncertain" },
    { type: "turn_completed", usage: {}, finishReason: "completed", resultType: "success" },
  ]));
  try {
    assert.deepEqual(await unknown.result(), { status: "result_unknown", recovery: { sessionId: "session", runId: undefined } });
  } finally { unknown.close(); }
});

const errors = [
  { code: "agent_model_error", message: "first", details: { phase: "execution" }, userHint: "retry only after inspecting" },
  { code: "agent_transcript_error", message: "second", userHint: "inspect storage" },
];
const completion = (fields: Record<string, unknown> = {}): PilotDeckMessage => ({
  type: "turn_completed", runId: "run", usage: { inputTokens: 7 }, finishReason: "completed", resultType: "success", ...fields,
});

for (const [name, frames, expected] of [
  ["explicit success replaces a same-run error candidate", [{ type: "error", code: "agent_model_error", message: "candidate" }, completion()], "completed"],
  ["unknown supersedes an error candidate and cannot be overwritten", [{ type: "error", code: "agent_model_error", message: "candidate" }, { type: "error", code: "result_unknown", message: "persistence failed" }, completion()], "result_unknown"],
  ["first legacy error survives another legacy error and unclassified completion", [{ type: "error", code: "first", message: "first" }, { type: "error", code: "second", message: "second" }, { type: "turn_completed", finishReason: "stop" }], "failed"],
  ["unknown future resultType", [completion({ resultType: "future" })], "result_unknown"],
  ["explicit undefined resultType", [completion({ resultType: undefined })], "result_unknown"],
  ["invalid error array", [completion({ errors: [{ code: 1, message: "bad" }] })], "result_unknown"],
  ["invalid userHint", [completion({ errors: [{ code: "bad", message: "bad", userHint: 1 }] })], "result_unknown"],
  ["mismatching run", [completion({ runId: "other-run" })], "result_unknown"],
  ["candidate from another run", [{ type: "error", runId: "other-run", code: "candidate", message: "wrong run" }, completion()], "result_unknown"],
  ["conflicting explicit terminals", [completion(), completion({ resultType: "max_turns", finishReason: "max_turns" })], "result_unknown"],
  ["identical explicit duplicate", [completion(), completion()], "completed"],
  ["old host without fields", [{ type: "turn_completed", finishReason: "max_turns", usage: {} }], "completed"],
] as Array<[string, PilotDeckMessage[], string]>) {
  test(`E12 live ${name}`, async () => {
    const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, fixture([
      { type: "turn_started", runId: "run" }, ...frames,
    ]));
    try { assert.equal((await query.result()).status, expected); }
    finally { query.close(); }
  });
}

test("E12 candidate and explicit results retain lifecycle drain, original errors, abort and delivery protection", async () => {
  const delivery = new PilotDeckError({ code: "transport_error", message: "tail" });
  const transport = fixture([]);
  let drained = false;
  transport.stream = () => ({ async *[Symbol.asyncIterator]() {
    yield { type: "error", code: "first", message: "diagnostic" };
    yield completion({ resultType: "error", finishReason: "model_error", errors });
    drained = true;
    yield { type: "hook_started", hookEvent: "SessionEnd" };
    throw delivery;
  } });
  const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, transport);
  try {
    await query.next();
    await query.abort();
    const message = (await query.next()).value;
    assert.equal(message?.status, "failed");
    assert.deepEqual(message?.errors, errors);
    await query.abort();
    await query.next();
    await assert.rejects(query.next(), error => error === delivery);
    const result = await query.result();
    assert.equal(result.status, "failed");
    assert.ok(result.status === "failed");
    assert.equal(result.error.code, errors[0]!.code);
    assert.deepEqual(result.errors, errors);
    assert.equal(drained, true);
  } finally { query.close(); }
});

for (const [resultType, state, status] of [
  ["success", "completed", "completed"], ["error", "failed", "failed"],
  ["aborted", "aborted", "aborted"], ["max_turns", "failed", "failed"],
] as const) {
  test(`E12 durable ${resultType} agrees with the live projection`, async () => {
    const terminal = completion({ resultType, finishReason: resultType === "aborted" ? "aborted_tools" : resultType, errors });
    const transport = fixture([]);
    transport.request = async method => method === "run_get"
      ? { state, lastSeq: 1, result: terminal }
      : { events: [{ seq: 1, event: terminal }], nextSeq: 1 };
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test" }, () => transport);
    try {
      const result = await client.runs.result({ sessionId: "session", runId: "run" });
      assert.equal(result.status, status);
      assert.equal(result.resultType, resultType);
      assert.deepEqual(result.errors, errors);
      assert.deepEqual(result.usage, { inputTokens: 7 });
    } finally { await client.close(); }
  });
}

for (const [name, state, terminal, events] of [
  ["interrupted overrides explicit success", "interrupted", completion(), [completion()]],
  ["state contradicts explicit result", "completed", completion({ resultType: "error" }), [completion({ resultType: "error" })]],
  ["missing completion tail", "completed", completion(), [{ type: "assistant_text_delta", text: "partial" }]],
  ["conflicting completion tail", "completed", completion(), [completion({ usage: { inputTokens: 9 } })]],
  ["prior unknown", "completed", completion(), [{ type: "error", code: "result_unknown" }, completion()]],
  ["prior conflicting explicit terminal", "completed", completion(), [completion({ resultType: "max_turns" }), completion()]],
  ["invalid resultType", "completed", completion({ resultType: "future" }), [completion({ resultType: "future" })]],
  ["wrong run in completion tail", "completed", completion(), [completion({ runId: "other" })]],
  ["wrong run", "completed", completion({ runId: "other" }), [completion({ runId: "other" })]],
  ["legacy result_unknown error", "failed", { type: "error", code: "result_unknown", message: "unknown" }, []],
] as Array<[string, string, PilotDeckMessage, PilotDeckMessage[]]>) {
  test(`E12 durable ${name} is result_unknown`, async () => {
    const transport = fixture([]);
    transport.request = async method => method === "run_get"
      ? { state, lastSeq: events.length, result: terminal }
      : { events: events.map((event, index) => ({ seq: index + 1, event })), nextSeq: events.length };
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test" }, () => transport);
    try {
      assert.deepEqual(await client.runs.result({ sessionId: "session", runId: "run" }), {
        status: "result_unknown", recovery: { sessionId: "session", runId: "run" },
      });
    } finally { await client.close(); }
  });
}

test("E12 error candidate survives delivery failure without an explicit completion", async () => {
  const transport = fixture([]);
  const tail = new PilotDeckError({ code: "transport_error", message: "delivery failed" });
  transport.stream = () => ({ async *[Symbol.asyncIterator]() {
    yield { type: "error", code: "original_error", message: "original failure" };
    throw tail;
  } });
  const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, transport);
  try {
    await query.next();
    await assert.rejects(query.next(), error => error === tail);
    const result = await query.result();
    assert.equal(result.status, "failed");
    assert.ok(result.status === "failed");
    assert.equal(result.error.code, "original_error");
  } finally { query.close(); }
});

test("E12 max_turns facade defaults do not invent a host errors list", async () => {
  for (const fields of [{}, { errors: [] }]) {
    const query = createQueryWithTransport("input", { gatewayUrl: "ws://fixture", authToken: "test" }, fixture([
      completion({ resultType: "max_turns", finishReason: "max_turns", ...fields }),
    ]));
    try {
      const result = await query.result();
      assert.equal(result.status, "failed");
      assert.ok(result.status === "failed");
      assert.equal(result.error.code, "agent_max_turns_reached");
      assert.deepEqual(result.errors, fields.errors);
    } finally { query.close(); }
  }
});
