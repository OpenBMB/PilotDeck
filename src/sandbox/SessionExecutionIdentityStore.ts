import { randomUUID } from "node:crypto";
import { link, mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";

export type SessionExecutionIdentity = {
  sessionKey: string;
  projectRoot: string;
  providerId: string;
  storageRoot: string;
  sandboxKey: string;
  generation: number;
  revision: string;
  instanceName: string;
};

export interface SessionExecutionIdentityStore {
  acquire(sessionKey: string): Promise<{
    read(): Promise<SessionExecutionIdentity | undefined>;
    write(identity: SessionExecutionIdentity): Promise<void>;
    release(): Promise<void>;
  }>;
}

/** A single-host lease. Persist before remote creation so crash recovery can delete it. */
export class FileSessionExecutionIdentityStore implements SessionExecutionIdentityStore {
  constructor(private readonly directory: string) {}

  async acquire(sessionKey: string) {
    await mkdir(this.directory, { recursive: true, mode: 0o700 });
    if (!sessionKey) throw new Error("Session execution requires a session key");
    const key = Buffer.from(sessionKey).toString("hex");
    // Session keys may include paths and exceed a filename's length.
    const index = join(this.directory, "identities");
    await mkdir(index, { recursive: true });
    const bucket = key.match(/.{1,120}/g) ?? ["empty"];
    const directory = join(index, ...bucket);
    await mkdir(directory, { recursive: true });
    const lock = join(directory, "lease");
    const claim = join(directory, `${randomUUID()}.claim`);
    const recovery = join(directory, "recovering");
    let recovering = false;
    const token = randomUUID();
    const file = await open(claim, "wx", 0o600);
    try { await file.writeFile(JSON.stringify({ pid: process.pid, token })); await file.sync(); }
    finally { await file.close(); }
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await link(claim, lock);
          break;
        } catch (error) {
          if (!hasCode(error, "EEXIST") || attempt > 1) throw error;
          const owner = JSON.parse(await readFile(lock, "utf8")) as { pid: number; token?: string };
          if (!Number.isSafeInteger(owner.pid) || owner.pid < 1) throw new Error("Invalid execution lease");
          try { process.kill(owner.pid, 0); }
          catch (failure) {
            if (!hasCode(failure, "ESRCH")) throw failure;
            // Only one contender may remove the stale lease. A crashed recovery
            // marker fails closed rather than removing a newer owner's lease.
            await mkdir(recovery);
            recovering = true;
            const current = JSON.parse(await readFile(lock, "utf8")) as { pid: number; token?: string };
            if (current.pid !== owner.pid || current.token !== owner.token) {
              throw new Error("Execution lease changed during recovery");
            }
            await rm(lock);
            continue;
          }
          throw new Error("Session execution is owned by another live Gateway");
        }
      }
    } finally {
      await rm(claim, { force: true });
      if (recovering) await rm(recovery, { recursive: true });
    }
    const destination = join(directory, "identity.json");
    return {
      async read(): Promise<SessionExecutionIdentity | undefined> {
        try {
          const value = JSON.parse(await readFile(destination, "utf8")) as SessionExecutionIdentity;
          if (value.sessionKey !== sessionKey || !/^[a-zA-Z0-9_-]{1,128}$/.test(value.sandboxKey)
            || !Number.isSafeInteger(value.generation) || value.generation < 1
            || !/^pd-[a-f0-9]{16}$/.test(value.instanceName) || !value.revision
            || !value.projectRoot || !value.providerId || !value.storageRoot) throw new Error("Invalid execution identity");
          return value;
        } catch (error) { if (hasCode(error, "ENOENT")) return undefined; throw error; }
      },
      async write(value: SessionExecutionIdentity) {
        const temporary = join(directory, `${randomUUID()}.tmp`);
        try {
          const file = await open(temporary, "wx", 0o600);
          try { await file.writeFile(JSON.stringify(value)); await file.sync(); }
          finally { await file.close(); }
          await rename(temporary, destination);
        } finally { await rm(temporary, { force: true }); }
      },
      async release() {
        const current = JSON.parse(await readFile(lock, "utf8")) as { token?: string };
        if (current.token !== token) throw new Error("Execution lease ownership changed");
        await rm(lock);
      },
    };
  }
}

function hasCode(error: unknown, code: string): boolean {
  return !!error && typeof error === "object" && "code" in error && error.code === code;
}
