import { logCaughtError } from "../../../composition/catchLogging.js";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import type { PilotDeckPluginSourceKind } from "../protocol/plugin.js";

export type DiscoveredPluginPath = {
  path: string;
  source: PilotDeckPluginSourceKind;
};

export async function discoverPluginPaths(
  directories: Array<{ path: string; source: PilotDeckPluginSourceKind }>,
): Promise<DiscoveredPluginPath[]> {
  const discovered: DiscoveredPluginPath[] = [];
  for (const directory of directories) {
    let entries: string[];
    try {
      entries = await readdir(directory.path);
    } catch (caughtError) {
      logCaughtError("extension/plugins/discovery/discoverLocalPlugins.discoverPluginPaths:18", caughtError, () => (caughtError as { code?: string } | null)?.code === "ENOENT" || (caughtError as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {});
      continue;
    }

    for (const entry of entries) {
      const pluginPath = join(directory.path, entry);
      try {
        if ((await stat(pluginPath)).isDirectory()) {
          discovered.push({ path: pluginPath, source: directory.source });
        }
      } catch (caughtError) {
        logCaughtError("extension/plugins/discovery/discoverLocalPlugins.discoverPluginPaths:28", caughtError, () => (caughtError as { code?: string } | null)?.code === "ENOENT" || (caughtError as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {});
        continue;
      }
    }
  }
  return discovered;
}

/**
 * Discovers standalone skill directories (containing SKILL.md without plugin.json).
 * Mirrors the legacy standalone skill directory convention.
 */
export async function discoverSkillPaths(
  directories: Array<{ path: string; source: PilotDeckPluginSourceKind }>,
): Promise<DiscoveredPluginPath[]> {
  const discovered: DiscoveredPluginPath[] = [];
  for (const directory of directories) {
    let entries: string[];
    try {
      entries = await readdir(directory.path);
    } catch (caughtError) {
      logCaughtError("extension/plugins/discovery/discoverLocalPlugins.discoverSkillPaths:48", caughtError, () => (caughtError as { code?: string } | null)?.code === "ENOENT" || (caughtError as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {});
      continue;
    }
    for (const entry of entries) {
      const skillDir = join(directory.path, entry);
      try {
        if (!(await stat(skillDir)).isDirectory()) continue;
        const files = await readdir(skillDir);
        if (files.some((f) => /^skill\.md$/i.test(f))) {
          discovered.push({ path: skillDir, source: directory.source });
        }
      } catch (caughtError) {
        logCaughtError("extension/plugins/discovery/discoverLocalPlugins.discoverSkillPaths:59", caughtError, () => (caughtError as { code?: string } | null)?.code === "ENOENT" || (caughtError as { code?: string } | null)?.code === "ESRCH" ? "debug" : "warn", {});
        continue;
      }
    }
  }
  return discovered;
}
