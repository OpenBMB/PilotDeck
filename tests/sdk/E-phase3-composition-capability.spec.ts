import assert from "node:assert/strict";
import test from "node:test";
import type { PilotDeckAgentDefinition, PilotDeckMessage } from "../../packages/sdk/src/types.js";
import { readAgentProjectSessionPersistence, readSubagentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";
import { ChainModel, createChainFixture, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

const unsupported = [
  { provider: "remote" },
  { provider: "workflow" },
  { workflow: { id: "external-workflow" } },
];

test("SDK rejects unsupported execution declarations before model or world creation", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* () { yield* textResponse("unexpected local execution"); });
  const f = await createChainFixture("composition-sdk-capability", model);
  t.after(() => f.dispose());
  for (const extra of unsupported) {
    const run = f.client().query("Delegate", { agents: { worker: {
      description: "Worker", prompt: "Work", ...extra,
    } as PilotDeckAgentDefinition } });
    try {
      await assert.rejects(run.next(), { code: "unsupported_capability" });
      const result = await run.result();
      assert.equal(result.status, "failed");
      if (result.status === "failed") assert.equal(result.error.code, "unsupported_capability");
    } finally { run.close(); }
  }
  assert.equal(model.requests.length, 0);
  assert.equal(f.effects.creates, 0);
});

test("direct WS rejects unsupported execution declarations before model or world creation", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* () { yield* textResponse("unexpected local execution"); });
  const f = await createChainFixture("composition-wire-capability", model);
  t.after(() => f.dispose());
  const transport = f.entityTransport();
  await transport.connect();
  for (const [index, extra] of unsupported.entries()) {
    const events: PilotDeckMessage[] = [];
    for await (const event of transport.stream("submit_turn", {
      sessionKey: `sdk:unsupported-composition-${index}`, projectKey: f.root,
      workspaceCwd: f.root, channelKey: "sdk", message: "Delegate", mode: "bypassPermissions",
      sdkSessionConfig: { agents: { worker: { description: "Worker", prompt: "Work", ...extra } } },
    })) events.push(event);
    assert.ok(events.some(event => event.type === "error" && event.code === "UNSUPPORTED_SDK_AGENT_CAPABILITY"));
  }
  assert.equal(model.requests.length, 0);
  assert.equal(f.effects.creates, 0);
});

test("SDK WS one-shot keeps child identity and durable result separate from the parent reference", { timeout: 45_000 }, async t => {
  const model = new ChainModel(async function* (request) {
    if (request.systemPrompt?.includes("E24 CHILD MARKER")) {
      yield* textResponse("child original report");
    } else if (!request.messages.some(message => message.content.some(block => block.type === "tool_result"))) {
      yield* toolResponse("agent", { description: "Delegate", prompt: "Inspect once", subagent_type: "worker" });
    } else yield* textResponse("parent final report");
  });
  const f = await createChainFixture("composition-one-shot", model);
  t.after(() => f.dispose());
  const client = f.client();
  const session = await client.sessions.create();
  const run = client.runs.start({ sessionId: session.id, runId: "E24-parent-run",
    input: { type: "text", text: "Delegate once" }, options: { permissionMode: "bypassPermissions",
      tools: ["agent", "read_file"], forwardSubagentText: true,
      agents: { worker: { description: "Worker", prompt: "E24 CHILD MARKER", tools: ["read_file"],
        model: "test/test", extensionMetadata: { retained: true } } as PilotDeckAgentDefinition } } });
  const events: PilotDeckMessage[] = [];
  for await (const event of run.events()) events.push(event);
  const result = await run.result();
  assert.equal(result.status, "completed");
  assert.equal(result.output, "parent final report");
  const childText = events.find(event => event.type === "subagent.message");
  assert.ok(childText);
  assert.equal(childText.text, "child original report");
  assert.equal(childText.sessionId, session.id);
  assert.equal(childText.runId, run.id);
  const parent = await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.pilotHome, sessionId: session.id });
  const started = parent.entries.filter(entry => entry.type === "subagent_started");
  const completed = parent.entries.filter(entry => entry.type === "subagent_completed");
  assert.equal(started.length, 1);
  assert.equal(completed.length, 1);
  const reference = started[0];
  assert.equal(reference.type, "subagent_started");
  if (reference.type !== "subagent_started") assert.fail("missing child reference");
  assert.ok(reference.subagentSessionId);
  assert.notEqual(reference.subagentSessionId, session.id);
  assert.equal(reference.subagentId, childText.subagentId);
  assert.equal(reference.sessionId, session.id);
  assert.equal(reference.turnId, run.id);
  const child = await readSubagentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.pilotHome,
    parentSessionId: session.id, sessionId: reference.subagentSessionId, sidechainId: reference.subagentId });
  const terminal = child.entries.filter(entry => entry.type === "turn_result");
  assert.equal(terminal.length, 1);
  assert.notEqual(terminal[0].turnId, run.id);
  assert.ok(child.entries.every(entry => entry.sessionId === reference.subagentSessionId));
  assert.equal(parent.entries.filter(entry => entry.type === "turn_result").length, 1);
  assert.ok(parent.entries.every(entry => entry.sessionId === session.id));
  assert.match(JSON.stringify(child.entries), /child original report/);
  assert.equal(model.requests.length, 3);
  const before = JSON.stringify(child.entries);
  await client.runs.result({ sessionId: session.id, runId: run.id, projectKey: f.root });
  assert.equal(model.requests.length, 3);
  const reread = await readSubagentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.pilotHome,
    parentSessionId: session.id, sessionId: reference.subagentSessionId, sidechainId: reference.subagentId });
  assert.equal(JSON.stringify(reread.entries), before);
});
