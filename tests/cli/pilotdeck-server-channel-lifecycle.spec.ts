import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import type { ChannelAdapter, FeishuChannel } from "../../src/adapters/index.js";
import { startPilotDeckServer } from "../../src/cli/pilotdeckServer.js";
import type { Gateway } from "../../src/gateway/index.js";

type ChannelFixture = {
  channel: ChannelAdapter;
  starts: number;
  stops: string[];
};

function createChannel(
  channelKey: ChannelAdapter["channelKey"],
  options: { failStart?: boolean; deliver?: boolean; startGate?: Promise<void> } = {},
): ChannelFixture {
  const fixture: ChannelFixture = {
    starts: 0,
    stops: [],
    channel: undefined as never,
  };
  fixture.channel = {
    channelKey,
    async start() {
      fixture.starts += 1;
      if (options.failStart) throw new Error(`${channelKey} candidate failed`);
      await options.startGate;
      return {
        async stop(reason) {
          fixture.stops.push(reason ?? "");
        },
      };
    },
    deliverCronResult: options.deliver ? () => true : undefined,
  };
  return fixture;
}

async function withServer(t: test.TestContext, options: { feishu?: FeishuChannel } = {}) {
  const pilotHome = await mkdtemp(join(tmpdir(), "pilotdeck-channel-lifecycle-"));
  const previousPilotHome = process.env.PILOT_HOME;
  process.env.PILOT_HOME = pilotHome;
  const server = await startPilotDeckServer({ gateway: {} as Gateway, port: 0, ...options });
  t.after(async () => {
    await server.close();
    if (previousPilotHome === undefined) delete process.env.PILOT_HOME;
    else process.env.PILOT_HOME = previousPilotHome;
    await rm(pilotHome, { recursive: true, force: true });
  });
  return server;
}

test("channel reconciliation stops removed adapters and replaces only desired keys", async (t) => {
  const server = await withServer(t);
  const oldTelegram = createChannel("telegram");
  const discord = createChannel("discord");
  const replacementTelegram = createChannel("telegram", { deliver: true });
  await server.hotStartChannel(oldTelegram.channel);
  await server.hotStartChannel(discord.channel);

  const result = await server.reconcileChannels({
    channels: [replacementTelegram.channel],
    managedChannelKeys: ["telegram", "discord"],
  });

  assert.deepEqual(result, { started: ["telegram"], stopped: ["discord"] });
  assert.deepEqual(oldTelegram.stops, ["hot-reload"]);
  assert.deepEqual(discord.stops, ["config-disabled"]);
  assert.equal(replacementTelegram.starts, 1);
  assert.equal(await server.deliverCronResult({ channelKey: "telegram" } as never), true);
});

test("failed replacement restores the previous channel adapter", async (t) => {
  const server = await withServer(t);
  const previous = createChannel("telegram", { deliver: true });
  const failing = createChannel("telegram", { failStart: true });
  await server.hotStartChannel(previous.channel);

  await assert.rejects(server.hotStartChannel(failing.channel), /telegram candidate failed/);

  assert.equal(previous.starts, 2);
  assert.deepEqual(previous.stops, ["hot-reload"]);
  assert.equal(failing.starts, 1);
  assert.equal(await server.deliverCronResult({ channelKey: "telegram" } as never), true);
});

test("Feishu webhook follows replacement and rejects requests after removal", async (t) => {
  const server = await withServer(t);
  const events: string[] = [];
  const oldChannel = createChannel("feishu");
  const nextChannel = createChannel("feishu");
  const oldFeishu = Object.assign(oldChannel.channel, {
    async handleWebhook(_request: unknown, response: { end(value: string): void }, body: string) {
      events.push(`old:${body}`);
      response.end("old");
      return true;
    },
  }) as FeishuChannel;
  const nextFeishu = Object.assign(nextChannel.channel, {
    async handleWebhook(_request: unknown, response: { end(value: string): void }, body: string) {
      events.push(`next:${body}`);
      response.end("next");
      return true;
    },
  }) as FeishuChannel;

  await server.hotStartChannel(oldFeishu);
  assert.equal(await (await fetch(`${server.url}/feishu/webhook`, { method: "POST", body: "one" })).text(), "old");

  await server.hotStartChannel(nextFeishu);
  assert.equal(await (await fetch(`${server.url}/feishu/webhook`, { method: "POST", body: "two" })).text(), "next");

  await server.reconcileChannels({ channels: [], managedChannelKeys: ["feishu"] });
  assert.equal((await fetch(`${server.url}/feishu/webhook`, { method: "POST", body: "three" })).status, 404);
  assert.deepEqual(events, ["old:one", "next:two"]);
});

