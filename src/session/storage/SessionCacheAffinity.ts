import { createHash, randomUUID } from "node:crypto";
import { link, mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { debuglog } from "node:util";
import type { CacheAffinityContext } from "../../model/cache/CacheAffinity.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const debug = debuglog("pilotdeck-cache");

/** One lifetime per open transcript, shared by its independently scoped child agents. */
export class SessionCacheAffinity {
  private readonly keys = new Map<string, Promise<string | undefined>>();

  constructor(private readonly transcriptPath?: string) {}

  scope(owner: string, mode: CacheAffinityContext["mode"]): CacheAffinityContext {
    return {
      mode,
      keyFor: async target => {
        if (!owner) return;
        const id = createHash("sha256").update(JSON.stringify([owner, target])).digest("hex");
        const pending = this.keys.get(id);
        if (pending) {
          debug("%s reused", mode);
          return pending;
        }
        const result = this.resolve(id, mode);
        // A read-only summary must never cache a miss or initialize a new route.
        if (mode === "session") this.keys.set(id, result);
        return result;
      },
    };
  }

  private async resolve(id: string, mode: CacheAffinityContext["mode"]): Promise<string | undefined> {
    const fresh = mode === "session" ? randomUUID() : undefined;
    if (!this.transcriptPath) {
      debug("%s memory only", mode);
      return fresh;
    }
    const directory = `${this.transcriptPath}.affinity`;
    const file = join(directory, id);
    const read = async () => {
      const key = await readFile(file, "utf8");
      if (!uuid.test(key)) throw new Error("Invalid affinity key");
      debug("%s restored", mode);
      return key;
    };
    try {
      try { return await read(); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        if (!fresh) return;
      }
      await mkdir(directory, { recursive: true, mode: 0o700 });
      // Publish a complete UUID without overwriting a competing process's winner.
      const temp = join(directory, `.${randomUUID()}`);
      await writeFile(temp, fresh, { flag: "wx", mode: 0o600 });
      try {
        await link(temp, file);
        debug("%s created", mode);
        return fresh;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") return await read();
        throw error;
      } finally {
        await unlink(temp).catch(() => {});
      }
    } catch {
      // Read-only profiles and filesystems without links still get per-session affinity.
      debug("%s storage unavailable", mode);
      return fresh;
    }
  }
}
