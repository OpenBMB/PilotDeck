import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { RuntimeObservation, type RuntimeRecord } from "../../src/agent/runtime/observation/RuntimeObservation.js";
import { logCatch } from "../../src/tool/catchLogging.js";
import { logDesktopCatch } from "../../apps/desktop/src/catchLogging.js";
import { LspError } from "../../src/lsp/protocol/errors.js";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root), "utf8");
function ast(path: string) { return ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true); }
function find(path: string, match: (node: ts.Node, source: ts.SourceFile) => boolean) {
  const source = ast(path);
  let result: ts.Node | undefined;
  function visit(node: ts.Node) { if (match(node, source)) result = node; ts.forEachChild(node, visit); }
  visit(source);
  assert.ok(result, path);
  return { node: result, source };
}
function js(code: string) {
  return ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
}

test("desktop file diagnostics retain their sink and cannot replace the owner failure", () => {
  const lines: string[] = [];
  const original = Object.assign(new Error("private-path"), { code: "EACCES" });
  logDesktopCatch("warn", "main.gatewayOperation", original, line => lines.push(line));
  assert.equal(lines.length, 1);
  assert.match(lines[0], /main.gatewayOperation/);
  assert.match(lines[0], /EACCES/);
  assert.doesNotMatch(lines[0], /private-path/);
  assert.doesNotThrow(() => logDesktopCatch("warn", "main.gatewayOperation", original, () => { throw original; }));
});

test("preferred port failure logs and keeps the fallback port resolution", async () => {
  const { node, source } = find("apps/desktop/src/main.ts", n => ts.isCallExpression(n)
    && n.expression.getText() === "server.once" && n.getText().includes('"main.findFreePort.preferred"'));
  assert.ok(ts.isCallExpression(node));
  for (const code of ["EADDRINUSE", "EACCES"]) {
    const records: unknown[][] = [];
    let fallback: number | undefined;
    let resolved: unknown;
    const callback = vm.runInNewContext(js(`const callback = ${node.arguments[1].getText(source)}; callback;`), {
      logDesktopCatch: (...args: unknown[]) => records.push(args), Math,
      findFreePort: async (port: number) => { fallback = port; return port; },
      resolve: (port: number) => { resolved = port; }, reject: assert.fail,
    }) as (error: Error) => void;
    const original = Object.assign(new Error("private-port"), { code });
    callback(original);
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(fallback! >= 20000 && fallback! < 60000);
    assert.equal(resolved, fallback);
    assert.deepEqual(records[0], [code === "EADDRINUSE" ? "debug" : "warn", "main.findFreePort.preferred", original]);
  }
});

test("ToolRuntime catch diagnostics preserve the actual observation operation", () => {
  const source = ast("src/tool/execution/ToolRuntime.ts");
  const calls: ts.CallExpression[] = [];
  function visit(n: ts.Node) {
    if (ts.isCallExpression(n) && n.expression.getText(source) === "logCatch" && n.arguments[3]?.getText(source).includes("toolCallId: call.id")) calls.push(n);
    ts.forEachChild(n, visit);
  }
  visit(source);
  assert.equal(calls.length, 4);
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ operationId: "actual-operation" }, { emit: r => records.push(r) });
  for (const call of calls) observation.run(() => vm.runInNewContext(js(call.getText(source)), {
    logCatch, error: new Error("private-error"), auditError: new Error("private-audit"),
    context: { sessionId: "s", turnId: "t" }, call: { id: "tool-call" }, tool: { name: "bash" },
  }));
  assert.equal(records.length, 4);
  for (const record of records) {
    assert.equal(record.correlation.operationId, "actual-operation");
    assert.equal((record.data.fields as Record<string, unknown>).toolCallId, "tool-call");
  }
});

test("LSP response error logs its original request and rejects the same mapped error", () => {
  const { node, source } = find("src/lsp/provider/NodeStdioLspProvider.ts", n => ts.isMethodDeclaration(n) && n.name.getText() === "handleMessage");
  assert.ok(ts.isMethodDeclaration(node) && node.body);
  const records: RuntimeRecord[] = [];
  const observation = new RuntimeObservation({ operationId: "original-lsp-operation" }, { emit: r => records.push(r) });
  let rejected: unknown;
  const pending = new Map([[7, { reject(error: unknown) { rejected = error; }, resolve: assert.fail }]]);
  const handle = vm.runInNewContext(js(`(function(message) ${node.body.getText(source)})`), { logCatch, LspError }) as (this: object, message: object) => void;
  observation.run(() => handle.call({ pending }, { id: 7, error: { message: "private-server-detail" } }));
  assert.equal(pending.size, 0);
  assert.ok(rejected instanceof LspError);
  assert.match(rejected.message, /private-server-detail/);
  assert.equal(records.length, 1);
  assert.equal(records[0].correlation.operationId, "original-lsp-operation");
  assert.equal((records[0].data.fields as Record<string, unknown>).requestId, 7);
  assert.doesNotMatch(JSON.stringify(records), /private-server-detail/);
});

