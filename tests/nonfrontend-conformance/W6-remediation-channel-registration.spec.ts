import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { channelRegistration } from "../../src/adapters/channel/protocol/registration.js";
import type { ChannelAdapter, ChannelRegistration } from "../../src/adapters/channel/protocol/types.js";
import { startPilotDeckServer } from "../../src/cli/pilotdeckServer.js";
import type { Gateway } from "../../src/gateway/index.js";

test("W6 actual channel host refuses invalid registration before start and retains selected delivery", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "channel-registration-"));
  const server = await startPilotDeckServer({ gateway: {} as Gateway, host: "127.0.0.1", port: 0,
    pilotHome: root, sessionSearch: { async search(input) {
      return { query: input.query, matches: [], truncated: false, sessionsScanned: 0 };
    } } });
  let starts = 0, stops = 0, deliveries = 0;
  const registration: ChannelRegistration = { id: "telegram", configKey: "telegram", capabilities: ["cron-text"],
    delivery: "structured", deduplication: { key: "fixture-event", retention: "fixture only", restart: "none", gaps: "No durable deduplication" } };
  const selected: ChannelAdapter = { channelKey: "telegram", registration,
    async start() { starts++; return { async stop() { stops++; } }; },
    deliverCronResultWithResult() { deliveries++; return { outcome: "accepted", platformMessageId: "original-platform" }; } };
  try {
    const response = await fetch(server.url + "/health");
    assert.ok(response.status >= 200 && response.status < 500);
    await response.arrayBuffer();
    const invalid: Array<[ChannelAdapter, RegExp]> = [
      [{ ...selected, registration: { ...registration, id: "discord" } }, /identity mismatch/],
      [{ ...selected, registration: { ...registration, configKey: " " } }, /identity mismatch/],
      [{ channelKey: "telegram" } as ChannelAdapter, /start capability is missing/],
      [{ ...selected, deliverCronResultWithResult: undefined }, /Structured channel delivery capability is missing/],
    ];
    for (const [candidate, error] of invalid) {
      await assert.rejects(server.hotStartChannel(candidate), error);
      assert.equal(starts, 0); assert.equal(stops, 0); assert.equal(deliveries, 0);
      assert.equal((await server.deliverCronResultWithResult({ channelKey: "telegram" } as never)).outcome, "unsupported");
    }
    assert.equal(channelRegistration(selected), registration);
    const legacy = channelRegistration({ channelKey: "weixin", async start() { throw new Error("inspection must not start"); } });
    assert.equal(legacy.id, "weixin"); assert.equal(legacy.configKey, "weixin");
    assert.equal(legacy.delivery, "legacy_boolean");
    assert.deepEqual(legacy.capabilities, []);
    assert.equal(legacy.deduplication.key, "platform cursor"); assert.equal(legacy.deduplication.restart, "none");
    assert.match(legacy.deduplication.gaps, /not a durable cross-restart/);
    await server.hotStartChannel(selected); assert.equal(starts, 1);
    await assert.rejects(server.reconcileChannels({ channels: [selected, selected], managedChannelKeys: ["telegram"] }), /duplicate channel adapter/);
    assert.equal(starts, 1); assert.equal(stops, 0);
    assert.deepEqual(await server.deliverCronResultWithResult({ channelKey: "telegram", runId: "original-run", taskId: "original-task" } as never),
      { outcome: "accepted", platformMessageId: "original-platform" });
    assert.equal(deliveries, 1);
    const closing = server.close(); assert.equal(server.close(), closing); await closing;
    assert.equal(stops, 1);
    await assert.rejects(server.hotStartChannel(selected), /closing/);
    assert.equal((await server.deliverCronResultWithResult({ channelKey: "telegram" } as never)).outcome, "failed");
    assert.equal(starts, 1); assert.equal(deliveries, 1);
  } finally {
    await server.close(); await rm(root, { recursive: true, force: true });
  }
});
