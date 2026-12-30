import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function checkLinuxBuildHost(expectedArch, { platform, arch, osRelease, glibc }) {
  if (!["x64", "arm64"].includes(expectedArch) || platform !== "linux" || arch !== expectedArch) {
    throw new Error(`Build the Linux ${expectedArch} DEB on a matching native Linux x64 or arm64 host.`);
  }
  if (!/^ID="?debian"?$/m.test(osRelease) || !/^VERSION_ID="?11"?$/m.test(osRelease) || glibc !== "2.31") {
    throw new Error("Build release DEBs in Debian 11 (Bullseye) with glibc 2.31.");
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error("Usage: check-linux-build-host.mjs <x64|arm64>");
  checkLinuxBuildHost(process.argv[2], {
    platform: process.platform,
    arch: process.arch,
    osRelease: process.platform === "linux" ? readFileSync("/etc/os-release", "utf8") : "",
    glibc: process.report.getReport().header.glibcVersionRuntime,
  });
}