test("listen startup errors log once and reject with the identical error; success removes its listener", async () => {
  for (const path of ["src/tool/builtin/executeCode.ts", "src/sandbox/egress/SessionEgressProxy.ts"]) {
    const { node, source } = find(path, n => ts.isNewExpression(n) && n.expression.getText() === "Promise"
      && n.getText().includes('server.once("error", onError)'));
    const code = node.getText(source);
    const original = Object.assign(new Error("private-path"), { code: "EADDRINUSE" });
    const records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({ sessionId: "s", operationId: "original-op" }, { emit: r => records.push(r) });
    for (const fail of [true, false]) {
      const server = Object.assign(new EventEmitter(), {
        listen(this: EventEmitter, ...args: unknown[]) {
          if (fail) queueMicrotask(() => this.emit("error", original));
          else queueMicrotask(() => (args.at(-1) as () => void)());
        },
      });
      const context = vm.createContext({ server, logCatch, listenPath: "/unused", transport: { kind: "uds", socketPath: "/unused" } });
      const run = () => vm.runInContext(js(code), context) as Promise<unknown>;
      if (fail) await observation.run(() => assert.rejects(run(), e => e === original));
      else { await run(); assert.equal(server.listenerCount("error"), 0); }
    }
    assert.equal(records.length, 1);
    assert.equal(records[0].data.level, "warn");
    assert.equal(records[0].correlation.operationId, "original-op");
    assert.doesNotMatch(JSON.stringify(records), /private-path/);
  }
});

test("taskkill startup rejection logs even when the original fallback kill succeeds", () => {
  const { node, source } = find("src/tool/execution-world/DetachedShellPort.ts", n => ts.isCallExpression(n)
    && n.expression.getText() === "killer.once");
  assert.ok(ts.isCallExpression(node));
  const records: unknown[][] = [];
  let killed = 0;
  const callback = vm.runInNewContext(js(`const callback = ${node.arguments[1].getText(source)}; callback;`), {
    logCatch: (...args: unknown[]) => records.push(args), child: { kill(signal: string) { assert.equal(signal, "SIGTERM"); killed++; } }, signal: "SIGTERM",
  }) as (error: Error) => void;
  const original = new Error("private-taskkill");
  callback(original);
  assert.equal(killed, 1);
  assert.equal(records.length, 1);
  assert.equal(records[0][2], original);
});

test("superseded Gateway failure logs debug before its original early return", () => {
  const { node, source } = find("apps/desktop/src/main.ts", n => ts.isIfStatement(n)
    && n.thenStatement.getText().includes('"main.launchGateway.superseded"'));
  const records: unknown[][] = [];
  const run = vm.runInNewContext(js(`(function(gateway, error) { ${node.getText(source)} throw new Error("unexpected continuation"); })`), {
    logDesktopCatch: (...args: unknown[]) => records.push(args),
  }) as (this: object, gateway: object, error: Error) => void;
  const original = new Error("private-gateway");
  assert.equal(run.call({ gatewayProcess: {} }, {}, original), undefined);
  assert.deepEqual(records[0], ["debug", "main.launchGateway.superseded", original]);
});

test("development update probe stays unavailable and logs debug without calling the release provider", async () => {
  const source = read("apps/desktop/src/updates.ts");
  const module = { exports: {} as { createUpdateController: (options: unknown) => { check(): Promise<{ reason: string }> } } };
  const records: unknown[][] = [];
  const require = createRequire(import.meta.url);
  new Function("module", "exports", "require", js(source))(module, module.exports, (id: string) => {
    if (id.startsWith("node:")) return require(id);
    if (id.includes("catchLogging")) return { logDesktopCatch: (...args: unknown[]) => records.push(args) };
    if (id.includes("updateDownload")) return {};
    throw new Error(`Unexpected dependency: ${id}`);
  });
  let calls = 0;
  const controller = module.exports.createUpdateController({ updater: new EventEmitter(), packaged: false,
    version: "1", platform: "darwin", arch: "arm64", latestRelease: async () => { calls++; }, compareVersions: () => 0 });
  assert.equal((await controller.check()).reason, "development");
  assert.equal(calls, 0);
  assert.equal(records.length, 1);
  assert.equal(records[0][0], "debug");
});

test("cgroup idempotent missing branches retain returns and lower only ENOENT", async () => {
  const source = ast("src/sandbox/nsjail/NsjailCgroupLease.ts");
  const catches: ts.CatchClause[] = [];
  const visit = (n: ts.Node) => { if (ts.isCatchClause(n) && /catch40|catch57|catch61/.test(n.getText(source))) catches.push(n); ts.forEachChild(n, visit); };
  visit(source);
  assert.equal(catches.length, 3);
  for (const handler of catches) {
    const records: RuntimeRecord[] = [];
    const observation = new RuntimeObservation({}, { emit: r => records.push(r) });
    const invoke = vm.runInNewContext(js(`(async function(error) ${handler.block.getText(source)})`), { logCatch, attempt: 50 }) as (e: Error) => Promise<void>;
    await observation.run(() => invoke(Object.assign(new Error("private-path"), { code: "ENOENT" })));
    const error = Object.assign(new Error("private-path"), { code: "EACCES" });
    await observation.run(() => assert.rejects(invoke(error), e => e === error));
    assert.deepEqual(records.map(r => r.data.level), ["debug", "warn"]);
  }
});
