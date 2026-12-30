// Used by the desktop build and by the standalone browser-use installer in the packaged runtime.
import { spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { parseEnv } from "node:util";

const PLAYWRIGHT_MIRROR = "https://cdn.npmmirror.com/binaries/playwright";
const PLAYWRIGHT_CDN = "https://cdn.playwright.dev/dbazure/download/playwright";
const CHROME_MIRROR = "https://cdn.npmmirror.com/binaries/chrome-for-testing";

// The pinned CLI recognizes Ubuntu 26.04 but has no download entry for it.
// Only the install subprocess needs the compatible ARM64 archive mapping.
export function officialInstallEnv(env, {
  platform = process.platform, arch = process.arch, osRelease,
} = {}) {
  if (platform !== "linux" || arch !== "arm64" || env.PLAYWRIGHT_HOST_PLATFORM_OVERRIDE) return env;
  const release = osRelease ?? (existsSync("/etc/os-release") ? readFileSync("/etc/os-release", "utf8") : "");
  const { ID, VERSION_ID } = parseEnv(release);
  if (ID !== "ubuntu" || VERSION_ID !== "26.04") return env;
  return { ...env, PLAYWRIGHT_HOST_PLATFORM_OVERRIDE: "ubuntu24.04-arm64" };
}

export function resolvePlaywrightBrowserSet(env = process.env) {
  const explicit = env.PILOTDECK_DESKTOP_PLAYWRIGHT_BROWSER_SET?.trim().toLowerCase();
  if (!explicit) return "browser-only";
  if (explicit === "minimal" || explicit === "browser") return "browser-only";
  if (explicit === "browser-only" || explicit === "full") return explicit;
  throw new Error(`Unsupported desktop Playwright browser set: ${explicit}`);
}

export function resolvePlaywrightHostPlatform({
  platform = process.platform,
  arch = process.arch,
  macMajor = readMacMajorVersion(),
} = {}) {
  if (platform === "win32" && (arch === "x64" || arch === "arm64")) return "win64";
  if (platform === "darwin" && (arch === "arm64" || arch === "x64")) {
    const suffix = arch === "arm64" ? "-arm64" : "";
    return `mac${macMajor}${suffix}`;
  }
  if (platform === "linux" && (arch === "x64" || arch === "arm64")) return "linux-" + arch;
  throw new Error(`Unsupported platform for mirrored Playwright browsers: ${platform}/${arch}`);
}

export function buildBrowserArchives({ browsersJson, env = process.env, platform, arch, macMajor }) {
  const host = resolvePlaywrightHostPlatform({ platform, arch, macMajor });
  const names = resolvePlaywrightBrowserSet(env) === "full"
    ? ["chromium", "chromium-headless-shell", "ffmpeg"]
    : ["chromium"];
  return names.map(name => {
    const descriptor = getBrowserDescriptor(browsersJson, name, host);
    const directoryName = getBrowserDirectoryName(descriptor, host);
    const base = env.PILOTDECK_DESKTOP_PLAYWRIGHT_CHROME_BASE_URL?.trim();
    if (name === "ffmpeg" || host === "linux-arm64") {
      // The bundled Playwright uses its own revisioned Linux ARM64 builds, not Chrome for Testing.
      const ffmpeg = name === "ffmpeg";
      const override = ffmpeg ? env.PILOTDECK_DESKTOP_PLAYWRIGHT_FFMPEG_BASE_URL?.trim() : base;
      const archiveName = ffmpeg ? resolveFfmpegArchiveName(host) : name + "-linux-arm64.zip";
      const path = ["builds", ffmpeg ? "ffmpeg" : "chromium", descriptor.revision, archiveName].join("/");
      return {
        name, directoryName, archiveName,
        url: (override || PLAYWRIGHT_MIRROR).replace(/\/+$/, "") + "/" + path,
        // Some revisions are absent from the public mirror. Never leave a configured archive host.
        ...(host === "linux-arm64" && !override ? { fallbackUrl: PLAYWRIGHT_CDN + "/" + path } : {}),
      };
    }
    const target = resolveChromeForTestingPlatform(host);
    const archiveName = (name === "chromium" ? "chrome-" : "chrome-headless-shell-") + target + ".zip";
    const url = [(base || CHROME_MIRROR).replace(/\/+$/, ""), descriptor.browserVersion, target, archiveName].join("/");
    return { name, directoryName, archiveName, url };
  });
}

export async function installBrowserArchives(plan, browsersRoot, tmpDir, archiveDir) {
  mkdirSync(browsersRoot, { recursive: true });
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  try {
    for (const item of plan) {
      const browserDir = resolve(browsersRoot, item.directoryName);
      const markerFile = resolve(browserDir, "INSTALLATION_COMPLETE");
      if (existsSync(markerFile)) {
        console.log(`[playwright] Playwright ${item.name} already present: ${browserDir}`);
        continue;
      }

      let archivePath;
      if (archiveDir) {
        archivePath = resolve(archiveDir, item.archiveName);
        if (!existsSync(archivePath)) {
          throw new Error(`Playwright archive not found: ${archivePath}`);
        }
        console.log(`[playwright] using Playwright ${item.name} archive: ${archivePath}`);
      } else {
        archivePath = resolve(tmpDir, item.archiveName);
        await downloadArchive(item, archivePath);
      }

      rmSync(browserDir, { recursive: true, force: true });
      mkdirSync(browserDir, { recursive: true });
      extractZip(archivePath, browserDir);
      writeFileSync(markerFile, "");
      console.log(`[playwright] installed Playwright ${item.name}: ${browserDir}`);
    }
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
}

function getBrowserDescriptor(browsersJson, name, hostPlatform) {
  const descriptor = browsersJson.browsers?.find((browser) => browser.name === name);
  if (!descriptor) {
    throw new Error(`Missing Playwright browser descriptor: ${name}`);
  }
  const revision = descriptor.revisionOverrides?.[hostPlatform] || descriptor.revision;
  if (!revision) {
    throw new Error(`Missing Playwright browser revision for ${name}`);
  }
  return {
    ...descriptor,
    revision,
    hasRevisionOverride: Boolean(descriptor.revisionOverrides?.[hostPlatform]),
  };
}

function getBrowserDirectoryName(descriptor, hostPlatform) {
  const prefix = descriptor.hasRevisionOverride
    ? `${descriptor.name}_${hostPlatform}_special`
    : descriptor.name;
  return `${prefix.replace(/-/g, "_")}-${descriptor.revision}`;
}

function resolveChromeForTestingPlatform(hostPlatform) {
  if (hostPlatform === "win64") return "win64";
  if (hostPlatform.endsWith("-arm64") && hostPlatform.startsWith("mac")) return "mac-arm64";
  if (hostPlatform.startsWith("mac")) return "mac-x64";
  if (hostPlatform === "linux-x64") return "linux64";
  throw new Error(`Unsupported Chrome for Testing platform: ${hostPlatform}`);
}

function resolveFfmpegArchiveName(hostPlatform) {
  if (hostPlatform === "win64") return "ffmpeg-win64.zip";
  if (hostPlatform.endsWith("-arm64") && hostPlatform.startsWith("mac")) return "ffmpeg-mac-arm64.zip";
  if (hostPlatform.startsWith("mac")) return "ffmpeg-mac.zip";
  if (hostPlatform === "linux-x64") return "ffmpeg-linux.zip";
  if (hostPlatform === "linux-arm64") return "ffmpeg-linux-arm64.zip";
  throw new Error(`Unsupported FFmpeg platform: ${hostPlatform}`);
}

function readMacMajorVersion() {
  if (process.platform !== "darwin") return 15;
  const result = spawnSync("sw_vers", ["-productVersion"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const major = Number.parseInt(result.stdout.split(".")[0] || "", 10);
  return Number.isFinite(major) && major > 0 ? major : 15;
}

async function downloadArchive({ url, fallbackUrl }, path) {
  // Node 22 fetch can abort the process when a close-after-response mirror
  // finishes a large ZIP while the file stream is applying backpressure.
  for (let redirects = 0; redirects <= 20; redirects++) {
    const source = new URL(url);
    const client = source.protocol === "https:" ? https : http;
    const response = await new Promise((resolve, reject) => {
      client.get(source, resolve).once("error", reject);
    });
    const status = response.statusCode;
    if (status >= 200 && status < 300) {
      await pipeline(response, createWriteStream(path));
      return;
    }
    response.destroy();
    if (status === 404 && fallbackUrl) {
      console.log("[playwright] archive missing from the public mirror, retrying the Playwright CDN");
      url = fallbackUrl;
      fallbackUrl = undefined;
    } else if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      url = new URL(response.headers.location, source).href;
    } else {
      throw new Error("Failed to download Playwright archive: " + status + " " + response.statusMessage);
    }
  }
  throw new Error("Too many Playwright archive redirects");
}

function extractZip(archivePath, targetDir) {
  console.log(`[playwright] extracting ${archivePath}`);
  // Linux distributions typically ship GNU tar, which cannot read ZIP archives.
  const linux = process.platform === "linux";
  const args = linux ? ["-q", "-o", archivePath, "-d", targetDir] : ["-xf", archivePath, "-C", targetDir];
  const extract = spawnSync(linux ? "unzip" : "tar", args, {
    stdio: "inherit",
    windowsHide: process.platform === "win32",
    env: { ...process.env, LANG: "C", LC_ALL: "C" },
  });
  if (extract.error) {
    throw extract.error;
  }
  if (extract.status !== 0) {
    throw new Error(`Failed to extract Playwright archive: ${archivePath}`);
  }
}
