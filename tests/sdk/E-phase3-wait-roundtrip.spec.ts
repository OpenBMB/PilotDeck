import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createGatewayUserDialogJournal } from "../../src/gateway/user-dialog/GatewayUserDialogJournal.js";
import type { GatewayUserDialogRequestEvent } from "../../src/gateway/protocol/types.js";
import { ChainModel, createChainFixture, gate, textResponse, toolResponse } from "./E-phase2-chain-fixture.js";

test("SDK localhost WS preserves wait identity and returns the original local confirmation after ack", { timeout: 45000 }, async t => {
  const requested = gate();
  const model = new ChainModel(async function* (_request, index) {
    if (index === 1) yield* toolResponse("request_user_input", { prompt: "Value?" });
    else yield* textResponse("answer received");
  });
  const f = await createChainFixture("phase3-wait-live", model);
  t.after(() => f.dispose());
  const sessionId = "sdk:wait-live";
  const consuming = (async () => {
    for await (const event of f.local.gateway.submitTurn({ sessionKey: sessionId, projectKey: f.root,
      workspaceCwd: f.root, channelKey: "test", message: "Ask", mode: "bypassPermissions",
      sdkSessionConfig: { userDialogKinds: ["input"] } })) {
      if (event.type === "user_dialog_request") requested.resolve();
    }
  })();
  try {
    await requested.promise;
    const client = f.client();
    const [record] = await client.dialogs.list({ sessionId });
    assert.ok(record && !("type" in record));
    assert.equal(record.wait?.scope.sessionId, sessionId);
    assert.equal(record.wait?.scope.projectKey, f.root);
    const input = { sessionId, requestId: record.requestId, wait: record.wait,
      result: { behavior: "answered" as const, value: "answer" } };
    const original = await client.dialogs.respond(input);
    assert.equal(original.confirmation?.generation, record.wait?.generation);
    assert.equal(original.confirmation?.handoff, "confirmed");
    assert.equal(original.confirmation?.consumption, "unavailable");
    await consuming;
    assert.deepEqual(await client.dialogs.respond(input), original);
    await assert.rejects(client.dialogs.respond({ ...input, wait: { ...record.wait!, generation: "old" } }), /scope or generation/);
    await assert.rejects(client.dialogs.respond({ ...input, result: { behavior: "answered", value: "conflict" } }), /different answer/);
    assert.equal(model.requests.length, 2);
  } finally { await f.local.gateway.abortTurn({ sessionKey: sessionId }); await consuming; }
});

test("SDK cold recovery confirms only original durable context and never resumes a live owner", { timeout: 45000 }, async t => {
  const model = new ChainModel(async function* () { assert.fail("cold confirmation must not execute a model"); });
  const f = await createChainFixture("phase3-wait-cold", model);
  t.after(() => f.dispose());
  const sessionId = "sdk:wait-cold";
  const request: GatewayUserDialogRequestEvent = { type: "user_dialog_request", requestId: "cold-original",
    dialogKind: "input", toolCallId: "cold-tool", toolName: "request_user_input", prompt: "Value?",
    wait: { id: "cold-original", owner: "gateway-user-dialog-channel", scope: { sessionId, projectKey: f.root },
      operationId: "cold-tool", generation: "old-channel-instance", reason: "user-input", inputKind: "input",
      recovery: "next-turn-context", confirmation: "process-local" } };
  const storage = f.local.registry.createPersistentSessionStorage(f.root, sessionId);
  const path = storage.transcriptPath!;
  createGatewayUserDialogJournal(storage)!.record(request);
  await storage.dispose();
  await f.restart();
  let client = f.client();
  const [record] = await client.dialogs.list({ sessionId });
  assert.ok(record && "type" in record);
  assert.equal(record.recovery, "next_turn_context");
  assert.deepEqual(record.request.wait, request.wait);
  const input = { sessionId, requestId: request.requestId, wait: record.request.wait,
    result: { behavior: "answered" as const, value: "cold answer" } };
  await assert.rejects(client.dialogs.respond({ ...input, wait: { ...input.wait!, generation: "wrong" } }), /scope or generation/);
  const original = await client.dialogs.respond(input);
  assert.equal(original.confirmation?.level, "durable-context");
  assert.equal(original.confirmation?.handoff, "unavailable");
  assert.equal(original.confirmation?.consumption, "unavailable");
  const bytes = await readFile(path, "utf8");
  await f.restart();
  client = f.client();
  assert.deepEqual(await client.dialogs.respond(input), original);
  await assert.rejects(client.dialogs.respond({ ...input, result: { behavior: "answered", value: "other answer" } }), /different confirmed answer/);
  assert.equal(await readFile(path, "utf8"), bytes);
  assert.equal(model.requests.length, 0);
  assert.equal(f.effects.creates, 0);
});
