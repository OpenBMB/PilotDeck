import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getPilotExtensionPaths, resolvePilotHome } from "../../../pilot/paths.js";
import { discoverPluginPaths } from "../../../extension/plugins/discovery/discoverLocalPlugins.js";
import { parsePluginManifest } from "../../../extension/plugins/config/parsePluginManifest.js";
import { BUILTIN_LOOP_PLUGINS, MODEL_POLICY_PLUGIN, expandedLoopPlugins } from "./config.js";
import type { LoopPlugin, LoopPluginConfig } from "./protocol.js";
import { logLoopCatch } from "../catchLogging.js";
export type LoopPluginDescriptor = { id: string; version: string; apiVersion: 2 };
type Installed = LoopPluginDescriptor & { entry: string };

/** 宿主仅解析身份；执行入口始终由 sidecar 本地插件目录解析。 */
export async function resolveLoopPlugins(config: LoopPluginConfig | undefined, cwd: string, pilotHome = resolvePilotHome()): Promise<Installed[]> {
  const selected = expandedLoopPlugins(config).filter(p => p.id !== MODEL_POLICY_PLUGIN && !(BUILTIN_LOOP_PLUGINS as readonly string[]).includes(p.id));
  if (!selected.length) return [];
  for (const p of selected) if (p.id.startsWith("pilotdeck.")) throw new Error(`Unknown builtin AgentLoop plugin: ${p.id}`);
  const paths = getPilotExtensionPaths(cwd, pilotHome);
  const installed = new Map<string, Installed>();
  const candidates = await discoverPluginPaths([{ path: paths.globalPluginsDir, source: "global" }, { path: paths.projectPluginsDir, source: "project" }]);
  for (const candidate of candidates.sort((a, b) => a.source === b.source ? a.path.localeCompare(b.path) : a.source === "global" ? -1 : 1)) {
    let raw: unknown;
    try { raw = JSON.parse(await readFile(resolve(candidate.path, "plugin.json"), "utf8")); }
    catch (error) {
      logLoopCatch("agent-loop:plugin-manifest-read", error, "debug", { path: resolve(candidate.path, "plugin.json") });
      continue;
    }
    if (!raw || typeof raw !== "object" || !selected.some(p => p.id === (raw as { name?: unknown }).name)) continue;
    const manifest = parsePluginManifest(raw);
    if (!manifest.agentLoop || !manifest.version) throw new Error(`AgentLoop plugin ${manifest.name} requires version and agentLoop entry.`);
    installed.set(manifest.name, { id: manifest.name, version: manifest.version, apiVersion: 2, entry: resolve(candidate.path, manifest.agentLoop.entry) });
  }
  return selected.map(({ id }) => {
    const plugin = installed.get(id);
    if (!plugin) throw new Error(`AgentLoop plugin is not installed: ${id}`);
    return plugin;
  });
}
export async function describeLoopPlugins(config: LoopPluginConfig | undefined, cwd: string): Promise<LoopPluginDescriptor[]> {
  return (await resolveLoopPlugins(config, cwd)).map(({ entry: _entry, ...identity }) => identity);
}
export async function loadLoopPlugins(config: LoopPluginConfig | undefined, cwd: string, expected?: readonly LoopPluginDescriptor[]): Promise<LoopPlugin[]> {
  const installed = await resolveLoopPlugins(config, cwd);
  if (expected && (installed.length !== expected.length || installed.some((p, i) => p.id !== expected[i]?.id || p.version !== expected[i]?.version || expected[i]?.apiVersion !== 2))) throw new Error("Sidecar AgentLoop plugins do not match the host's selected names/versions.");
  const plugins: LoopPlugin[] = [];
  for (const item of installed) {
    const module = await import(pathToFileURL(item.entry).href);
    const plugin = module.default as LoopPlugin;
    if (!plugin || plugin.id !== item.id || plugin.apiVersion !== 2 || typeof plugin.create !== "function") throw new Error(`Invalid AgentLoop plugin export: ${item.id}`);
    plugins.push(plugin);
  }
  return plugins;
}
