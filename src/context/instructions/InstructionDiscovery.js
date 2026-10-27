/**
 * PILOTDECK.md instruction file discovery — multi-scope instruction hierarchy.
 *
 * Files are loaded in the following order (later = higher priority, model pays
 * more attention to content that appears later in the system prompt):
 *
 *   1. Managed     — $PILOTDECK_MANAGED_CONFIG/PILOTDECK.md
 *   2. User        — ~/.pilotdeck/PILOTDECK.md
 *   3. User rules  — ~/.pilotdeck/rules/*.md
 *   4. Project     — per directory from projectRoot toward cwd:
 *                      <dir>/PILOTDECK.md
 *                      <dir>/.pilotdeck/PILOTDECK.md
 *                      <dir>/.pilotdeck/rules/*.md
 *   5. Local       — <dir>/PILOTDECK.local.md  (private, not committed)
 *
 * Design mirrors the legacy upstream instruction-file discovery, adapted to
 * PilotDeck path conventions (~/.pilotdeck/, .pilotdeck/).
 */
import { dirname, join, resolve } from "node:path";
import { createNodeInstructionStoragePort, } from "./InstructionStoragePort.js";
import { logCaughtError } from "../../session/diagnostics/catchLog.js";
export class InstructionDiscovery {
    projectRoot;
    cwd;
    pilotHome;
    storage;
    constructor(projectRoot, cwd, pilotHome, storage = createNodeInstructionStoragePort()) {
        this.projectRoot = projectRoot;
        this.cwd = cwd;
        this.pilotHome = pilotHome;
        this.storage = storage;
    }
    async discover() {
        const layers = [];
        const seen = new Set();
        // 1. Managed (administrator-level, e.g. /etc/pilotdeck/)
        const managedDir = process.env.PILOTDECK_MANAGED_CONFIG;
        if (managedDir) {
            await this.tryAdd(layers, seen, "managed", join(managedDir, "PILOTDECK.md"));
        }
        // 2. User-level
        await this.tryAdd(layers, seen, "user", join(this.pilotHome, "PILOTDECK.md"));
        await this.tryAddRulesDir(layers, seen, "user", join(this.pilotHome, "rules"));
        // 3–5. Project + Local — from root toward cwd (root first = lower priority)
        const dirs = this.collectDirectoryChain();
        for (const dir of dirs) {
            await this.tryAdd(layers, seen, "project", join(dir, "PILOTDECK.md"));
            await this.tryAdd(layers, seen, "project", join(dir, ".pilotdeck", "PILOTDECK.md"));
            await this.tryAddRulesDir(layers, seen, "project-rules", join(dir, ".pilotdeck", "rules"));
            await this.tryAdd(layers, seen, "local", join(dir, "PILOTDECK.local.md"));
        }
        return layers;
    }
    /**
     * Collect the directory chain from projectRoot down to cwd (inclusive).
     * Returns directories in root-first order so closer-to-cwd directories
     * are loaded last (= higher priority).
     */
    collectDirectoryChain() {
        const root = resolve(this.projectRoot);
        const current = resolve(this.cwd);
        if (root === current) {
            return [root];
        }
        const dirs = [];
        let dir = current;
        while (dir !== root && dir !== dirname(dir)) {
            dirs.push(dir);
            dir = dirname(dir);
        }
        dirs.push(root);
        dirs.reverse();
        return dirs;
    }
    async tryAdd(layers, seen, scope, filePath) {
        const resolved = resolve(filePath);
        if (seen.has(resolved))
            return;
        seen.add(resolved);
        try {
            const content = await this.storage.readText(resolved);
            const trimmed = content.trim();
            if (trimmed.length > 0) {
                layers.push({ scope, path: resolved, content: trimmed });
            }
        }
        catch (error) {
            logCaughtError("context.instructions.read", error, { path: resolved }, { expected: true });
            // ENOENT / EISDIR / EACCES — all expected when files don't exist
        }
    }
    async tryAddRulesDir(layers, seen, scope, dirPath) {
        try {
            const entries = await this.storage.readDirectory(dirPath);
            const mdFiles = entries
                .filter(e => e.kind === "file" && e.name.endsWith(".md") && e.name !== "SKILL.md")
                .map(e => e.name)
                .sort();
            for (const file of mdFiles) {
                await this.tryAdd(layers, seen, scope, join(dirPath, file));
            }
        }
        catch (error) {
            logCaughtError("context.instructions.rules_directory", error, { path: dirPath }, { expected: true });
            // Directory doesn't exist — normal
        }
    }
}
export function scopeDescription(scope) {
    switch (scope) {
        case "managed":
            return " (managed instructions, set by administrator)";
        case "user":
            return " (user's global instructions for all projects)";
        case "project":
            return " (project instructions, checked into the codebase)";
        case "project-rules":
            return " (project rule, checked into the codebase)";
        case "local":
            return " (user's private project instructions, not checked in)";
    }
}
