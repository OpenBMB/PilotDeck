import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { AgentSession } from "../../src/agent/index.js";
import { SessionRouter } from "../../src/gateway/SessionRouter.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";
import type { RunRegistryPort } from "../../src/gateway/run/RunRegistry.js";
import type { GatewayRunEventsInput, GatewayRunRefInput } from "../../src/gateway/protocol/types.js";
import { createPilotDeckClient, createPilotDeckClientWithTransportFactory } from "../../packages/sdk/src/client.js";

for (const damage of ["missing first", "missing middle", "missing tail", "missing all"] as const) {
  test(`E-06 persisted ${damage} reports a gap and SDK result_unknown`, async t => {
    const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-history-"));
    const path = join(root, "runs.json");
    const registry = new FileRunRegistry(path);
    const input = { projectKey: "project", sessionKey: "session", runId: "run" };
    await registry.accept({ ...input, requestMaterial: "request" });
    await registry.append({ ...input, event: { type: "input_accepted", runId: input.runId } });
    await registry.append({ ...input, event: { type: "assistant_text_delta", text: "partial" } });
    await registry.append({ ...input, event: { type: "turn_completed", usage: {}, finishReason: "stop" } });
    const snapshot = JSON.parse(await readFile(path, "utf8"));
    const key = Object.keys(snapshot.events)[0]!;
    snapshot.events[key] = snapshot.events[key].filter((entry: { seq: number }) =>
      damage === "missing all" ? false : entry.seq !== (damage === "missing first" ? 1 : damage === "missing middle" ? 2 : 3));
    await writeFile(path, JSON.stringify(snapshot), "utf8");
    const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
      createSession: () => ({} as AgentSession) }), { runRegistry: registry });
    const client = createPilotDeckClientWithTransportFactory({ gatewayUrl: "ws://fixture", authToken: "test", projectKey: input.projectKey }, () => ({
      async connect() { return { mode: "remote", capabilities: [] }; },
      async request(method, params) {
        if (method === "run_get") return gateway.runGet(params as GatewayRunRefInput);
        if (method === "run_events") return gateway.runEvents(params as GatewayRunEventsInput);
        throw new Error(`Unexpected request ${method}`);
      },
      stream: () => ({ async *[Symbol.asyncIterator]() {} }),
      close() {},
    }));
    t.after(async () => { await client.close(); await gateway.dispose(); await rm(root, { recursive: true, force: true }); });
    let afterSeq = 0;
    let gap = false;
    for (let page = 0; page < 3; page += 1) {
      const result = await gateway.runEvents({ ...input, afterSeq, limit: 2 });
      if (result.gap) { gap = true; break; }
      afterSeq = result.nextSeq ?? afterSeq;
    }
    assert.equal(gap, true);
    assert.deepEqual(await client.runs.result({ sessionId: input.sessionKey, runId: input.runId }), {
      status: "result_unknown", recovery: { sessionId: input.sessionKey, runId: input.runId },
    });
    assert.equal((await registry.get(input))?.state, "completed");
  });
}

test("E-05/06 two observers retain independent cursors and project-scoped output", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-history-scope-"));
  const registry = new FileRunRegistry(join(root, "runs.json"));
  const reference = { sessionKey: "same-session", runId: "same-run" };
  for (const projectKey of ["project-a", "project-b"]) {
    const input = { ...reference, projectKey };
    await registry.accept({ ...input, requestMaterial: projectKey });
    await registry.append({ ...input, event: { type: "assistant_text_delta", text: projectKey } });
    await registry.append({ ...input, event: { type: "turn_completed", usage: {}, finishReason: "stop" } });
  }
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => ({} as AgentSession) }), { runRegistry: registry });
  t.after(async () => { await gateway.dispose(); await rm(root, { recursive: true, force: true }); });
  const input = { ...reference, projectKey: "project-a", limit: 1 };
  const first = await gateway.runEvents(input);
  const second = await gateway.runEvents({ ...input, afterSeq: first.nextSeq });
  assert.equal(first.gap, undefined);
  assert.equal(second.gap, undefined);
  assert.deepEqual(first.events.map(item => item.seq), [1]);
  assert.deepEqual(second.events.map(item => item.seq), [2]);
  assert.deepEqual(await gateway.runEvents(input), first);
  assert.equal((await gateway.runEvents({ ...input, projectKey: "project-b" })).events[0]?.event.type, "assistant_text_delta");
  assert.deepEqual((await gateway.runEvents({ ...input, projectKey: "project-b" })).events[0]?.event,
    { type: "assistant_text_delta", text: "project-b" });
  assert.deepEqual(await gateway.runEvents({ ...input, afterSeq: 2 }), { events: [] });
  assert.equal(await gateway.runGet(reference), undefined);
});

