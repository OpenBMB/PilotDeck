#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { homedir, platform as osPlatform } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildBrowserArchives, installBrowserArchives, officialInstallEnv, resolvePlaywrightBrowserSet } from "./playwright-archives.mjs";

const DEFAULT_PLAYWRIGHT_BROWSER = "chrome-for-testing";

const __dirname = dirname(fileURLToPath(import.meta.url));

function findRuntimeRoot() {
  const explicit = process.env.PILOTDECK_RUNTIME_ROOT?.trim();
  if (explicit) return assertRuntimeRoot(resolve(explicit), "PILOTDECK_RUNTIME_ROOT");

  const candidates = [
    resolve(__dirname, "..", "..", "..", "..", "..", "..", ".."),
    process.cwd(),
  ];
  for (const candidate of candidates) {
    if (isRuntimeRoot(candidate)) return candidate;
  }
  throw new Error("PilotDeck runtime root not found. Set PILOTDECK_RUNTIME_ROOT and retry.");
}

function assertRuntimeRoot(candidate, source) {
  if (isRuntimeRoot(candidate)) return candidate;
  throw new Error(
    `PilotDeck runtime root from ${source} is incomplete: ${candidate}. ` +
      "Expected node_modules/@playwright/mcp/cli.js, node_modules/playwright-core/browsers.json, " +
      "and dist/src/cli/pilotdeck.js.",
  );
}

function isRuntimeRoot(candidate) {
  return existsSync(resolve(candidate, "node_modules", "@playwright", "mcp", "cli.js")) &&
    existsSync(resolve(candidate, "node_modules", "playwright-core", "browsers.json")) &&
    existsSync(resolve(candidate, "dist", "src", "cli", "pilotdeck.js"));
}

function resolveBrowsersPath(runtimeRoot) {
  const explicit = process.env.PLAYWRIGHT_BROWSERS_PATH?.trim();
  if (explicit && explicit !== "0") return resolve(expandHome(explicit));
  const bundledBrowsersPath = resolve(runtimeRoot, "node_modules", "playwright-core", ".local-browsers");
  if (explicit === "0" && hasInstalledBrowserMarker(bundledBrowsersPath)) return bundledBrowsersPath;

  if (process.env.APPDATA) {
    return resolve(process.env.APPDATA, "PilotDeck", "playwright-browsers");
  }
  return resolve(homedir(), ".pilotdeck", "playwright-browsers");
}

function hasInstalledBrowserMarker(browsersPath) {
  let entries;
  try {
    entries = readdirSync(browsersPath, { withFileTypes: true });
  } catch {
    return false;
  }
  return entries.some((entry) =>
    entry.isDirectory() &&
    /^chromium(?:-|_)/u.test(entry.name) &&
    existsSync(resolve(browsersPath, entry.name, "INSTALLATION_COMPLETE")),
  );
}

function expandHome(value) {
  if (value === "~") return homedir();
  if (value.startsWith("~/") || value.startsWith("~\\")) return join(homedir(), value.slice(2));
  return value;
}

function resolveMirrorMode(env = process.env) {
  if (env.PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR?.trim()) return "npmmirror";
  const explicit = env.PILOTDECK_DESKTOP_PLAYWRIGHT_MIRROR?.trim().toLowerCase();
  if (explicit) return explicit;
  return env.PILOTDECK_DESKTOP_DOWNLOAD_MIRROR?.trim().toLowerCase() === "china" ? "npmmirror" : "official";
}

function buildBrowserPlan(runtimeRoot) {
  if (resolvePlaywrightBrowserSet() !== "browser-only") {
    throw new Error("Lazy browser-use install only supports browser-only mode. Use the desktop preinstall build for full mode.");
  }
  const metadata = resolve(runtimeRoot, "node_modules", "playwright-core", "browsers.json");
  return buildBrowserArchives({ browsersJson: JSON.parse(readFileSync(metadata, "utf8")) });
}

function isInstalled(browsersPath, plan) {
  return plan.every((item) => existsSync(resolve(browsersPath, item.directoryName, "INSTALLATION_COMPLETE")));
}

function installOfficial(runtimeRoot, browsersPath) {
  const cli = resolve(runtimeRoot, "node_modules", "@playwright", "mcp", "cli.js");
  if (!existsSync(cli)) throw new Error(`Playwright MCP CLI not found: ${cli}`);

  mkdirSync(browsersPath, { recursive: true });
  const result = spawnSync(
    process.execPath,
    [cli, "install-browser", DEFAULT_PLAYWRIGHT_BROWSER, "--no-shell"],
    {
      cwd: runtimeRoot,
      stdio: "inherit",
      windowsHide: process.platform === "win32",
      env: officialInstallEnv({ ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsersPath }),
    },
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`Playwright browser install failed with exit code ${result.status}`);
  }
}

async function main() {
  const runtimeRoot = findRuntimeRoot();
  const browsersPath = resolveBrowsersPath(runtimeRoot);
  process.env.PLAYWRIGHT_BROWSERS_PATH = browsersPath;
  console.log(`[browser-use] runtime: ${runtimeRoot}`);
  console.log(`[browser-use] browsers: ${browsersPath}`);
  console.log(`[browser-use] platform: ${osPlatform()} ${process.arch}`);

  const plan = buildBrowserPlan(runtimeRoot);
  if (isInstalled(browsersPath, plan)) {
    console.log("[browser-use] Playwright browser is already installed.");
    return;
  }

  const mirrorMode = resolveMirrorMode();
  if (mirrorMode === "official") {
    installOfficial(runtimeRoot, browsersPath);
    return;
  }
  if (mirrorMode === "npmmirror") {
    const archiveDir = process.env.PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR?.trim();
    await installBrowserArchives(plan, browsersPath, resolve(browsersPath, ".download"), archiveDir);
    return;
  }
  throw new Error(`Unsupported Playwright browser mirror: ${mirrorMode}`);
}

await main();
