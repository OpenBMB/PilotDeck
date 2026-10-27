import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../apps/desktop/src/updates.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("updates.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const body = ast.statements.filter((node) => !ts.isImportDeclaration(node))
  .map((node) => node.getText(ast).replace(/^export /, "")).join("\n");
const compiled = ts.transpileModule(body, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

function fixture() {
  const preparation = deferred();
  const recovery = deferred();
  const calls = { install: 0, prepare: 0, recover: 0, verify: 0 };
  const asset = { name: "PilotDeck-linux-arm64.deb", platform: "linux", arch: "arm64", size: 42,
    sha256: "a".repeat(64), sha512: `${"A".repeat(86)}==` };
  const release = { version: "2.0.0", tagName: "v2", assets: [asset, { ...asset, name: "latest-linux-arm64.yml" }] };
  const updater = Object.assign(new EventEmitter(), {
    setFeedURL() {},
    async checkForUpdates() { return { isUpdateAvailable: true, updateInfo: {
      version: release.version, files: [{ url: asset.name, size: asset.size, sha512: asset.sha512 }],
    }, cancellationToken: { cancel() {} } }; },
    async downloadUpdate() { return ["/controlled-payload"]; },
    quitAndInstall() { calls.install += 1; },
  });
  const create = vm.runInNewContext(`${compiled}\ncreateUpdateController;`, {
    Error, Promise, Date, Set,
    logDesktopCatch() {},
  });
  const controller = create({
    updater,
    repository: "controlled/fixture",
    platform: "linux",
    arch: "arm64",
    version: "1.0.0",
    packaged: true,
    latestRelease: async () => release,
    compareVersions: () => -1,
    verifyFile: async () => { calls.verify += 1; },
    prepareToInstall: () => { calls.prepare += 1; return preparation.promise; },
    recoverRuntime: () => { calls.recover += 1; return recovery.promise; },
  });
  return { controller, updater, calls, preparation, recovery };
}

test("W8 desktop updater has one install owner and one recovery path", async () => {
  const f = fixture();
  f.controller.start();
  while (f.calls.prepare === 0) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.calls.verify, 1);
  assert.equal(f.calls.install, 0);
  f.updater.emit("error", new Error("native install failed"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(f.calls.recover, 1);
  f.preparation.resolve();
  f.recovery.resolve();
  await f.controller.wait();
  assert.equal(f.calls.install, 0);
  assert.equal(f.controller.status().state, "failed");
  f.controller.start();
  assert.equal(f.calls.install, 0, "failed installation must not be retried by a second start");
});
