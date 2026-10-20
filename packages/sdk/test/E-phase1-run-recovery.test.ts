import assert from "node:assert/strict";
import test from "node:test";
import { createPilotDeckClientWithTransportFactory, createQueryWithTransport } from "../src/client.js";
import { PilotDeckError, type PilotDeckMessage } from "../src/types.js";
import type { GatewayTransportClient } from "../src/transport.js";

const completed = { type: "turn_completed", usage: { inputTokens: 1 }, finishReason: "stop" };
const text = (seq: number, value: string) => ({ seq, event: { type: "assistant_text_delta", text: value } });

for (const origin of ["defaults", "input"] as const) {
  test(`E-05 durable output preserves ${origin} project scope`, async () => {
    const calls: Record<string, unknown>[] = [];
    const transport = fixture(async (method, params) => {
      calls.push({ method, ...params });
      return method === "run_get"
        ? { state: "completed", lastSeq: 1, result: completed }
        : { events: [text(1, "scoped")], nextSeq: 1 };
    });
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test",
      ...(origin === "defaults" ? { projectKey: "project-a" } : {}) }, () => transport);
    try {
      const result = await client.runs.result({ sessionId: "s", runId: "r",
        ...(origin === "input" ? { projectKey: "project-a" } : {}) });
      assert.equal(result.status, "completed");
      assert.equal(calls.length, 2);
      assert.ok(calls.every(call => call.projectKey === "project-a"), JSON.stringify(calls));
    } finally { await client.close(); }
  });
}

const invalidPages: Array<[string, Array<Record<string, unknown>>]> = [
  ["empty gap", [{ events: [], nextSeq: 0, gap: true }]],
  ["partial gap", [{ events: [text(1, "partial")], nextSeq: 1, gap: true }]],
  ["silent empty", [{ events: [], nextSeq: 0 }]],
  ["missing sequence", [{ events: [text(2, "tail")], nextSeq: 2 }]],
  ["cursor stalled", [{ events: [text(1, "one")], nextSeq: 0 }]],
  ["cursor ahead", [{ events: [text(1, "one")], nextSeq: 2 }]],
  ["middle gap", [{ events: [text(1, "one")], nextSeq: 1 }, { events: [text(3, "three")], nextSeq: 3 }]],
  ["conflicting overlap", [{ events: [text(1, "one")], nextSeq: 1 }, { events: [text(1, "changed"), text(2, "two")], nextSeq: 2 }]],
  ["invalid event entry", [{ events: [null], nextSeq: 1 }]],
];
for (const [name, pages] of invalidPages) {
  test(`E-06 ${name} cannot produce a complete durable result`, async () => {
    let page = 0;
    const transport = fixture(async method => method === "run_get"
      ? { state: "completed", lastSeq: name === "middle gap" ? 3 : 2, result: completed }
      : pages[page++] ?? { events: [] });
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test" }, () => transport);
    try {
      const result = await client.runs.result({ sessionId: "s", runId: "r" });
      assert.deepEqual(result, { status: "result_unknown", recovery: { sessionId: "s", runId: "r" } });
    } finally { await client.close(); }
  });
}

for (const lastSeq of [undefined, 0, -1, 1.5, "2"]) {
  test(`E-06 invalid terminal lastSeq ${String(lastSeq)} cannot certify durable output`, async () => {
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test" },
      () => fixture(async () => ({ state: "completed", lastSeq, result: completed })));
    try {
      assert.deepEqual(await client.runs.result({ sessionId: "s", runId: "r" }), {
        status: "result_unknown", recovery: { sessionId: "s", runId: "r" },
      });
    } finally { await client.close(); }
  });
}

test("E-06 exact overlap is deduplicated while continuous pages retain their output", async () => {
  let page = 0;
  const pages = [{ events: [text(1, "one")], nextSeq: 1 },
    { events: [text(1, "one"), text(2, "two")], nextSeq: 2 }];
  const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test" },
    () => fixture(async method => method === "run_get" ? { state: "completed", lastSeq: 2, result: completed } : pages[page++]));
  try {
    const result = await client.runs.result({ sessionId: "s", runId: "r" });
    assert.equal(result.status, "completed");
    assert.equal("output" in result ? result.output : undefined, "onetwo");
  } finally { await client.close(); }
});

test("E-12 a delivery tail failure preserves an observed terminal while iteration still reports it", async () => {
  const failure = new PilotDeckError({ code: "transport_error", message: "delivery tail failed" });
  const transport = fixture(async () => ({ sessionKey: "s" }));
  let drained = false;
  transport.stream = () => ({ async *[Symbol.asyncIterator]() {
    yield completed;
    drained = true;
    throw failure;
  } });
  const query = createQueryWithTransport("test", { gatewayUrl: "ws://fixture", authToken: "test", sessionId: "s" }, transport);
  try {
    assert.equal((await query.next()).value?.type, "result");
    await assert.rejects(query.next(), error => error === failure);
    assert.equal(drained, true);
    assert.equal((await query.result()).status, "completed");
  } finally { query.close(); }
});

test("E-12 abort after a known terminal drains the remaining lifecycle without replacing the result", async () => {
  let abortRequests = 0;
  let drained = false;
  const transport = fixture(async method => {
    if (method === "abort_turn") abortRequests += 1;
    return { sessionKey: "s" };
  });
  transport.stream = () => ({ async *[Symbol.asyncIterator]() {
    yield completed;
    drained = true;
    yield { type: "hook_started", hookEvent: "SessionEnd" };
  } });
  const query = createQueryWithTransport("test", { gatewayUrl: "ws://fixture", authToken: "test", sessionId: "s" }, transport);
  try {
    assert.equal((await query.next()).value?.type, "result");
    await query.abort();
    assert.equal((await query.result()).status, "completed");
    assert.equal(abortRequests, 0);
    assert.equal(drained, true);
  } finally { query.close(); }
});

test("E-12 terminal received while abort awaits acknowledgement remains authoritative", async () => {
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const pending = new Promise<void>(resolve => { started = resolve; });
  const transport = fixture(async method => {
    if (method === "abort_turn") { started(); await gate; }
    return { sessionKey: "s" };
  });
  transport.stream = () => ({ async *[Symbol.asyncIterator]() {
    yield { type: "turn_started", runId: "r" };
    yield completed;
  } });
  const query = createQueryWithTransport("test", { gatewayUrl: "ws://fixture", authToken: "test", sessionId: "s" }, transport);
  try {
    await query.next();
    const aborting = query.abort();
    await pending;
    assert.equal((await query.next()).value?.type, "result");
    release();
    await aborting;
    assert.equal((await query.result()).status, "completed");
  } finally { release(); query.close(); }
});

function fixture(request: (method: string, params: Record<string, unknown>) => Promise<unknown>): GatewayTransportClient {
  return {
    async connect() { return { mode: "remote", capabilities: [] }; },
    request: (method, params) => request(method, params as Record<string, unknown>),
    stream: () => ({ async *[Symbol.asyncIterator](): AsyncGenerator<PilotDeckMessage> {} }),
    close() {},
  };
}
