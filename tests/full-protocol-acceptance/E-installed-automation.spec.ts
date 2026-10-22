import assert from "node:assert/strict";
import test from "node:test";
import { createServer, type ServerResponse } from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { createLocalGateway } from "../../src/cli/createLocalGateway.js";
import { startGatewayServer } from "../../src/gateway/server/GatewayServer.js";
import { createProjectAutomationBundle } from "../../src/cli/ProjectAutomationBundle.js";
import { defaultCronConfig } from "../../src/cron/config/parseCronConfig.js";
import { createAlwaysOnRuntime } from "../../src/always-on/runtime/AlwaysOnRuntime.js";
import { defaultAlwaysOnConfig } from "../../src/always-on/config/parseAlwaysOnConfig.js";
import { createNativeAlwaysOnProjectStorageProvider } from "../../src/always-on/runtime/AlwaysOnProjectStorageProvider.js";
import { SessionConfigOverrides } from "../../src/always-on/runtime/SessionConfigOverrides.js";
import { DiscoveryFire } from "../../src/always-on/runtime/DiscoveryFire.js";
import { readAgentProjectSessionPersistence } from "../../src/session/storage/ProjectSessionStorage.js";

async function until<T>(read: () => Promise<T> | T, accept: (value: T) => boolean, label: string, timeout = 10000): Promise<T> {
  const deadline = Date.now() + timeout;
  while (true) {
    const value = await read();
    if (accept(value)) return value;
    assert.ok(Date.now() < deadline, label);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

async function fixture(prefix: string) {
  const consumer = process.env.E_F234_CONSUMER; assert.ok(consumer);
  const api = await import(pathToFileURL(join(consumer, "node_modules/@pilotdeck/sdk/dist/index.js")).href);
  const root = await mkdtemp(join(tmpdir(), prefix));
  const posts: { body: unknown; response: ServerResponse; closed: boolean }[] = [];
  const http = createServer(async (request, response) => {
    let raw = ""; for await (const chunk of request) raw += chunk;
    const entry = { body: JSON.parse(raw), response, closed: false }; posts.push(entry);
    response.on("close", () => { entry.closed = true; });
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write(": admitted localhost model\n\n");
  });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${(http.address() as { port: number }).port}/v1`;
  await writeFile(join(root, "pilotdeck.yaml"), `schemaVersion: 1\nagent: { model: test/test }\ntelemetry: { enabled: false }\nrouter: { enabled: false }\nextension:\n  builtinPluginsEnabled: { funasr: false }\nmodel:\n  providers:\n    test:\n      protocol: openai\n      url: ${endpoint}\n      apiKey: local-only\n      retry: { requestMaxRetries: 0, streamMaxRetries: 0 }\n      models:\n        test:\n          capabilities: { supportsToolUse: true, maxContextTokens: 128000, maxOutputTokens: 256 }\n`);
  return { api, root, posts, async close() {
    http.closeAllConnections(); await new Promise<void>(resolve => http.close(() => resolve()));
    await rm(root, { recursive: true, force: true });
  } };
}

test("E B15 installed SDK all Cron controls reach native manager and actual Gateway cancellation", { timeout: 45000 }, async () => {
  const f = await fixture("E-installed-cron-");
  const automation = createProjectAutomationBundle({ config: { cron: defaultCronConfig() }, pilotHome: f.root });
  const local = createLocalGateway({ projectRoot: f.root, pilotHome: f.root, env: { PILOT_HOME: f.root }, permissionMode: "bypassPermissions",
    ...automation.getInitialGatewayOptions(), sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, sdk: any;
  try {
    await local.ready;
    automation.attach({ agentGateway: local.gateway, isProjectBusy: local.isProjectBusy, updateSubsystems: local.updateSubsystems });
    await automation.start();
    server = await startGatewayServer({ gateway: local.gateway, port: 0, token: "installed-cron" });
    sdk = f.api.createPilotDeckClient({ gatewayUrl: server.wsUrl, authToken: server.token, projectKey: f.root });
    const task = await sdk.cron.create({ projectKey: f.root, sessionId: "origin", channelKey: "web", message: "original cron", schedule: { type: "delay", amount: 30, unit: "minute" } });
    assert.equal(task.originSessionKey, "origin"); assert.equal(task.originChannelKey, "web");
    assert.equal(task.projectKey, f.root); assert.equal(task.revision, 0);
    const schedule = { type: "once", runAt: new Date(Date.now() + 3600000).toISOString() };
    const updated = await sdk.cron.update({ taskId: task.taskId, projectKey: f.root, expectedRevision: 0, message: "updated cron", schedule });
    assert.equal(updated.updated, true); assert.equal(updated.task.taskId, task.taskId); assert.equal(updated.task.revision, 1);
    assert.equal(updated.task.message, "updated cron"); assert.deepEqual(updated.task.schedule, schedule);
    assert.deepEqual(await sdk.cron.update({ taskId: task.taskId, projectKey: f.root, expectedRevision: 0, message: "stale", schedule }), { updated: false, reason: "conflict" });
    assert.equal((await sdk.cron.list({ projectKey: f.root })).tasks.length, 1);
    assert.deepEqual(await sdk.cron.runNow({ taskId: "missing", projectKey: f.root }), { started: false, reason: "not_found" });
    assert.equal((await sdk.cron.stop({ taskId: "missing", projectKey: f.root })).stopped, false);
    for (const action of ["stop", "delete-stop", "delete-continue"] as const) {
      const before = f.posts.length;
      const immediate = await sdk.cron.runNow({ taskId: task.taskId, projectKey: f.root });
      assert.equal(immediate.started, true); assert.notEqual(immediate.taskId, task.taskId);
      await until(() => f.posts.length, value => value === before + 1, "actual native model admission");
      const active = await until(async () => (await sdk.cron.list({ projectKey: f.root })).tasks.find((value: any) => value.taskId === immediate.taskId), value => value?.status === "running", "running Cron task");
      assert.ok(active.lastRunId);
      const result = action === "stop" ? await sdk.cron.stop({ taskId: active.taskId, projectKey: f.root })
        : await sdk.cron.delete({ taskId: active.taskId, projectKey: f.root, stopRunning: action === "delete-stop" });
      if (action === "delete-continue") {
        assert.equal(result.deleted, true); assert.equal(result.stoppedRunId, undefined);
        // Deleting the owned session also drains the actual Gateway receiver.
      } else if (action === "stop") {
        assert.equal(result.stopped, true); assert.equal(result.taskId, active.taskId);
        assert.equal(result.runId, active.lastRunId); assert.equal(result.deletedOneTimeTask, true);
      } else {
        assert.equal(result.deleted, false); assert.equal(result.stoppedRunId, active.lastRunId);
      }
      await until(() => f.posts[before].closed, Boolean, "cancelled model HTTP connection closed");
      const snapshot = await until(async () => await sdk.cron.list({ projectKey: f.root, includeHistory: true }), value => value.recentRuns?.some((run: any) => run.runId === active.lastRunId), "original Cron terminal record");
      const runs = snapshot.recentRuns.filter((run: any) => run.runId === active.lastRunId);
      assert.equal(runs.length, 1); assert.equal(runs[0].outcome, action === "delete-continue" ? "aborted" : "stopped");
      assert.equal(snapshot.tasks.some((value: any) => value.taskId === active.taskId), false);
      assert.equal((await sdk.cron.delete({ taskId: active.taskId, projectKey: f.root, stopRunning: true })).deleted, false);
      assert.equal(f.posts.length, before + 1);
    }
    assert.deepEqual(await sdk.cron.delete({ taskId: task.taskId, projectKey: f.root, stopRunning: false }), { deleted: true });
    assert.equal((await sdk.cron.list({ projectKey: f.root })).tasks.length, 0);
    console.log(JSON.stringify({ installedConsumer: process.env.E_F234_CONSUMER, methods: ["create", "list", "update", "delete", "stop", "runNow"], actualNativePosts: f.posts.length, closedConnections: f.posts.filter(value => value.closed).length }));
  } finally { await sdk?.close(); await server?.close(); await automation.stop(); await local.dispose(); await f.close(); }
});

test("E B16 installed AlwaysOn rerun abort reaches the exact actual Gateway receiver and settles", { timeout: 30000 }, async () => {
  const f = await fixture("E-installed-always-");
  const installed = process.env.E_AUTOMATION_INSTALLED_PRODUCTION === "1";
  const production = async (path: string) => await import(pathToFileURL(join(process.env.E_F234_CONSUMER!, "node_modules/@pilotdeck/protocols/dist/src", path)).href);
  const makeGateway = installed ? (await production("cli/createLocalGateway.js")).createLocalGateway : createLocalGateway;
  const makeRuntime = installed ? (await production("always-on/runtime/AlwaysOnRuntime.js")).createAlwaysOnRuntime : createAlwaysOnRuntime;
  const makeStorage = installed ? (await production("always-on/runtime/AlwaysOnProjectStorageProvider.js")).createNativeAlwaysOnProjectStorageProvider : createNativeAlwaysOnProjectStorageProvider;
  const Overrides = installed ? (await production("always-on/runtime/SessionConfigOverrides.js")).SessionConfigOverrides : SessionConfigOverrides;
  const makeServer = installed ? (await production("gateway/server/GatewayServer.js")).startGatewayServer : startGatewayServer;
  const sessionOverrides = new Overrides();
  const storage = makeStorage().create({ pilotHome: f.root, projectKey: f.root });
  const workspace = join(storage.paths.snapshotsDir, "existing"); await mkdir(workspace, { recursive: true });
  const now = new Date();
  await storage.cycleStore.create({ runId: "initial", projectKey: f.root, strategy: "snapshot-copy", cwd: workspace, metadata: {} }, "initial", "cycle", now);
  await storage.stateStore.setActiveWorkCycleId("cycle", now);
  const planFilePath = await storage.planStore.writePlanMarkdown("plan", "# original plan\nInspect the workspace.");
  await storage.planStore.upsert({ id: "plan", title: "plan", createdAt: now.toISOString(), status: "ready", summary: "plan", rationale: "fixture", dedupeKey: "plan", sourceRunId: "initial", planFilePath });
  const runtime = makeRuntime({ config: defaultAlwaysOnConfig(), pilotHome: f.root, projectKey: f.root, uuid: () => "actual-rerun", sessionOverrides, skipToolCreation: true });
  const local = makeGateway({ projectRoot: f.root, pilotHome: f.root, env: { PILOT_HOME: f.root }, permissionMode: "bypassPermissions", sessionOverrides,
    sessionTitleProviderFactory: () => ({ providerId: "none", generate: async () => null }) });
  const sessionKey = DiscoveryFire.deriveExecutionSessionKey(f.root, "actual-rerun");
  let server: Awaited<ReturnType<typeof startGatewayServer>> | undefined, sdk: any, running: Promise<any> | undefined;
  try {
    await local.ready; runtime.bindAgentGateway(local.gateway);
    local.updateSubsystems({ extraTools: [], sessionOverrides, alwaysOnControl: runtime });
    server = await makeServer({ gateway: local.gateway, port: 0, token: "installed-always" });
    sdk = f.api.createPilotDeckClient({ gatewayUrl: server!.wsUrl, authToken: server!.token, projectKey: f.root });
    let settled = false;
    running = sdk.alwaysOn.rerunPlan({ projectKey: f.root, planId: "plan" }).then((value: unknown) => { settled = true; return value; });
    await until(() => f.posts.length, value => value === 1, "actual AlwaysOn Gateway model admission");
    const aborted = await sdk.alwaysOn.abort({ projectKey: f.root, sessionId: sessionKey, reason: "operator" });
    assert.equal(aborted.aborted, true);
    await until(() => f.posts[0].closed && settled, Boolean, "AlwaysOn abort must close actual model connection and settle rerun", 1500);
    const result = await running; assert.equal(result.runId, "actual-rerun"); assert.ok(result.error);
    assert.equal(sessionOverrides.get(sessionKey), undefined);
    const history = await readAgentProjectSessionPersistence({ projectRoot: f.root, pilotHome: f.root, sessionId: sessionKey });
    assert.equal(history.entries.filter(value => value.type === "model_invocation_settled").length, 1);
    assert.equal(f.posts.length, 1);
    console.log(JSON.stringify({ entry: "installed alwaysOn rerunPlan/abort -> native Runtime/DiscoveryFire -> actual Gateway/native HTTP", installedProduction: installed, consumer: process.env.E_F234_CONSUMER, result, aborted, modelConnectionClosed: f.posts[0].closed }));
  } finally {
    await local.gateway.abortTurn({ sessionKey, runId: "actual-rerun.execute", reason: "test-cleanup" });
    await running?.catch(() => undefined); await sdk?.close(); await server?.close(); await runtime.stop(); await local.dispose(); await f.close();
  }
});
