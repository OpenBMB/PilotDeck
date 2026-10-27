import { mkdir } from "node:fs/promises";
import { join } from "node:path";
// A task owner holds this transaction from before claim through terminal writes.
// Recovery probes the same lock without waiting or reclaiming a live owner.
export async function withCronTaskExecutionLock(projectDir, taskId, operation) {
    const directory = join(projectDir, ".task-execution-locks");
    await mkdir(directory, { recursive: true });
    const { DatabaseSync } = await import("node:sqlite");
    const database = new DatabaseSync(join(directory, `${encodeURIComponent(taskId)}.sqlite`));
    let acquired = false;
    try {
        database.exec("PRAGMA busy_timeout = 0");
        try {
            database.exec("BEGIN IMMEDIATE");
            acquired = true;
        }
        catch (error) {
            const code = error.errcode;
            if (code === 5 || code === 6)
                return undefined;
            throw error;
        }
        return await operation();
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
}
