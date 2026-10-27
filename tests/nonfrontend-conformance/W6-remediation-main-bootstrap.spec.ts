import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { PilotDeckServerBootstrapBundle } from "../../src/cli/PilotDeckServerBootstrapBundle.js";

test("actual main bootstrap drains admitted reload before original automation rollback", async () => {
  const events: string[] = []; let listener: (event: unknown) => void;
  let release: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const primary = new Error("original server startup");
  const process = Object.assign(new EventEmitter(), { argv: [], env: { PILOTDECK_KM_MANAGED_BY_WEB: "1" }, cwd: () => "/controlled-project" });
  const source = ts.transpileModule(readFileSync("src/cli/pilotdeck.ts", "utf8"), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText.replace(/^import .*?;\n/gms, "").replace("await installGlobalProxy();", "")
    .replace(/main\(\)\.catch\([\s\S]*$/, "");
  const config = { model: {}, agent: {}, modules: {} };
  const main = runInNewContext(`${source}\n;main`, {
    process, resolve: (value: unknown) => value, console: { log() {}, error() {}, warn() {} }, logCaughtError() {}, AbortController,
    loadPilotConfig: () => ({ config }), resolvePilotHome: () => "/controlled-home",
    createTelemetryCollector: () => ({ async shutdown() { events.push("telemetry"); } }),
    RuntimeEntityStore: class {}, RuntimeObservation: class {},
    createProjectSessionDataPlane: () => ({}), createProjectSessionTranscriptReader: () => ({}),
    ProjectAutomationBundle: class {
      getInitialGatewayOptions() { return {}; } attach() {} async start() {}
      async stop() { events.push("automation-stop"); }
      async reload() { events.push("reload-start"); await gate; events.push("reload-end"); return {}; }
    },
    createLocalGateway: () => ({ gateway: {}, ready: Promise.resolve(), bindServer() {}, getPublicApprovals: () => ({}),
      configStore: { subscribe(callback: typeof listener) { listener = callback; return () => { events.push("unsubscribe"); }; } },
      async dispose() { events.push("gateway"); } }),
    PilotDeckServerBootstrapBundle,
    ChannelAdapterBundle: class { async createStartupAdapters() {
      listener({ changedPaths: ["cron.enabled"], nextSnapshot: { config } });
      await Promise.resolve(); return {};
    } },
    startPilotDeckServer: async () => { throw primary; },
  });
  const running = main(["server"]); running.catch(() => {});
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(events, ["reload-start", "unsubscribe"], "actual bootstrap may not stop automation while its reload is admitted");
  release!(); await assert.rejects(running, error => error === primary);
  assert.deepEqual(events, ["reload-start", "unsubscribe", "reload-end", "automation-stop", "gateway", "telemetry"]);
});
