import assert from "node:assert/strict";
import test from "node:test";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { InProcessGateway } from "../../src/gateway/client/InProcessGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway } from "../../src/gateway/protocol/types.js";
import type { SessionRouter } from "../../src/gateway/SessionRouter.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

test("W6 native Gateway socket close rejects pending request and stream with the original disconnect error", async () => {
  const requestEntered = deferred<void>();
  const releaseRequest = deferred<void>();
  const releaseStream = deferred<void>();
  const streamFinished = deferred<void>();
  const aborted = deferred<void>();
  let requests = 0;
  let turns = 0;
  let aborts = 0;
  const gateway = {
    async describeServer() { return { mode: "in_process" }; },
    async supportedAgents() { requests++; requestEntered.resolve(); await releaseRequest.promise; return []; },
    async *submitTurn() {
      turns++;
      try {
        yield { type: "assistant_text_delta", text: "pending", runId: "r" } as const;
        await releaseStream.promise;
      } finally { streamFinished.resolve(); }
    },
    async abortTurn() { aborts++; aborted.resolve(); },
  } as unknown as Gateway;
  const server = await startGatewayServer({ gateway, port: 0, token: "local-socket-wait" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
  const disconnected = deferred<Error>();
  client.onDisconnect(error => disconnected.resolve(error));
  let closed = false;
  try {
    await client.connect();
    const pending = client.request("supported_agents", {}).then(() => assert.fail("request must fail"), error => error);
    await requestEntered.promise;
    const iterator = client.stream("submit_turn", { sessionKey: "s", message: "once", channelKey: "cli" })[Symbol.asyncIterator]();
    assert.deepEqual(await iterator.next(), { done: false, value: { type: "assistant_text_delta", text: "pending", runId: "r" } });
    const next = iterator.next().then(() => assert.fail("stream must fail"), error => error);
    await server.close();
    closed = true;
    const error = await disconnected.promise;
    assert.match(error.message, /Gateway WebSocket closed/);
    assert.equal(await pending, error);
    assert.equal(await next, error);
    await assert.rejects(iterator.next(), value => value === error);
    let late: Error | undefined;
    client.onDisconnect(value => { late = value; });
    assert.equal(late, error);
    assert.throws(() => client.request("supported_agents", {}), /not connected/);
    await aborted.promise;
    assert.equal(aborts, 1);
    assert.equal(requests, 1);
    assert.equal(turns, 1);
  } finally {
    releaseRequest.resolve();
    releaseStream.resolve();
    client.close();
    if (!closed) await server.close();
    await streamFinished.promise;
  }
});

test("W6 native Gateway sockets rebind a pending question and accept exactly one current reply", async () => {
  const gateway = new InProcessGateway({ sessionCount: () => 0 } as unknown as SessionRouter);
  const disconnected = deferred<void>();
  const originalDisconnect = gateway.disconnectInteraction.bind(gateway);
  gateway.disconnectInteraction = input => {
    const result = originalDisconnect(input);
    disconnected.resolve();
    return result;
  };
  let answers = 0;
  let answer: unknown;
  gateway.getElicitationBus().register("s", {
    requestId: "question", toolCallId: "call", toolName: "ask_user_question",
    resolve(value) { answers++; answer = value; },
    reject(error) { assert.fail(error.message); },
  }, { payload: { questions: [{ question: "Continue?" }] } });
  const server = await startGatewayServer({ gateway, port: 0, token: "local-question-wait" });
  const clients = Array.from({ length: 3 }, () => new GatewayWsClient({ url: server.wsUrl, token: server.token }));
  const [first, current, outsider] = clients;
  try {
    await first.connect();
    const oldBinding = first.interactionBinding;
    assert.ok(oldBinding);
    const initial = await first.request("reconnect_interaction", { sessionKey: "s" });
    assert.equal((initial as { outcome: string }).outcome, "initial");
    first.close();
    await disconnected.promise;
    assert.equal(gateway.getInteractionBinding("s"), undefined);
    assert.equal(gateway.getElicitationBus().hasPending("s", "question"), true);
    await current.connect();
    assert.notDeepEqual(current.interactionBinding, oldBinding);
    const replay = await current.request("reconnect_interaction", { sessionKey: "s", previousBinding: oldBinding }) as {
      outcome: string; binding: unknown; requests: Array<{ requestId: string; toolCallId: string }>;
    };
    assert.equal(replay.outcome, "reconnected");
    assert.deepEqual(replay.binding, current.interactionBinding);
    assert.equal(replay.requests.length, 1);
    assert.equal(replay.requests[0].requestId, "question");
    assert.equal(replay.requests[0].toolCallId, "call");
    await outsider.connect();
    const params = { sessionKey: "s", requestId: "question", answer: { type: "cancelled", reason: "current" } };
    assert.deepEqual(await outsider.request("elicitation_respond", { ...params, interactionBinding: current.interactionBinding }), { delivered: false });
    assert.equal(answers, 0);
    assert.equal(gateway.getElicitationBus().hasPending("s", "question"), true);
    assert.deepEqual(await current.request("elicitation_respond", params), { delivered: true });
    assert.deepEqual(await current.request("elicitation_respond", params), { delivered: false });
    assert.equal(answers, 1);
    assert.deepEqual(answer, params.answer);
    assert.equal(gateway.getElicitationBus().hasPending("s", "question"), false);
  } finally {
    for (const client of clients) client.close();
    await server.close();
    gateway.dispose("test_dispose");
  }
});
