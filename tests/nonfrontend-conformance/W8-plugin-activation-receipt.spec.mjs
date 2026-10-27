import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

function fixture({ enabled = false, startError = new Error("selected plugin runtime unavailable"), install, startPluginServer, configStore } = {}) {
  const handlers = new Map();
  const store = configStore ?? { value: { fixture: { enabled } } };
  let configWrites = 0;
  const writes = [];
  let tail = Promise.resolve();
  const source = readFileSync("ui/server/routes/plugins.js", "utf8")
    .replace(/^import .*?;\n/gms, "")
    .replace("export default router;", ";router;");
  const router = {
    get() {},
    put(path, handler) { handlers.set(`PUT ${path}`, handler); },
    post(path, handler) { handlers.set(`POST ${path}`, handler); },
    delete() {},
    all() {},
  };
  runInNewContext(source, {
    express: { Router: () => router },
    path: { join: (...parts) => parts.join("/") },
    http: {},
    mime: { lookup: () => "application/octet-stream" },
    fs: { statSync() {}, createReadStream() { return { on() { return this; }, pipe() {} }; } },
    console: { error() {}, warn() {}, log() {} },
    logUiServerCatch() {},
    withPluginRuntimeOperation(_name, operation) {
      const pending = tail.then(operation);
      tail = pending.catch(() => {});
      return pending;
    },
    getPluginRuntimeOwnership: () => ({ state: 'active', local: true }),
    markPluginRuntimeUnknown: ({ error }) => error.message,
    scanPlugins: () => [{ name: "fixture", server: "server.mjs", enabled }],
    getPluginsConfig: () => ({ ...store.value }),
    updatePluginsConfig(update) {
      const next = update({ ...store.value });
      store.value = next;
      configWrites++;
      return next;
    },
    getPluginsDir: () => "/tmp/plugins",
    getPluginDir: () => "/tmp/plugins/fixture",
    resolvePluginAssetPath: () => null,
    installPluginFromGit: install ?? (async () => ({ name: "fixture", server: "server.mjs" })),
    updatePluginFromGit: async () => ({ name: "fixture", server: "server.mjs" }),
    uninstallPlugin: async () => {},
    startPluginServer: startPluginServer ?? (async () => { throw startError; }),
    stopPluginServer: async () => {},
    getPluginPort: () => null,
    isPluginRunning: () => false,
    Buffer,
  });
  const request = (body = {}) => ({ params: { name: "fixture" }, body });
  const response = () => ({
    statusCode: 200,
    status(code) { this.statusCode = code; return this; },
    json(body) { writes.push({ status: this.statusCode, body }); return body; },
  });
  return { handlers, request, response, writes, get config() { return store.value; }, get configWrites() { return configWrites; } };
}

test("W8 plugin enable does not persist enabled when current-runtime activation fails", async () => {
  const f = fixture({ enabled: false });
  await f.handlers.get("PUT /:name/enable")(f.request({ enabled: true }), f.response());
  assert.equal(f.config.fixture.enabled, false);
  assert.equal(f.configWrites, 0);
  assert.equal(f.writes[0].status, 503);
  assert.equal(JSON.stringify(f.writes[0].body.activation), JSON.stringify({
    status: "deferred",
    restartRequired: true,
    deferredUntil: "next-runtime",
    reason: "selected plugin runtime unavailable",
  }));
});

test("late failed activation in one route instance cannot undo another instance's success", async () => {
  const configStore = { value: { fixture: { enabled: false } } };
  let started, release;
  const starting = new Promise(resolve => { started = resolve; });
  const pending = new Promise(resolve => { release = resolve; });
  const first = fixture({ configStore, startPluginServer: async () => {
    started();
    await pending;
    throw new Error('first instance failed');
  } });
  const second = fixture({ configStore, startPluginServer: async () => {} });
  const failed = first.handlers.get('PUT /:name/enable')(first.request({ enabled: true }), first.response());
  await starting;
  await second.handlers.get('PUT /:name/enable')(second.request({ enabled: true }), second.response());
  release();
  await failed;
  assert.equal(configStore.value.fixture.enabled, true);
  assert.equal(first.configWrites, 0);
  assert.equal(first.writes[0].status, 503);
  assert.equal(first.writes[0].body.enabled, true);
  assert.equal(second.configWrites, 1);
});

test("W8 plugin install keeps publication while reporting deferred activation", async () => {
  const f = fixture({ install: async () => ({ name: "fixture", server: "server.mjs" }) });
  await f.handlers.get("POST /install")(f.request({ url: "https://example.invalid/plugin.git" }), f.response());
  assert.equal(f.writes[0].status, 202);
  assert.equal(f.writes[0].body.success, true);
  assert.equal(f.writes[0].body.plugin.name, "fixture");
  assert.equal(f.writes[0].body.activation.status, "deferred");
  assert.equal(f.writes[0].body.activation.deferredUntil, "next-runtime");
});

test("W8 plugin enable serializes activation and rollback per plugin", async () => {
  let calls = 0;
  let firstStarted;
  const started = new Promise(resolve => { firstStarted = resolve; });
  let releaseFirst;
  const firstRelease = new Promise(resolve => { releaseFirst = resolve; });
  const f = fixture({
    startPluginServer: async () => {
      calls += 1;
      if (calls === 1) {
        firstStarted();
        await firstRelease;
        throw new Error("first activation failed");
      }
    },
  });
  const first = f.handlers.get("PUT /:name/enable")(f.request({ enabled: true }), f.response());
  await started;
  const second = f.handlers.get("PUT /:name/enable")(f.request({ enabled: true }), f.response());
  await Promise.resolve();
  assert.equal(calls, 1);
  releaseFirst();
  await Promise.all([first, second]);
  assert.equal(calls, 2);
  assert.equal(f.config.fixture.enabled, true);
  assert.equal(f.writes[0].status, 503);
  assert.equal(f.writes[1].status, 200);
});
