import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { experimentalEntities, type PilotDeckMessage } from "../../packages/sdk/src/index.js";
import { createAgentProjectSessionStorage } from "../../src/session/index.js";
import { ChainModel, createChainFixture, gate, requestText, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("SDK scenario 5: two WS steers, cancel one before native commit, consume once", { timeout: 45_000 }, async t => {
  const entered = gate();
  const release = gate();
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) { entered.resolve(); await release.promise; }
    yield* textResponse(index === 1 ? "Fixed draft" : "Fixed revised answer");
  });
  const f = await createChainFixture("steer", model);
  t.after(async () => { release.resolve(); await f.dispose(); });
  const client = f.client();
  const session = await client.sessions.create();
  const query = client.query("Fixed initial draft", { sessionId: session.id, tools: ["read_file"], maxTurns: 4 });
  const events: PilotDeckMessage[] = [];
  const consuming = (async () => { for await (const event of query) events.push(event); })();
  await entered.promise;
  const kept = await query.steer({ type: "text", text: "E fixed kept guidance" });
  const cancelled = await query.steer({ type: "text", text: "E fixed cancelled guidance" });
  const cancellation = await query.cancelSteer(cancelled.itemId);
  assert.deepEqual(cancellation, { itemId: cancelled.itemId, cancelled: true });
  release.resolve();
  await consuming;
  const result = await query.result();
  const messages = await client.sessions.messages(session.id);
  const source = experimentalEntities(f.entityTransport());
  const page = await source.query({ projectId: f.root, sessionId: session.id, entityType: "session.entry", limit: 1000 });
  const storage = createAgentProjectSessionStorage({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const durable = await storage.persistence.load();
  await storage.dispose();
  const steers = durable.entries.filter(entry => entry.type === "durable_message" && entry.message.metadata?.purpose === "mid_turn_steer");
  await f.artifact({ result, kept, cancelled, cancellation, events, messages, page, steers, requests: model.requests, effects: f.effects });
  assert.equal(result.status, "completed");
  assert.equal(model.requests.length, 2);
  assert.equal(requestText(model.requests[1]).filter(text => text === "E fixed kept guidance").length, 1);
  assert.ok(model.requests.every(request => !requestText(request).includes("E fixed cancelled guidance")));
  const applied = events.filter(event => event.type === "pilotdeck.steer_applied" && event.itemId === kept.itemId);
  assert.equal(applied.length, 1);
  assert.equal(steers.length, 1);
  assert.equal(steers[0].type === "durable_message" && steers[0].message.metadata?.queueItemId, kept.itemId);
  assert.deepEqual(steers[0].type === "durable_message" && steers[0].message.content[0].timeline, applied[0].timeline);
  assert.equal(JSON.stringify(messages).includes("E fixed cancelled guidance"), false);
  assert.equal(page.durability, "durable");
  assert.ok(page.records.length > 0);
  const before = { requests: model.requests.length, effects: { ...f.effects } };
  assert.deepEqual((await source.query({ projectId: f.root, sessionId: session.id, entityType: "session.entry", limit: 1000 })).records, page.records);
  assert.equal(model.requests.length, before.requests);
  assert.deepEqual(f.effects, before.effects);
  await query.close();
});

test("SDK scenario 10: disconnect after actual write, reattach same run without reexecution", { timeout: 45_000 }, async t => {
  const afterEffect = gate();
  const release = gate();
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("write_file", { file_path: "reconnect.txt", content: "E fixed reconnect effect\n" });
    else { afterEffect.resolve(); await release.promise; yield* textResponse("Fixed reconnect settled"); }
  });
  const f = await createChainFixture("reconnect", model);
  t.after(async () => { release.resolve(); await f.dispose(); });
  const client = f.client();
  const session = await client.sessions.create();
  const run = client.runs.start({ sessionId: session.id, runId: "E-fixed-reconnect-run", input: { type: "text", text: "Write the fixed reconnect file once." },
    options: { tools: ["write_file"], maxTurns: 3, permissionMode: "default", canUseTool: () => ({ behavior: "allow" }) } });
  const events: PilotDeckMessage[] = [];
  const consuming = (async () => { try { for await (const event of run.events()) events.push(event); } catch (error) { return error instanceof Error ? error.message : String(error); } })();
  await afterEffect.promise;
  assert.equal(f.effects.writes, 1);
  assert.equal(await readFile(join(f.workspaces[0], "reconnect.txt"), "utf8"), "E fixed reconnect effect\n");
  f.disconnectSubmit();
  const transportFailure = await consuming;
  const disconnectedResult = await run.result();
  const recovered = f.client();
  const reference = { sessionId: session.id, runId: run.id, projectKey: f.root };
  const before = await recovered.runs.reattach(reference);
  const pending = await recovered.runs.result(reference);
  assert.equal(pending.status, "result_unknown");
  assert.equal(disconnectedResult.status, "result_unknown");
  assert.ok(before);
  release.resolve();
  let record = await recovered.runs.get(reference);
  for (let count = 0; count < 200 && record?.state !== "completed" && record?.state !== "aborted" && record?.state !== "failed"; count++) {
    await new Promise(done => setTimeout(done, 20));
    record = await recovered.runs.get(reference);
  }
  const result = await recovered.runs.result(reference);
  const observed = await recovered.runs.observe({ ...reference, afterSeq: 0, limit: 500 });
  const gap = await recovered.runs.observe({ ...reference, afterSeq: (record?.lastSeq ?? 0) + 1 });
  const repeated = await recovered.runs.reattach(reference);
  await f.artifact({ reference, transportFailure, disconnectedResult, before, pending, record, result, observed, gap, repeated, effects: f.effects, requests: model.requests, events });
  assert.equal(record?.state, "aborted");
  assert.equal(result.status, "aborted");
  assert.equal(result.finishReason, "aborted_streaming");
  assert.equal(repeated?.runId, run.id);
  assert.equal(observed.gap, undefined);
  assert.ok(observed.events.length > 0);
  assert.deepEqual(observed.events.map(entry => entry.seq), Array.from({ length: observed.events.length }, (_, index) => index + 1));
  assert.equal(gap.gap, true);
  assert.deepEqual(gap.events, []);
  assert.equal(f.effects.writes, 1);
  assert.equal(model.requests.length, 2);
});
