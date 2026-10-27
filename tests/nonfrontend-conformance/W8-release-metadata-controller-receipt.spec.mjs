import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const releaseSource = readFileSync(new URL("../../ui/server/services/releaseService.js", import.meta.url), "utf8");
const releaseAst = ts.createSourceFile("releaseService.js", releaseSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const releaseBody = releaseAst.statements.filter((node) => !ts.isImportDeclaration(node))
  .map((node) => node.getText(releaseAst).replace(/^export /, "")).join("\n");
const updateSource = readFileSync(new URL("../../apps/desktop/src/updates.ts", import.meta.url), "utf8");
const updateAst = ts.createSourceFile("updates.ts", updateSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
const updateBody = updateAst.statements.filter((node) => !ts.isImportDeclaration(node))
  .map((node) => node.getText(updateAst).replace(/^export /, "")).join("\n");
const updateCompiled = ts.transpileModule(updateBody, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;

function releaseFixture() {
  return vm.runInNewContext(`${releaseBody}\n({ getLatestRelease, releaseVersion });`, {
    logUiServerCatch() {},
    AbortSignal: { timeout: () => new AbortController().signal },
  });
}

function asset(name, platform, arch, size = 42) {
  return { name, platform, arch, size, sha256: "a".repeat(64), sha512: `${"A".repeat(86)}==` };
}

function manifest() {
  return {
    schemaVersion: 1,
    tag: "v2026.09.07-r10",
    sourceSha: "a".repeat(40),
    repository: "OpenBMB/PilotDeck",
    version: "2026.907.9",
    date: "2026-09-07",
    assets: [
      asset("PilotDeck-mac-arm64.zip", "darwin", "arm64"),
      asset("latest-arm64-mac.yml", "darwin", "arm64"),
      asset("PilotDeck-linux-arm64.deb", "linux", "arm64", 43),
      asset("latest-linux-arm64.yml", "linux", "arm64"),
      asset("PilotDeck-linux-x64.rpm", "linux", "x64", 44),
      asset("latest-rpm-linux.yml", "linux", "x64"),
      asset("PilotDeck-win-x64-setup.exe", "win32", "x64", 45),
      asset("latest-x64.yml", "win32", "x64"),
    ],
  };
}

function updateFixture() {
  const calls = { feed: [], install: 0, prepare: 0 };
  const release = {
    version: "2.0.0",
    tagName: "v2026.09.07-r10",
    assets: [asset("PilotDeck-linux-arm64.deb", "linux", "arm64"), asset("latest-linux-arm64.yml", "linux", "arm64")],
  };
  const updater = Object.assign(new EventEmitter(), {
    autoDownload: true,
    autoInstallOnAppQuit: true,
    autoRunAppAfterInstall: true,
    allowPrerelease: true,
    allowDowngrade: true,
    disableDifferentialDownload: false,
    setFeedURL(value) { calls.feed.push(value); },
    async checkForUpdates() {
      return { isUpdateAvailable: true, updateInfo: {
        version: release.version,
        files: [{ url: release.assets[0].name, size: release.assets[0].size, sha512: release.assets[0].sha512 }],
      }, cancellationToken: { cancel() {} } };
    },
    async downloadUpdate() { return ["/controlled-payload"]; },
    quitAndInstall() { calls.install += 1; },
  });
  const create = vm.runInNewContext(`${updateCompiled}\ncreateUpdateController;`, {
    Error, Promise, Date, Set,
    logDesktopCatch() {},
  });
  const controller = create({
    updater,
    repository: "OpenBMB/PilotDeck",
    platform: "linux",
    arch: "arm64",
    version: "1.0.0",
    packaged: true,
    latestRelease: async () => release,
    compareVersions: () => -1,
    verifyFile: async () => {},
    prepareToInstall: async () => { calls.prepare += 1; },
    recoverRuntime: async () => {},
  });
  return { controller, updater, calls };
}

test("W8 release metadata and updater controller preserve the selected platform/feed contract", async () => {
  const release = releaseFixture();
  const data = manifest();
  const result = await release.getLatestRelease({
    repository: "https://github.com/OpenBMB/PilotDeck.git",
    fetchImpl: async () => ({ ok: true, json: async () => data }),
  });
  assert.equal(result.tagName, data.tag);
  assert.equal(result.assets[0].downloadUrl, "https://github.com/OpenBMB/PilotDeck/releases/download/v2026.09.07-r10/PilotDeck-mac-arm64.zip");
  assert.equal(release.releaseVersion(data.tag), data.version);

  const { selectUpdateAssets, validateUpdateInfo } = vm.runInNewContext(`${updateCompiled}\n({ selectUpdateAssets, validateUpdateInfo });`, {
    Error, Promise, Date, Set,
  });
  const selected = selectUpdateAssets(result, "darwin", "arm64");
  assert.equal(selected.asset.name, "PilotDeck-mac-arm64.zip");
  assert.equal(selected.feed, "latest-arm64-mac.yml");
  assert.equal(selectUpdateAssets(result, "linux", "arm64", "deb").feed, "latest-linux-arm64.yml");
  assert.equal(selectUpdateAssets(result, "linux", "x64", "rpm").feed, "latest-rpm-linux.yml");
  assert.equal(selectUpdateAssets(result, "win32", "x64").feed, "latest-x64.yml");
  assert.equal(selectUpdateAssets(result, "linux", "x64", "pkg"), null);
  const linux = { ...result, assets: data.assets };
  assert.equal(validateUpdateInfo({ version: data.version, files: [{ url: "PilotDeck-linux-arm64.deb", size: 43, sha512: data.assets[2].sha512 }] }, linux, "linux", "arm64").name, "PilotDeck-linux-arm64.deb");

  const f = updateFixture();
  f.controller.start();
  await f.controller.wait();
  assert.equal(f.updater.autoDownload, false);
  assert.equal(f.updater.autoInstallOnAppQuit, false);
  assert.equal(f.updater.allowPrerelease, false);
  assert.equal(f.updater.allowDowngrade, false);
  assert.equal(f.updater.disableDifferentialDownload, true);
  assert.equal(JSON.stringify(f.calls.feed), JSON.stringify([{ provider: "generic", url: "https://github.com/OpenBMB/PilotDeck/releases/download/v2026.09.07-r10/", channel: "latest", useMultipleRangeRequest: false }]));
  assert.equal(f.calls.prepare, 1);
  assert.equal(f.calls.install, 1);
});
