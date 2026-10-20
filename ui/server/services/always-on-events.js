import { logUiServerCatch } from "../utils/catchLog.js";
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { resolvePilotHome, resolveProjectStorageId } from '../utils/pilotPaths.js';
import { getPilotDeckGateway } from '../pilotdeck-bridge.js';

/**
 * Read phase events from a single project's events.jsonl.
 *
 * @param {string} projectDir Absolute path to the project's always-on dir
 *   (e.g. `~/.pilotdeck/always-on/projects/<id>`)
 * @returns {Array<object>}
 */
async function readProjectEvents(projectDir) {
    const eventsFile = resolve(projectDir, 'events.jsonl');
    let raw;
    try {
        raw = await readFile(eventsFile, 'utf-8');
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/always-on-events.js:18", __pilotdeckCaught);
        return [];
    }
    const events = [];
    for (const line of raw.trim().split('\n')) {
        if (!line) continue;
        try {
            events.push(JSON.parse(line));
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/always-on-events.js:26", __pilotdeckCaught);
            // skip malformed
        }
    }
    return events;
}

/**
 * Build a lookup from projectKey -> { projectName, projectDisplayName }.
 */
async function buildProjectLookup(pilotHome) {
    const gateway = await getPilotDeckGateway();
    const { projects } = await gateway.listProjects();
    const lookup = new Map();
    for (const project of projects) {
        const key = resolve(project.projectKey ?? project.fullPath ?? '');
        if (!key) continue;
        const name = resolveProjectStorageId(key, pilotHome);
        const displayName = project.displayName || key.split(/[\\/]/).pop() || name;
        lookup.set(key, { projectName: name, projectDisplayName: displayName });
    }
    return lookup;
}

/**
 * Aggregate Always-On phase events across all projects.
 *
 * @param {{ limit?: number; since?: string }} [opts]
 * @returns {Promise<{ events: Array<object> }>}
 */
export async function getAlwaysOnDashboardEvents(opts = {}) {
    const { limit = 200, since } = opts;
    const pilotHome = resolvePilotHome();
    const projectsDir = resolve(pilotHome, 'always-on', 'projects');

    let projectDirs;
    try {
        projectDirs = await readdir(projectsDir, { withFileTypes: true });
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/always-on-events.js:64", __pilotdeckCaught);
        return { events: [] };
    }

    const lookup = await buildProjectLookup(pilotHome).catch((__pilotdeckCaught) =>{ logUiServerCatch("ui.ui/server/services/always-on-events.js:68", __pilotdeckCaught); return  new Map(); });

    const allEvents = [];
    for (const entry of projectDirs) {
        if (!entry.isDirectory()) continue;
        const dir = resolve(projectsDir, entry.name);
        const events = await readProjectEvents(dir);
        allEvents.push(...events);
    }

    let filtered = allEvents;

    if (since) {
        const sinceMs = Date.parse(since);
        if (Number.isFinite(sinceMs)) {
            filtered = filtered.filter((e) => Date.parse(e.timestamp) >= sinceMs);
        }
    }

    filtered.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

    if (limit > 0) {
        filtered = filtered.slice(0, limit);
    }

    const events = filtered.map((event) => {
        const key = resolve(event.projectKey || '');
        const info = lookup.get(key) || {
            projectName: resolveProjectStorageId(key || 'unknown', pilotHome),
            projectDisplayName: key.split(/[\\/]/).pop() || 'Unknown',
        };
        return {
            ...event,
            projectName: info.projectName,
            projectDisplayName: info.projectDisplayName,
        };
    });

    return { events };
}
