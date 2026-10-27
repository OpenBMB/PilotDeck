import { logCaughtError } from "../../../composition/catchLogging.js";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseHooksConfig } from "../../hooks/config/parseHooksConfig.js";
import { parsePluginManifest } from "../config/parsePluginManifest.js";
import { loadPluginCommands, loadStandaloneSkill } from "./PluginCommandLoader.js";
/**
 * Loads a standalone skill directory (containing SKILL.md) as a pseudo-plugin.
 * No plugin.json required — mirrors the legacy standalone skill directory layout.
 */
export async function loadSkillFromPath(skillDir, source) {
    const name = skillDir.split(/[\\/]/u).at(-1) ?? "skill";
    const skill = await loadStandaloneSkill({ name, skillDir });
    return {
        name,
        path: skillDir,
        source,
        manifest: { name, version: "0.0.0" },
        skills: [skill],
    };
}
export async function loadPluginFromPath(pluginPath, source) {
    const manifestPath = join(pluginPath, "plugin.json");
    const manifest = parsePluginManifest(JSON.parse(await readFile(manifestPath, "utf8")));
    const pluginName = pluginPath.split(/[\\/]/u).at(-1) ?? manifest.name;
    const hooksConfig = await loadHooksConfig(pluginPath, manifest);
    const commands = await loadConfiguredMarkdown(pluginPath, manifest.commands, "commands", pluginName);
    const skills = await loadConfiguredMarkdown(pluginPath, manifest.skills, "skills", pluginName);
    const outputStyles = await loadConfiguredMarkdown(pluginPath, manifest.outputStyles, "output-styles", pluginName);
    return {
        name: manifest.name,
        path: pluginPath,
        source,
        manifest,
        hooksConfig,
        commands,
        skills,
        outputStyles,
        mcpServers: manifest.mcpServers,
        lspServers: manifest.lspServers,
    };
}
/** Load only output-style markdown for an existing disk plugin. */
export async function loadPluginOutputStylesFromPath(pluginPath, source) {
    const manifestPath = join(pluginPath, "plugin.json");
    const manifest = parsePluginManifest(JSON.parse(await readFile(manifestPath, "utf8")));
    const pluginName = pluginPath.split(/[\\/]/u).at(-1) ?? manifest.name;
    const outputStyles = await loadConfiguredMarkdown(pluginPath, manifest.outputStyles, "output-styles", pluginName);
    return {
        name: manifest.name || pluginName,
        path: pluginPath,
        source,
        outputStyles,
    };
}
async function loadHooksConfig(pluginPath, manifest) {
    if (typeof manifest.hooks === "object" && manifest.hooks !== null) {
        return parseHooksConfig(manifest.hooks).settings;
    }
    const hookPath = typeof manifest.hooks === "string" ? manifest.hooks : "hooks/hooks.json";
    try {
        const raw = JSON.parse(await readFile(join(pluginPath, hookPath), "utf8"));
        return parseHooksConfig(raw).settings;
    }
    catch (caughtError) {
        logCaughtError("extension/plugins/loading/PluginLoader.loadHooksConfig:80", caughtError, () => manifest.hooks === undefined && caughtError?.code === "ENOENT" ? "debug" : "warn");
        return undefined;
    }
}
async function loadConfiguredMarkdown(pluginPath, configured, fallbackDir, pluginName) {
    const dirs = configured === undefined ? [fallbackDir] : Array.isArray(configured) ? configured : [configured];
    const loaded = await Promise.all(dirs.map((dir) => loadPluginCommands({ pluginName, baseDir: join(pluginPath, dir) }).catch((caughtError) => { logCaughtError("extension/plugins/loading/PluginLoader.loadConfiguredMarkdown.loaded:93", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {}); return []; })));
    return loaded.flat()
        .filter((command) => fallbackDir !== "skills" || command.isSkill)
        .map((command) => ({
        ...command,
        name: command.name.startsWith(":")
            ? `${pluginName}${command.name}`
            : command.name.replace(/^:/u, `${pluginName}:`),
    }));
}
