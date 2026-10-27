import { mkdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
const mutationTails = new Map();
/**
 * Serialize JSON/file-store mutations in one process and across processes.
 * SQLite owns recovery when a writer exits without releasing the transaction.
 */
export async function withStoreWriteLock(rootDir, mutation, timeoutMs = 30_000) {
    await mkdir(rootDir, { recursive: true });
    const key = await realpath(rootDir);
    const previous = mutationTails.get(key) ?? Promise.resolve();
    const operation = previous.then(async () => {
        const { DatabaseSync } = await import("node:sqlite");
        const database = new DatabaseSync(join(key, ".store-write-lock.sqlite"));
        let acquired = false;
        try {
            database.exec("PRAGMA busy_timeout = 0");
            const deadline = performance.now() + timeoutMs;
            for (;;) {
                try {
                    database.exec("BEGIN IMMEDIATE");
                    acquired = true;
                    break;
                }
                catch (error) {
                    const code = error.errcode;
                    if (code !== 5 && code !== 6)
                        throw error;
                    if (performance.now() >= deadline) {
                        throw new Error(`Timed out waiting for store write lock: ${key}`, { cause: error });
                    }
                    await delay(10);
                }
            }
            return await mutation();
        }
        finally {
            try {
                if (acquired)
                    database.exec("ROLLBACK");
            }
            finally {
                database.close();
            }
        }
    });
    const tail = operation.then(() => undefined, () => undefined);
    mutationTails.set(key, tail);
    try {
        return await operation;
    }
    finally {
        if (mutationTails.get(key) === tail)
            mutationTails.delete(key);
    }
}
