import assert from "node:assert/strict";
import test from "node:test";
import { GatewayWsClient } from "../../src/gateway/client/GatewayWsClient.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import type { Gateway, GatewayEvent } from "../../src/gateway/protocol/types.js";

async function observe(submitTurn: () => AsyncIterable<GatewayEvent>) {
  const gateway = { describeServer: async () => ({}), submitTurn } as unknown as Gateway;
  const server = await startGatewayServer({ gateway, host: "127.0.0.1", port: 0, token: "W6-local-only" });
  const client = new GatewayWsClient({ url: server.wsUrl, token: server.token });
  let timer: NodeJS.Timeout | undefined;
  try {
    await client.connect();
    const next = client.stream("submit_turn", {})[Symbol.asyncIterator]().next();
    return await Promise.race([
      next.then(value => ({ kind: "value" as const, value }), error => ({ kind: "error" as const, error })),
      new Promise<{ kind: "timeout" }>(resolve => { timer = setTimeout(() => resolve({ kind: "timeout" }), 200); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    client.close();
    await server.close();
  }
}

test("W6-GW-01 a server stream exception rejects the waiting client iterator", async () => {
  const observed = await observe(async function* () { throw new Error("W6-controlled-stream-failure"); });
  assert.equal(observed.kind, "error", "server error response was ignored and the stream remained pending");
  if (observed.kind === "error") assert.match(observed.error.message, /W6-controlled-stream-failure/);
});

test("W6-GW-02 an empty server iterator exposes result_unknown to its client", async () => {
  const observed = await observe(async function* () {});
  assert.equal(observed.kind, "value");
  if (observed.kind === "value") {
    assert.equal(observed.value.done, false, "the only terminal result was discarded");
    assert.equal(observed.value.value?.type, "error");
    assert.equal((observed.value.value as { code?: string }).code, "result_unknown");
  }
});