test("E-06 a concurrent append beyond the observed watermark is read on the next page", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-history-append-"));
  const registry = new FileRunRegistry(join(root, "runs.json"));
  const input = { sessionKey: "session", runId: "run" };
  await registry.accept({ ...input, requestMaterial: "request" });
  await registry.append({ ...input, event: { type: "assistant_text_delta", text: "one" } });
  let append = true;
  const racing: RunRegistryPort = {
    accept: value => registry.accept(value), append: value => registry.append(value),
    get: value => registry.get(value), markOrphansInterrupted: () => registry.markOrphansInterrupted(),
    events: async value => {
      if (append) {
        append = false;
        await registry.append({ ...input, event: { type: "assistant_text_delta", text: "two" } });
      }
      return registry.events(value);
    },
  };
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => ({} as AgentSession) }), { runRegistry: racing });
  t.after(async () => { await gateway.dispose(); await rm(root, { recursive: true, force: true }); });
  const first = await gateway.runEvents(input);
  assert.deepEqual(first.events.map(entry => entry.seq), [1]);
  assert.equal(first.gap, undefined);
  const second = await gateway.runEvents({ ...input, afterSeq: first.nextSeq });
  assert.deepEqual(second.events.map(entry => entry.seq), [2]);
  assert.equal(second.gap, undefined);
});

test("E-05/06 real WebSocket SDK readers preserve project output and report persisted gaps", async t => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-E-history-ws-"));
  const path = join(root, "runs.json");
  const registry = new FileRunRegistry(path);
  const reference = { sessionKey: "same-session", runId: "same-run" };
  for (const projectKey of ["project-a", "project-b"]) {
    const input = { ...reference, projectKey };
    await registry.accept({ ...input, requestMaterial: projectKey });
    await registry.append({ ...input, event: { type: "assistant_text_delta", text: projectKey } });
    await registry.append({ ...input, event: { type: "turn_completed", usage: {}, finishReason: "stop" } });
  }
  const gateway = new InProcessGateway(new SessionRouter({ idleSweepIntervalMs: 0,
    createSession: () => ({} as AgentSession) }), { runRegistry: registry });
  const server = await startGatewayServer({ gateway, port: 0, token: "E-history-test" });
  const clients = ["project-a", "project-b"].map(projectKey => createPilotDeckClient({
    gatewayUrl: server.wsUrl, authToken: server.token, projectKey,
  }));
  t.after(async () => {
    await Promise.all(clients.map(client => client.close()));
    await server.close();
    await gateway.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const input = { sessionId: reference.sessionKey, runId: reference.runId };
  for (const [index, projectKey] of ["project-a", "project-b"].entries()) {
    const result = await clients[index]!.runs.result(input);
    assert.equal(result.status, "completed");
    assert.equal("output" in result ? result.output : undefined, projectKey);
  }
  const first = await clients[0]!.runs.observe({ ...input, limit: 1 });
  assert.deepEqual(await clients[0]!.runs.observe({ ...input, limit: 1 }), first);
  const snapshot = JSON.parse(await readFile(path, "utf8"));
  const key = Object.keys(snapshot.events).find(value => value.startsWith("project-a\0"))!;
  snapshot.events[key] = snapshot.events[key].slice(1);
  await writeFile(path, JSON.stringify(snapshot), "utf8");
  assert.equal((await clients[0]!.runs.observe(input)).gap, true);
  assert.deepEqual(await clients[0]!.runs.result(input), { status: "result_unknown", recovery: input });
  assert.equal((await clients[1]!.runs.result(input)).status, "completed");
});
