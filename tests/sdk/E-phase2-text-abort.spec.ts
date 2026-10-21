import assert from "node:assert/strict";
import test from "node:test";
import { experimentalEntities, type PilotDeckMessage } from "../../packages/sdk/src/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { ChainModel, createChainFixture, gate, textResponse } from "./E-phase2-chain-fixture.js";

test("SDK scenario 1: public WS pure text turn with durable result and no tool effects", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* () { yield* textResponse("E fixed pure text answer"); });
  const f = await createChainFixture("pure-text", model);
  t.after(() => f.dispose());
  const client = f.client();
  const session = await client.sessions.create();
  const run = client.runs.start({ sessionId: session.id, runId: "E-fixed-text-run",
    input: { type: "text", text: "E fixed pure text question" }, options: { tools: ["read_file"], maxTurns: 2 } });
  const events: PilotDeckMessage[] = [];
  for await (const event of run.events()) events.push(event);
  const result = await run.result();
  const reference = { sessionId: session.id, runId: run.id, projectKey: f.root };
  const durableResult = await client.runs.result(reference);
  const observed = await client.runs.observe({ ...reference, afterSeq: 0, limit: 500 });
  const messages = await client.sessions.messages(session.id);
  const entities = experimentalEntities(f.entityTransport());
  const page = await entities.query({ projectId: f.root, sessionId: session.id, entityType: "session.entry", limit: 1000 });
  const before = { ...f.effects };
  assert.deepEqual(await client.runs.result(reference), durableResult);
  assert.deepEqual(f.effects, before);
  await client.sessions.close(session.id);
  await f.artifact({ session, result, durableResult, observed, events, messages, page, requests: model.requests, effects: f.effects });
  assert.equal(result.status, "completed");
  assert.equal(result.output, "E fixed pure text answer");
  assert.equal(durableResult.status, "completed");
  assert.equal(durableResult.output, result.output);
  assert.equal(events.filter(event => event.type === "result").length, 1);
  assert.equal(observed.events.filter(entry => entry.event.type === "turn_completed").length, 1);
  assert.equal(events.filter(event => event.type === "tool.started").length, 0);
  assert.ok(JSON.stringify(messages).includes("E fixed pure text question"));
  assert.ok(JSON.stringify(messages).includes("E fixed pure text answer"));
  assert.equal(page.durability, "durable");
  assert.ok(page.records.length > 0);
  assert.equal(model.requests.length, 1);
  assert.deepEqual(f.effects, { creates: 1, reads: 0, writes: 0, disposals: 1 });
});

test("SDK scenario 6: explicit abort after stream start waits original drain and records one terminal", { timeout: 45_000 }, async t => {
  const streamed = gate();
  const cancelled = gate();
  const releaseDrain = gate();
  let abortSignals = 0;
  let active = 0;
  let drained = 0;
  const model = new ChainModel(async function* (_request, _index, options) {
    assert.ok(options?.signal);
    active++;
    try {
      yield { type: "text_delta", text: "E fixed stream began" };
      await new Promise<void>(resolve => {
        const onAbort = () => { abortSignals++; resolve(); };
        if (options.signal!.aborted) onAbort();
        else options.signal!.addEventListener("abort", onAbort, { once: true });
      });
      cancelled.resolve();
      await releaseDrain.promise;
      const error = new Error("E fixed local model abort");
      error.name = "AbortError";
      throw error;
    } finally { active--; drained++; }
  });
  const f = await createChainFixture("explicit-abort", model);
  t.after(async () => { releaseDrain.resolve(); await f.dispose(); });
  const client = f.client();
  const session = await client.sessions.create();
  const run = client.runs.start({ sessionId: session.id, runId: "E-fixed-explicit-abort",
    input: { type: "text", text: "E fixed wait for explicit abort" }, options: { tools: ["read_file"], maxTurns: 2, includePartialMessages: true } });
  const events: PilotDeckMessage[] = [];
  const consuming = (async () => { for await (const event of run.events()) {
    events.push(event);
    if (event.type === "assistant.message" && event.text === "E fixed stream began") streamed.resolve();
  } })();
  await streamed.promise;
  assert.equal(active, 1);
  let abortReturned = false;
  const reference = { sessionId: session.id, runId: run.id, projectKey: f.root };
  const aborting = client.runs.abort({ ...reference, reason: "E-fixed-user-abort" }).then(() => { abortReturned = true; });
  await cancelled.promise;
  assert.equal(abortReturned, false);
  assert.equal(drained, 0);
  releaseDrain.resolve();
  await aborting;
  await consuming;
  assert.equal(active, 0);
  assert.equal(drained, 1);
  const result = await run.result();
  const record = await client.runs.get(reference);
  const durableResult = await client.runs.result(reference);
  const observed = await client.runs.observe({ ...reference, afterSeq: 0, limit: 500 });
  const storage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const durable = await storage.persistence.load();
  await storage.dispose();
  const terminals = durable.entries.filter(entry => entry.type === "turn_result" && entry.turnId === run.id);
  const before = { requests: model.requests.length, effects: { ...f.effects }, abortSignals, drained };
  assert.deepEqual(await client.runs.result(reference), durableResult);
  assert.equal((await client.runs.reattach(reference))?.runId, run.id);
  assert.equal(model.requests.length, before.requests);
  assert.deepEqual(f.effects, before.effects);
  await client.sessions.close(session.id);
  await f.artifact({ session, result, record, durableResult, observed, terminals, events,
    requests: model.requests, effects: f.effects, abortSignals, active, drained, abortReturned });
  assert.equal(result.status, "aborted");
  assert.equal(durableResult.status, "aborted");
  assert.equal(record?.state, "aborted");
  assert.equal(events.filter(event => event.type === "result").length, 1);
  assert.equal(observed.events.filter(entry => entry.event.type === "turn_completed").length, 1);
  assert.equal(terminals.length, 1);
  assert.equal(abortSignals, 1);
  assert.equal(model.requests.length, 1);
  assert.deepEqual(f.effects, { creates: 1, reads: 0, writes: 0, disposals: 1 });
});
