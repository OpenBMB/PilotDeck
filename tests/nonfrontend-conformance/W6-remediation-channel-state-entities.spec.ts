import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { ChannelStatePersistence } from "../../src/adapters/channel/protocol/ChannelStatePersistence.js";
import { WeixinSessionMapper, type WeixinSessionMapperState } from "../../src/adapters/channel/weixin/WeixinSessionMapper.js";
import { RuntimeEntityStore, type EntityChange } from "../../src/agent/runtime/observation/EntityTracking.js";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startPilotDeckServer } from "../../src/cli/pilotdeckServer.js";

test("W6 channel mapper failed write retains latest detached state for actual new process restore", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "channel-state-"));
  const stateDir = join(root, "state");
  const persistence = new ChannelStatePersistence({ stateDir, debounceMs: 60000 });
  const mapper = new WeixinSessionMapper(undefined, () => "original-generation");
  try {
    await writeFile(stateDir, "original blocked directory");
    mapper.bindProject("original-chat", "original-project");
    const selected = mapper.resolve({ chatId: "original-chat", text: "/new original input" });
    assert.equal(selected.sessionKey, "weixin:chat=original-chat:s_original-generation");
    persistence.save("weixin", mapper.snapshot());
    await assert.rejects(persistence.flush(), { code: "EEXIST" });
    mapper.bindProject("original-chat", "latest-project");
    const latest = mapper.snapshot();
    persistence.save("weixin", latest);
    latest.activeByChatId["original-chat"] = "tampered-session";
    latest.projectByChatId!["original-chat"] = "tampered-project";
    await rm(stateDir); await mkdir(stateDir); await persistence.flush();
    const expected = { activeByChatId: { "original-chat": selected.sessionKey },
      projectByChatId: { "original-chat": "latest-project" } };
    assert.deepEqual(JSON.parse(await readFile(join(stateDir, "weixin.state.json"), "utf8")), expected);
    assert.deepEqual(await readdir(stateDir), ["weixin.state.json"]);
    const child = spawnSync(process.execPath, ["--import", "tsx", "--input-type=module", "-e",
      "import {ChannelStatePersistence} from './src/adapters/channel/protocol/ChannelStatePersistence.ts'; const state = new ChannelStatePersistence({stateDir:process.env.W6_CHANNEL_STATE_DIR}); console.log(JSON.stringify(await state.load('weixin')));"],
    { cwd: process.cwd(), encoding: "utf8", timeout: 10000,
      env: { ...process.env, NODE_OPTIONS: "", W6_CHANNEL_STATE_DIR: stateDir } });
    assert.equal(child.signal, null); assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(JSON.parse(child.stdout), expected);
    const loaded = await new ChannelStatePersistence({ stateDir }).load<WeixinSessionMapperState>("weixin");
    const restored = new WeixinSessionMapper(loaded);
    assert.deepEqual(restored.resolve({ chatId: "original-chat", text: "next input" }), {
      sessionKey: selected.sessionKey, projectKey: "latest-project", message: "next input",
    });
    const detached = restored.snapshot(); detached.activeByChatId["original-chat"] = "forged";
    assert.equal(restored.getSession("original-chat"), selected.sessionKey);
    await persistence.flush();
    assert.deepEqual(JSON.parse(await readFile(join(stateDir, "weixin.state.json"), "utf8")), expected);
  } finally {
    await persistence.flush(); await rm(root, { recursive: true, force: true });
  }
});

test("W6 actual channel host lifecycle reaches original shared entity query without reverse writes", async () => {
  const root = await mkdtemp(join(process.env.W6_ARTIFACT_ROOT!, "channel-entities-"));
  await writeFile(join(root, "pilotdeck.yaml"), "schemaVersion: 1\nagent: { model: local/test }\nmodel:\n  providers:\n    local:\n      protocol: openai\n      url: http://127.0.0.1:1\n      apiKey: local-only\n      models: { test: {} }\n");
  let downstream = 0, starts = 0, sends = 0, stops = 0;
  const store = new RuntimeEntityStore(1024, { emit() { downstream++; throw new Error("controlled channel sink failure"); } });
  const local = createLocalGateway({ projectRoot: root, pilotHome: root, entityStore: store });
  const server = await startPilotDeckServer({ gateway: local.gateway, projectId: root, entityObservationSink: store,
    pilotHome: root, host: "127.0.0.1", port: 0, sessionSearch: { async search(input) {
      return { query: input.query, matches: [], truncated: false, sessionsScanned: 0 };
    } } });
  const change = (record: { data: Readonly<Record<string, unknown>> }) => record.data.entityChange as EntityChange;
  try {
    await server.hotStartChannel({ channelKey: "telegram", async start() {
      starts++; return { async stop() { stops++; } };
    }, deliverCronResultWithResult() { sends++; return { outcome: "accepted", platformMessageId: "original-platform" }; } });
    const delivery = { channelKey: "telegram", runId: "original-run", taskId: "original-task" } as const;
    assert.deepEqual(await server.deliverCronResultWithResult(delivery as never),
      { outcome: "accepted", platformMessageId: "original-platform" });
    const scope = { projectId: root, sessionId: "$project", sourceId: "runtime-live", entityType: "channel.delivery" };
    const raw = store.query(scope);
    assert.equal(raw.records.length, 2);
    assert.deepEqual(raw.records.map(record => change(record).entity.scope), ["project", "project"]);
    const first = await local.gateway.entitiesQuery!(scope);
    assert.equal(first.durability, "memory"); assert.equal(first.completeness, "incomplete");
    assert.ok(first.reasons.includes("downstream_failed"));
    assert.equal(first.records.length, 2);
    assert.deepEqual(first.records.map(record => [change(record).entity.id, change(record).entity.owner,
      change(record).entity.scope, change(record).action, change(record).phase, record.correlation.operationId]), [
      ["original-run:original-task", "pilotdeckServer", "authorized-session", "send", "started", "original-run:original-task"],
      ["original-run:original-task", "pilotdeckServer", "authorized-session", "send", "confirmed", "original-run:original-task"],
    ]);
    assert.deepEqual(first.records.map(record => record.eventId), raw.records.map(record => record.eventId));
    const originalRecords = structuredClone(first.records);
    const before = downstream;
    (change(first.records[0]!) as { phase: string }).phase = "failed";
    (first.records[0]!.data as Record<string, unknown>).forged = true;
    assert.deepEqual((await local.gateway.entitiesQuery!(scope)).records, originalRecords);
    assert.deepEqual(store.query(scope), raw);
    assert.equal(downstream, before); assert.equal(sends, 1); assert.equal(starts, 1);
    await server.reconcileChannels({ channels: [], managedChannelKeys: ["telegram"] });
    assert.equal(stops, 1);
    const lifecycle = await local.gateway.entitiesQuery!({ ...scope, entityType: "channel" });
    assert.deepEqual(lifecycle.records.map(record => [change(record).action, change(record).phase]),
      [["start", "started"], ["start", "confirmed"], ["stop", "started"], ["stop", "confirmed"]]);
    assert.equal(new Set([...originalRecords, ...lifecycle.records].map(record => record.eventId)).size, 6);
    assert.equal((await server.deliverCronResultWithResult(delivery as never)).outcome, "unsupported");
    assert.equal(sends, 1);
  } finally {
    await server.close(); await local.dispose(); await rm(root, { recursive: true, force: true });
  }
});
