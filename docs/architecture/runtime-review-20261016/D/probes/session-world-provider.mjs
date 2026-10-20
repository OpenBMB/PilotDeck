import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const { createNodeExecutionWorldBundle } = await import(pathToFileURL(resolve(root, "src/tool/execution-world/ExecutionWorldBundle.ts")));

export function createAuditSessionProvider(directory, sandboxMode, writeFault, afterWrite) {
  assert(directory.startsWith(resolve(here, "../artifacts") + "/"));
  assert(["workspace-write", "read-only"].includes(sandboxMode));
  assert(writeFault === undefined || ["before-write", "after-write"].includes(writeFault));
  const state = {sandboxMode, writeFault, bindings: [], lifecycle: [], writes: []};
  const handles = [];
  const provider = {
    id: "D-audit-native-session-world", contractVersion: 1,
    async probe() {
      state.lifecycle.push({kind: "probe"});
      return {ready: true, providerId: provider.id};
    },
    async createSession(binding) {
      state.bindings.push(structuredClone(binding));
      for (const path of Object.values(binding.storage)) {
        assert(resolve(path).startsWith(directory + "/"));
        await mkdir(path, {recursive: true});
      }
      state.lifecycle.push({kind: "create", sandboxKey: binding.sandboxKey, generation: binding.generation});
      const world = createNodeExecutionWorldBundle({projectRoot: binding.storage.workspace,
        workspaceRoot: binding.storage.workspace, sandboxMode});
      const originalWrite = world.fs.writeText;
      world.fs.writeText = async (...args) => {
        const entry = {path: args[0], content: args[1], options: args[2]};
        state.writes.push(entry);
        try {
          if (writeFault === "before-write") throw new Error("D injected filesystem completion unavailable");
          const value = await originalWrite.apply(world.fs, args);
          entry.result = value;
          if (afterWrite) {
            entry.readbackBeforeBarrier = await readFile(args[0], "utf8");
            await afterWrite({entry, state});
          }
          if (writeFault === "after-write") {
            entry.readbackBeforeFailure = await readFile(args[0], "utf8");
            throw new Error("D injected filesystem completion unavailable");
          }
          return value;
        }
        catch (error) { entry.error = {code: error.code, message: error.message}; throw error; }
      };
      let disposal;
      const handle = {sandboxKey: binding.sandboxKey, generation: binding.generation, guestCwd: "/workspace",
        hostWorkspaceRoot: binding.storage.workspace, world,
        async stop(reason) {state.lifecycle.push({kind: "stop", reason}); await handle.dispose();},
        dispose() {return disposal ??= (async () => {state.lifecycle.push({kind: "handle-dispose"}); await world.dispose();})();},
      };
      handles.push(handle);
      return handle;
    },
    async dispose() {
      state.lifecycle.push({kind: "provider-dispose"});
      await Promise.all(handles.map(handle => handle.dispose()));
    },
  };
  return {provider, state};
}
