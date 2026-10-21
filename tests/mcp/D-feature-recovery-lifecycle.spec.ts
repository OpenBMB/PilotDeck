import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SessionMcpRuntimeRegistry } from "../../src/mcp/runtime/SessionMcpRuntimeRegistry.js";
import { McpRuntime } from "../../src/mcp/runtime/McpRuntime.js";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

test("recovery and global shutdown both wait for the retiring MCP runtime", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  const stopping = deferred();
  const started = deferred();
  let stops = 0;
  const old = registry.register("load", { async stop() { stops++; started.resolve(); await stopping.promise; } });
  const first = old.dispose();
  await started.promise;
  assert.equal(old.dispose(), first, "duplicate close must return the same completion boundary");
  let replacementStops = 0;
  registry.register("load", { async stop() { replacementStops++; } });
  const global = registry.dispose();
  let finished = false;
  void global.then(() => { finished = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(finished, false);
  assert.equal(registry.size, 1, "retiring runtime remains tracked until stop settles");
  stopping.resolve();
  await Promise.all([first, global]);
  assert.equal(stops, 1);
  assert.equal(replacementStops, 1);
  assert.equal(registry.size, 0);
});

test("failed MCP cleanup remains visible to repeated and global callers", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  const stopping = deferred();
  const failure = new Error("MCP stop failed");
  const registration = registry.register("failed-load", { async stop() { await stopping.promise; throw failure; } });
  const local = assert.rejects(registration.dispose(), failure);
  const duplicate = assert.rejects(registration.dispose(), failure);
  const global = assert.rejects(registry.dispose(), failure);
  stopping.resolve();
  await Promise.all([local, duplicate, global]);
  assert.equal(registry.size, 1, "failed stop remains tracked rather than claiming resource release");
  assert.equal(registry.state, "disposed");
  await assert.rejects(registry.dispose(), failure);
});

test("global shutdown after an earlier failed local close preserves the cleanup failure", async () => {
  const registry = new SessionMcpRuntimeRegistry();
  const failure = new Error("MCP stop failed before shutdown");
  const registration = registry.register("failed-load", { async stop() { throw failure; } });
  await assert.rejects(registration.dispose(), failure);
  assert.equal(registry.size, 1);
  await assert.rejects(registry.dispose(), failure);
});

test("real stdio recovery releases the old process while the replacement remains callable", async () => {
  const root = await mkdtemp(join(tmpdir(), "pilotdeck-D-mcp-load-"));
  const registry = new SessionMcpRuntimeRegistry();
  const fixture = fileURLToPath(new URL(`../fixtures/D-feature-mcp-server${import.meta.url.endsWith(".ts") ? ".ts" : ".js"}`, import.meta.url));
  const args = fixture.endsWith(".ts") ? ["--import", import.meta.resolve("tsx"), fixture] : [fixture];
  const alive = (pid: number) => {
    try { process.kill(pid, 0); return true; } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
      throw error;
    }
  };
  const create = async (name: string) => {
    const pidFile = join(root, name);
    const runtime = new McpRuntime([{ id: name, transport: "stdio", command: process.execPath,
      args: [...args, pidFile], env: { NODE_OPTIONS: "" }, perSession: true }]);
    const registration = registry.register("load", runtime);
    assert.equal((await runtime.start())[0]?.status, "ready");
    const discovered = await runtime.discoverTools({ serverIds: [name] });
    assert.equal(discovered.servers[0]?.tools[0]?.toolName, "marker");
    return { runtime, registration, pid: Number(await readFile(pidFile, "utf8")) };
  };
  try {
    const old = await create("old");
    const next = await create("replacement");
    assert.equal(alive(old.pid), true);
    assert.equal(alive(next.pid), true);
    await old.registration.dispose();
    assert.equal(alive(old.pid), false);
    assert.equal(alive(next.pid), true);
    assert.ok(await next.runtime.callTool("replacement", "marker", {}));
    await registry.dispose();
    assert.equal(alive(next.pid), false);
    assert.equal(registry.size, 0);
  } finally {
    await registry.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
