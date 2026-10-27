import { after } from "node:test";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { FileRunRegistry } from "../../src/gateway/run/RunRegistry.js";

type Trace = { order: number; event: string; operation: string; path?: string; code?: string; pending?: string[]; stack?: string };
const trace: Trace[] = [];
const pending = new Set<string>();
const completions = new Set<Promise<void>>();
const restores: (() => void)[] = [];
let operationId = 0;
const relevant = (value: unknown): value is string => typeof value === "string" && value.includes("E-sdk-B-permission-release-");
const record = (entry: Omit<Trace, "order">) => trace.push({ order: trace.length + 1, ...entry });

// Preserve original effects/errors; wrappers add no gates, timers, or retries.
for (const name of ["initialize", "acquireFileLock", "persist", "markOrphansInterrupted"] as const) {
  const prototype = FileRunRegistry.prototype as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const original = prototype[name];
  prototype[name] = async function (...args) {
    const path = (this as unknown as { path: string }).path;
    if (!relevant(path)) return original.apply(this, args);
    const operation = `registry.${name}:${++operationId}`;
    let finish!: () => void;
    const completion = new Promise<void>(resolve => { finish = resolve; });
    completions.add(completion);
    pending.add(operation);
    record({ event: "enter", operation, path });
    try {
      const result = await original.apply(this, args);
      record({ event: "resolve", operation, path });
      return result;
    } catch (error) {
      record({ event: "reject", operation, path, code: (error as NodeJS.ErrnoException).code });
      throw error;
    } finally { pending.delete(operation); completions.delete(completion); finish(); }
  };
  restores.push(() => { prototype[name] = original; });
}

const methods = fs as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;
for (const name of ["mkdir", "open", "writeFile", "rename", "unlink", "rm"] as const) {
  const original = methods[name];
  methods[name] = async function (...args) {
    const path = args[0];
    if (!relevant(path)) return original.apply(this, args);
    const operation = `fs.${name}:${++operationId}`;
    record({ event: "enter", operation, path, pending: [...pending],
      ...(name === "mkdir" || name === "open" || name === "rm" ? { stack: new Error().stack } : {}) });
    try {
      const result = await original.apply(this, args);
      record({ event: "resolve", operation, path, pending: [...pending] });
      return result;
    } catch (error) {
      record({ event: "reject", operation, path, code: (error as NodeJS.ErrnoException).code, pending: [...pending] });
      throw error;
    }
  };
  restores.push(() => { methods[name] = original; });
}
syncBuiltinESMExports();

after(async () => {
  const pendingAtFixtureEnd = [...pending];
  await Promise.all([...completions]);
  for (const restore of restores.reverse()) restore();
  syncBuiltinESMExports();
  for (const entry of trace) console.log(`W4_NATIVE_CLEANUP_TRACE ${JSON.stringify(entry)}`);
  console.log(`W4_NATIVE_CLEANUP_PENDING ${JSON.stringify({ pendingAtFixtureEnd, pendingAfterDrain: [...pending] })}`);
});

await import("../agent/runtime/B-remediation-permission-release.spec.js");
