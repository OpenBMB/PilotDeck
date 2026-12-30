#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { isChinaMirrorPreset } from "./download-sources.mjs";
import {
  buildBrowserArchives,
  installBrowserArchives,
  resolvePlaywrightBrowserSet,
  resolvePlaywrightHostPlatform,
} from "../../../src/extension/plugins/builtin/browser-use/scripts/playwright-archives.mjs";

export { resolvePlaywrightBrowserSet, resolvePlaywrightHostPlatform };

const __dirname = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(__dirname, "..");
const DEFAULT_INSTALL_MODE = "lazy";

export function resolvePlaywrightMirrorMode(env = process.env) {
  if (env.PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR?.trim()) return "npmmirror";
  const explicit = env.PILOTDECK_DESKTOP_PLAYWRIGHT_MIRROR?.trim().toLowerCase();
  if (explicit) return explicit;
  return isChinaMirrorPreset(env) ? "npmmirror" : "official";
}

export function resolvePlaywrightInstallMode(env = process.env) {
  const explicit = env.PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE?.trim().toLowerCase();
  if (!explicit) return DEFAULT_INSTALL_MODE;
  if (explicit === "lazy" || explicit === "preinstall") return explicit;
  throw new Error(`Unsupported desktop Playwright install mode: ${explicit}`);
}

export function buildPlaywrightBrowserPlan(options) {
  if (resolvePlaywrightInstallMode(options.env) === "lazy") return [];
  return buildBrowserArchives(options);
}

export async function installMirroredPlaywrightBrowsers(runtimeRoot, env = process.env) {
  const mode = resolvePlaywrightMirrorMode(env);
  if (mode !== "npmmirror") {
    throw new Error(`Unsupported desktop Playwright browser mirror: ${mode}`);
  }

  const playwrightCoreRoot = resolve(runtimeRoot, "node_modules", "playwright-core");
  const browsersJsonPath = resolve(playwrightCoreRoot, "browsers.json");
  if (!existsSync(browsersJsonPath)) {
    throw new Error(`Playwright browsers metadata not found: ${browsersJsonPath}`);
  }
  const browsersJson = JSON.parse(readFileSync(browsersJsonPath, "utf8"));
  const plan = buildPlaywrightBrowserPlan({ browsersJson, env });
  if (plan.length === 0) {
    console.log("[desktop] skipping Playwright browser install (lazy mode)");
    return;
  }
  const browsersRoot = resolve(playwrightCoreRoot, ".local-browsers");
  const tmpDir = resolve(runtimeRoot, ".playwright-download");
  const archiveDir = env.PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR?.trim();

  await installBrowserArchives(plan, browsersRoot, tmpDir, archiveDir);
}

function isMainModule() {
  return process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
}

if (isMainModule()) {
  const runtimeRoot = process.argv[2]
    ? resolve(process.argv[2])
    : resolve(desktopRoot, ".runtime", "app");
  await installMirroredPlaywrightBrowsers(runtimeRoot);
}
