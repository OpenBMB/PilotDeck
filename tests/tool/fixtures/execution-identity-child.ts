import { SessionExecutionManager } from "../../../src/sandbox/SessionExecutionManager.js";
import { FileSessionExecutionIdentityStore } from "../../../src/sandbox/SessionExecutionIdentityStore.js";
import type { SessionExecutionHandle } from "../../../src/sandbox/SessionExecutionProvider.js";

const [directory, mode] = process.argv.slice(2);
const recovered: string[] = [];
const manager = new SessionExecutionManager({
  storageRoot: "/remote/private",
  identityStore: new FileSessionExecutionIdentityStore(directory),
  resolveConfiguration: async () => ({ revision: "1", isolation: { network: "deny" } }),
  provider: {
    id: "fixture", contractVersion: 1,
    probe: async () => ({ ready: true, providerId: "fixture" }),
    async recoverSession(name) { recovered.push(name); },
    async createSession(binding) {
      if (mode === "crash-creating") process.exit(19);
      process.stdout.write(JSON.stringify({ binding, recovered }) + "\n");
      return { async dispose() {} } as SessionExecutionHandle;
    },
    async dispose() {},
  },
});
await manager.acquire({ sessionKey: "process-session", projectRoot: "/project" });
if (mode === "crash-active") process.exit(19);
await manager.dispose();
