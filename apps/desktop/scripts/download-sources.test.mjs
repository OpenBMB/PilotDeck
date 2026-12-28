import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  isChinaMirrorPreset,
  joinUrl,
  resolveDownloadSource,
} from "./download-sources.mjs";
import {
  buildPlaywrightBrowserPlan,
  installMirroredPlaywrightBrowsers,
  resolvePlaywrightBrowserSet,
  resolvePlaywrightInstallMode,
  resolvePlaywrightMirrorMode,
} from "./download-playwright-browsers.mjs";
import { installBrowserArchives, officialInstallEnv } from "../../../src/extension/plugins/builtin/browser-use/scripts/playwright-archives.mjs";

const fakeBrowsersJson = {
  browsers: [
    {
      name: "chromium",
      revision: "1224",
      browserVersion: "149.0.7827.3",
    },
    {
      name: "chromium-headless-shell",
      revision: "1224",
      browserVersion: "149.0.7827.3",
    },
    {
      name: "ffmpeg",
      revision: "1011",
    },
  ],
};

test("joinUrl trims duplicate separators", () => {
  assert.equal(joinUrl("https://example.test/root/", "/a/", "b.zip"), "https://example.test/root/a/b.zip");
});

test("resolveDownloadSource prefers archive over explicit URL and base URL", () => {
  const source = resolveDownloadSource({
    env: {
      PILOTDECK_DESKTOP_DOWNLOAD_MIRROR: "china",
      ARCHIVE: "/cache/pkg.zip",
      URL: "https://example.test/pkg.zip",
      BASE: "https://mirror.test",
    },
    archiveEnv: "ARCHIVE",
    urlEnv: "URL",
    baseEnv: "BASE",
    chinaBaseUrl: "https://china.test",
    officialBaseUrl: "https://official.test",
    relativePath: "v1/pkg.zip",
  });

  assert.equal(source.type, "archive");
  assert.equal(source.path, resolve("/cache/pkg.zip"));
  assert.equal(source.source, "ARCHIVE");
});

test("resolveDownloadSource falls back to china preset base", () => {
  const source = resolveDownloadSource({
    env: { PILOTDECK_DESKTOP_DOWNLOAD_MIRROR: "china" },
    archiveEnv: "ARCHIVE",
    urlEnv: "URL",
    baseEnv: "BASE",
    chinaBaseUrl: "https://china.test/downloads",
    officialBaseUrl: "https://official.test/downloads",
    relativePath: "v1/pkg.zip",
  });

  assert.equal(isChinaMirrorPreset({ PILOTDECK_DESKTOP_DOWNLOAD_MIRROR: "china" }), true);
  assert.equal(source.type, "url");
  assert.equal(source.url, "https://china.test/downloads/v1/pkg.zip");
  assert.equal(source.source, "china-preset");
});

test("resolveDownloadSource uses explicit base before preset", () => {
  const source = resolveDownloadSource({
    env: {
      PILOTDECK_DESKTOP_DOWNLOAD_MIRROR: "china",
      BASE: "https://internal.test/root/",
    },
    archiveEnv: "ARCHIVE",
    urlEnv: "URL",
    baseEnv: "BASE",
    chinaBaseUrl: "https://china.test",
    officialBaseUrl: "https://official.test",
    relativePath: "/v1/pkg.zip",
  });

  assert.equal(source.url, "https://internal.test/root/v1/pkg.zip");
  assert.equal(source.source, "BASE");
});

test("resolvePlaywrightMirrorMode follows explicit mirror and china preset", () => {
  assert.equal(resolvePlaywrightMirrorMode({}), "official");
  assert.equal(resolvePlaywrightMirrorMode({ PILOTDECK_DESKTOP_DOWNLOAD_MIRROR: "china" }), "npmmirror");
  assert.equal(resolvePlaywrightMirrorMode({ PILOTDECK_DESKTOP_PLAYWRIGHT_MIRROR: "npmmirror" }), "npmmirror");
  assert.equal(resolvePlaywrightMirrorMode({ PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR: "/cache" }), "npmmirror");
});