test("initial Feishu webhook remains available while its background start is pending", async (t) => {
  let releaseStart!: () => void;
  const startGate = new Promise<void>(resolve => { releaseStart = resolve; });
  const initial = createChannel("feishu", { startGate });
  const feishu = Object.assign(initial.channel, {
    async handleWebhook(_request: unknown, response: { end(value: string): void }, body: string) {
      response.end(`initial:${body}`);
      return true;
    },
  }) as FeishuChannel;
  const server = await withServer(t, { feishu });

  const response = await fetch(`${server.url}/feishu/webhook`, { method: "POST", body: "ready" });
  assert.equal(await response.text(), "initial:ready");
  assert.equal(initial.starts, 1);
  releaseStart();
});

test("server close waits for accepted startup and its late handle cleanup", async (t) => {
  const server = await withServer(t);
  const active = createChannel("telegram");
  let resolveLateHandle!: (handle: { stop(reason?: string): Promise<void> }) => void;
  const lateStops: string[] = [];
  let lateStartEntered!: () => void;
  const lateStart = new Promise<void>((resolve) => { lateStartEntered = resolve; });
  const late: ChannelAdapter = {
    channelKey: "discord",
    async start() {
      lateStartEntered();
      return new Promise((resolve) => { resolveLateHandle = resolve; });
    },
  };

  await server.hotStartChannel(active.channel);
  const pendingStart = server.hotStartChannel(late);
  const rejectedStart = assert.rejects(pendingStart, /channel server is closing/);
  await lateStart;
  const firstClose = server.close();
  const secondClose = server.close();
  assert.equal(firstClose, secondClose);
  let closed = false;
  void firstClose.then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, false);
  await assert.rejects(server.hotStartChannel(createChannel("telegram").channel), /channel server is closing/);

  resolveLateHandle({
    async stop(reason) {
      lateStops.push(reason ?? "");
    },
  });
  await rejectedStart;
  await firstClose;
  assert.deepEqual(active.stops, ["server-shutdown"]);
  assert.deepEqual(lateStops, ["server-shutdown"]);
});

test("failed readiness is never registered and structured delivery retains platform identity", async (t) => {
  const server = await withServer(t);
  let stopped = 0;
  await assert.rejects(server.hotStartChannel({ channelKey: "telegram", async start() {
    return { readiness: { state: "failed", reason: "token unavailable" }, async stop() { stopped++; } };
  } }), /token unavailable/);
  assert.equal(stopped, 1);
  await server.hotStartChannel({ channelKey: "telegram", async start() { return { async stop() {} }; },
    deliverCronResultWithResult: () => ({ outcome: "accepted", platformMessageId: "platform-1" }) });
  assert.deepEqual(await server.deliverCronResultWithResult({ channelKey: "telegram", runId: "r", taskId: "t" } as never),
    { outcome: "accepted", platformMessageId: "platform-1" });
});

test("close waits for admitted cron delivery before stopping its channel", async (t) => {
  const server = await withServer(t);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const events: string[] = [];
  await server.hotStartChannel({ channelKey: "telegram", async start() { return { async stop() { events.push("stop"); } }; },
    async deliverCronResultWithResult() { events.push("send"); await gate; events.push("accepted"); return { outcome: "accepted" }; } });
  const delivery = server.deliverCronResultWithResult({ channelKey: "telegram", runId: "r", taskId: "t" } as never);
  const closed = server.close();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["send"]);
  release();
  await delivery;
  await closed;
  assert.deepEqual(events, ["send", "accepted", "stop"]);
});

test("hot replacement drains the old adapter delivery and seals its sends before stop", async (t) => {
  const server = await withServer(t);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const events: string[] = [];
  await server.hotStartChannel({ channelKey: "telegram", async start() { return { async stop() { events.push("stop"); } }; },
    async deliverCronResultWithResult() { events.push("send"); await gate; events.push("accepted"); return { outcome: "accepted" }; } });
  const delivery = server.deliverCronResultWithResult({ channelKey: "telegram", runId: "r", taskId: "t" } as never);
  const replacement = server.hotStartChannel({ channelKey: "telegram", async start() {
    events.push("start-new"); return { async stop() {} };
  } });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["send"]);
  assert.equal((await server.deliverCronResultWithResult({ channelKey: "telegram" } as never)).outcome, "unsupported");
  release();
  await Promise.all([delivery, replacement]);
  assert.deepEqual(events, ["send", "accepted", "stop", "start-new"]);
});

test("failed candidate cleanup retains its handle without starting rollback over live resources", async (t) => {
  const server = await withServer(t);
  const previous = createChannel("telegram");
  await server.hotStartChannel(previous.channel);
  let stops = 0;
  await assert.rejects(server.hotStartChannel({ channelKey: "telegram", async start() {
    return { readiness: { state: "failed", reason: "candidate not ready" }, async stop() {
      stops++; if (stops === 1) throw new Error("candidate cleanup unconfirmed");
    } };
  } }), /candidate cleanup unconfirmed/);
  assert.equal(previous.starts, 1);
  assert.equal(stops, 1);
  await server.close();
  assert.equal(stops, 2);
});
