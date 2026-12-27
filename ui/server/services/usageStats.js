import { open, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { resolvePilotHome } from '../utils/pilotPaths.js';

const timeZone = 'Asia/Shanghai';
const dayFormatter = new Intl.DateTimeFormat('sv-SE', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});

// Restores can preserve the length and mtime of a different daily log.
const fileVersion = info => [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':');

async function readDay(file, name, cached) {
    const current = await stat(file);
    if (!current.isFile()) return;
    if (cached?.version === fileVersion(current)) return cached;

    const handle = await open(file, 'r');
    try {
        // Bind the byte limit and cache identity to the same open file,
        // even if it was replaced between directory enumeration and open.
        const info = await handle.stat();
        if (!info.isFile()) return;
        const day = { date: name.slice(0, 10), tokens: 0, callCount: 0 };
        if (info.size > 0) {
            const stream = handle.createReadStream({ encoding: 'utf8', end: info.size - 1, autoClose: false });
            const lines = createInterface({ input: stream, crlfDelay: Infinity });
            try {
                for await (const line of lines) {
                    if (!/^\d+$/.test(line)) continue;
                    const tokens = Number(line);
                    if (!Number.isSafeInteger(tokens)) continue;
                    day.tokens += tokens;
                    day.callCount += 1;
                }
            } finally { lines.close(); stream.destroy(); }
        }
        return { version: fileVersion(info), day };
    } finally { await handle.close(); }
}

/** Cache daily totals; unchanged historical files are never rescanned. */
export function createUsageStatsReader(pilotHome = resolvePilotHome(), now = () => new Date()) {
    const directory = join(pilotHome, 'usage', 'daily');
    let cache = new Map();
    let inFlight;
    async function read() {
        let names;
        try { names = await readdir(directory); }
        catch (error) {
            if (error.code !== 'ENOENT') throw error;
            names = [];
        }
        const days = [];
        const nextCache = new Map();
        for (const name of names.sort()) {
            if (!/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(name)) continue;
            try {
                const entry = await readDay(join(directory, name), name, cache.get(name));
                if (!entry) continue;
                nextCache.set(name, entry);
                days.push({ ...entry.day });
            } catch (error) {
                if (error.code !== 'ENOENT') throw error;
            }
        }
        cache = nextCache;
        const timestamp = now();
        return {
            timeZone,
            today: dayFormatter.format(timestamp),
            days,
            totalTokens: days.reduce((sum, day) => sum + day.tokens, 0),
            totalCalls: days.reduce((sum, day) => sum + day.callCount, 0),
            updatedAt: timestamp.toISOString(),
        };
    }
    return () => {
        inFlight ??= read().finally(() => { inFlight = undefined; });
        return inFlight;
    };
}