test("resolvePlaywrightBrowserSet defaults to browser-only and accepts full", () => {
  assert.equal(resolvePlaywrightBrowserSet({}), "browser-only");
  assert.equal(resolvePlaywrightBrowserSet({ PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "minimal" }), "browser-only");
  assert.equal(resolvePlaywrightBrowserSet({ PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "browser" }), "browser-only");
  assert.equal(resolvePlaywrightBrowserSet({ PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "full" }), "full");
  assert.throws(
    () => resolvePlaywrightBrowserSet({ PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "everything" }),
    /Unsupported desktop Playwright browser set/,
  );
});

test("resolvePlaywrightInstallMode defaults to lazy and accepts preinstall", () => {
  assert.equal(resolvePlaywrightInstallMode({}), "lazy");
  assert.equal(resolvePlaywrightInstallMode({ PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "lazy" }), "lazy");
  assert.equal(resolvePlaywrightInstallMode({ PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" }), "preinstall");
  assert.throws(
    () => resolvePlaywrightInstallMode({ PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "always" }),
    /Unsupported desktop Playwright install mode/,
  );
});

test("buildPlaywrightBrowserPlan defaults to lazy with no browser archives", () => {
  const plan = buildPlaywrightBrowserPlan({
    browsersJson: fakeBrowsersJson,
    platform: "darwin",
    arch: "arm64",
    macMajor: 15,
    env: {},
  });

  assert.deepEqual(plan, []);
});

test("buildPlaywrightBrowserPlan maps preinstall mac arm64 browser-only archive", () => {
  const plan = buildPlaywrightBrowserPlan({
    browsersJson: fakeBrowsersJson,
    platform: "darwin",
    arch: "arm64",
    macMajor: 15,
    env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" },
  });

  assert.deepEqual(plan.map((item) => item.directoryName), [
    "chromium-1224",
  ]);
  assert.equal(
    plan[0].url,
    "https://cdn.npmmirror.com/binaries/chrome-for-testing/149.0.7827.3/mac-arm64/chrome-mac-arm64.zip",
  );
});

test("buildPlaywrightBrowserPlan maps full mac arm64 npmmirror archives", () => {
  const plan = buildPlaywrightBrowserPlan({
    browsersJson: fakeBrowsersJson,
    platform: "darwin",
    arch: "arm64",
    macMajor: 15,
    env: {
      PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall",
      PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "full",
    },
  });

  assert.deepEqual(plan.map((item) => item.directoryName), [
    "chromium-1224",
    "chromium_headless_shell-1224",
    "ffmpeg-1011",
  ]);
  assert.equal(
    plan[1].url,
    "https://cdn.npmmirror.com/binaries/chrome-for-testing/149.0.7827.3/mac-arm64/chrome-headless-shell-mac-arm64.zip",
  );
  assert.equal(
    plan[2].url,
    "https://cdn.npmmirror.com/binaries/playwright/builds/ffmpeg/1011/ffmpeg-mac-arm64.zip",
  );
});

test("buildPlaywrightBrowserPlan maps preinstall Windows x64 browser-only archive", () => {
  const plan = buildPlaywrightBrowserPlan({
    browsersJson: fakeBrowsersJson,
    platform: "win32",
    arch: "x64",
    env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" },
  });

  assert.equal(
    plan[0].url,
    "https://cdn.npmmirror.com/binaries/chrome-for-testing/149.0.7827.3/win64/chrome-win64.zip",
  );
  assert.deepEqual(plan.map((item) => item.archiveName), ["chrome-win64.zip"]);
});

test("buildPlaywrightBrowserPlan uses win64 archives for Windows ARM64 preinstall", () => {
  for (const browserSet of ["browser-only", "full"]) {
    const options = {
      browsersJson: fakeBrowsersJson,
      platform: "win32",
      env: {
        PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall",
        PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: browserSet,
      },
    };
    assert.deepEqual(
      buildPlaywrightBrowserPlan({ ...options, arch: "arm64" }),
      buildPlaywrightBrowserPlan({ ...options, arch: "x64" }),
    );
  }
});

test("official installs use a compatible Ubuntu ARM64 download only for 26.04 without an override", () => {
  const host = { platform: "linux", arch: "arm64", osRelease: 'ID=ubuntu\nVERSION_ID="26.04"\n' };
  const env = { PLAYWRIGHT_BROWSERS_PATH: "0" };
  assert.deepEqual(officialInstallEnv(env, host), { ...env, PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: "ubuntu24.04-arm64" });
  assert.equal(officialInstallEnv(env, { ...host, arch: "x64" }), env);
  assert.equal(officialInstallEnv(env, { ...host, osRelease: "ID=ubuntu\nVERSION_ID=24.04" }), env);
  assert.equal(officialInstallEnv(env, { ...host, osRelease: "ID=debian\nVERSION_ID=13" }), env);
  const custom = { PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: "debian13-arm64" };
  assert.equal(officialInstallEnv(custom, host), custom);
});

test("Linux ARM64 uses Playwright revisions for Chromium, its headless shell and FFmpeg", () => {
  const options = {
    browsersJson: fakeBrowsersJson, platform: "linux", arch: "arm64",
    env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" },
  };
  const browser = buildPlaywrightBrowserPlan(options);
  assert.equal(browser.length, 1);
  assert.equal(browser[0].archiveName, "chromium-linux-arm64.zip");
  assert.equal(browser[0].url, "https://cdn.npmmirror.com/binaries/playwright/builds/chromium/1224/chromium-linux-arm64.zip");
  assert.deepEqual(buildPlaywrightBrowserPlan({ ...options, env: {} }), []);

  const full = buildPlaywrightBrowserPlan({ ...options, env: {
    ...options.env,
    PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET: "full",
    PILOTDECK_DESKTOP_PLAYWRIGHT_CHROME_BASE_URL: "https://example.com/pw/",
    PILOTDECK_DESKTOP_PLAYWRIGHT_FFMPEG_BASE_URL: "https://example.com/media",
  } });
  assert.deepEqual(full.map(item => item.url), [
    "https://example.com/pw/builds/chromium/1224/chromium-linux-arm64.zip",
    "https://example.com/pw/builds/chromium/1224/chromium-headless-shell-linux-arm64.zip",
    "https://example.com/media/builds/ffmpeg/1011/ffmpeg-linux-arm64.zip",
  ]);
  assert.deepEqual(full.map(item => item.directoryName), ["chromium-1224", "chromium_headless_shell-1224", "ffmpeg-1011"]);
  assert.ok(full.every(item => !item.fallbackUrl));
  assert.equal(buildPlaywrightBrowserPlan({ ...options, arch: "x64" })[0].archiveName, "chrome-linux64.zip");
});

test("Linux ARM64 retries a missing public mirror archive once and respects private sources", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-linux-browser-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const archive = join(root, "fixture.zip");
  const payload = randomBytes(2 * 1024 * 1024);
  createZipArchive(archive, "chromium", payload);
  const requests = [];
  // Keep the installer on loopback and serve the redirected ZIP over a real socket.
  const server = http.createServer((req, res) => {
    if (req.url === "/cdn") {
      res.writeHead(302, { location: origin + "/archive" }).end();
    } else if (req.url === "/archive") {
      res.writeHead(200, { connection: "close" }).end(readFileSync(archive));
    } else {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = "http://127.0.0.1:" + server.address().port;
  t.mock.method(https, "get", (url, callback) => {
    requests.push(url.href);
    const path = url.hostname === "cdn.playwright.dev" ? "/cdn" : "/missing";
    return http.get(origin + path, callback);
  });
  const install = (env = {}, archiveDir) => {
    const plan = buildPlaywrightBrowserPlan({
      browsersJson: fakeBrowsersJson, platform: "linux", arch: "arm64",
      env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall", ...env },
    });
    return installBrowserArchives(plan, join(root, "browsers"), join(root, "tmp"), archiveDir);
  };
  await assert.rejects(install({}, root), /archive not found/);
  assert.deepEqual(requests, []);
  await assert.rejects(install({ PILOTDECK_DESKTOP_PLAYWRIGHT_CHROME_BASE_URL: "https://mirror.test" }), /404/);
  await install();
  const path = "/builds/chromium/1224/chromium-linux-arm64.zip";
  assert.deepEqual(requests, [
    "https://mirror.test" + path,
    "https://cdn.npmmirror.com/binaries/playwright" + path,
    "https://cdn.playwright.dev/dbazure/download/playwright" + path,
  ]);
  assert.ok(readFileSync(join(root, "browsers", "chromium-1224", "chromium.txt")).equals(payload));
});

test("installMirroredPlaywrightBrowsers installs from local archive dir", async () => {
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-playwright-archives-"));
  try {
    const runtimeRoot = resolve(root, "runtime");
    const playwrightCoreRoot = resolve(runtimeRoot, "node_modules", "playwright-core");
    const archiveDir = resolve(root, "archives");
    mkdirSync(playwrightCoreRoot, { recursive: true });
    mkdirSync(archiveDir, { recursive: true });
    writeFileSync(
      resolve(playwrightCoreRoot, "browsers.json"),
      `${JSON.stringify(fakeBrowsersJson, null, 2)}\n`,
    );

    const plan = buildPlaywrightBrowserPlan({
      browsersJson: fakeBrowsersJson,
      platform: process.platform,
      arch: process.arch,
      env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" },
    });
    for (const item of plan) {
      createZipArchive(resolve(archiveDir, item.archiveName), item.name);
    }

    await installMirroredPlaywrightBrowsers(runtimeRoot, {
      PILOTDECK_DESKTOP_PLAYWRIGHT_MIRROR: "npmmirror",
      PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR: archiveDir,
      PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall",
    });

    for (const item of plan) {
      assert.equal(
        existsSync(resolve(playwrightCoreRoot, ".local-browsers", item.directoryName, "INSTALLATION_COMPLETE")),
        true,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("installMirroredPlaywrightBrowsers skips already installed browsers", async () => {
  const root = mkdtempSync(join(tmpdir(), "pilotdeck-playwright-existing-"));
  try {
    const runtimeRoot = resolve(root, "runtime");
    const playwrightCoreRoot = resolve(runtimeRoot, "node_modules", "playwright-core");
    const browsersRoot = resolve(playwrightCoreRoot, ".local-browsers");
    const archiveDir = resolve(root, "empty-archives");
    mkdirSync(browsersRoot, { recursive: true });
    mkdirSync(archiveDir, { recursive: true });
    writeFileSync(
      resolve(playwrightCoreRoot, "browsers.json"),
      `${JSON.stringify(fakeBrowsersJson, null, 2)}\n`,
    );

    const plan = buildPlaywrightBrowserPlan({
      browsersJson: fakeBrowsersJson,
      platform: process.platform,
      arch: process.arch,
      env: { PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall" },
    });
    for (const item of plan) {
      const browserDir = resolve(browsersRoot, item.directoryName);
      mkdirSync(browserDir, { recursive: true });
      writeFileSync(resolve(browserDir, "INSTALLATION_COMPLETE"), "already here");
    }

    await installMirroredPlaywrightBrowsers(runtimeRoot, {
      PILOTDECK_DESKTOP_PLAYWRIGHT_MIRROR: "npmmirror",
      PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR: archiveDir,
      PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE: "preinstall",
    });

    for (const item of plan) {
      assert.equal(
        existsSync(resolve(browsersRoot, item.directoryName, "INSTALLATION_COMPLETE")),
        true,
      );
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

function createZipArchive(archivePath, label, contents = label) {
  const payloadDir = mkdtempSync(join(tmpdir(), "pilotdeck-playwright-payload-"));
  try {
    writeFileSync(resolve(payloadDir, `${label}.txt`), contents);
    // GNU tar creates a tarball even when the destination is named .zip.
    const linux = process.platform === "linux";
    const result = spawnSync(linux ? "zip" : "tar", linux
      ? ["-q", archivePath, label + ".txt"]
      : ["-acf", archivePath, "-C", payloadDir, "."], {
      cwd: payloadDir,
      stdio: "ignore",
      windowsHide: process.platform === "win32",
      env: { ...process.env, LANG: "C", LC_ALL: "C" },
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(`failed to create zip archive: ${archivePath}`);
  } finally {
    rmSync(payloadDir, { recursive: true, force: true });
  }
}
