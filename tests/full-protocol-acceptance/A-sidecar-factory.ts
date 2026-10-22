import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SidecarExecutionFactory } from "../../src/agent/modules/transport/agentLoopSidecarServer.js";

const native = await import(pathToFileURL(resolve(process.cwd(), "dist/src/cli/pilotdeck-agent-loop-default-factory.js")).href);
const factory: SidecarExecutionFactory = async input => {
  await writeFile(process.env.A_SIDECAR_PID_PATH!, String(process.pid));
  if (process.env.A_SIDECAR_LEGACY_COMPACT === "1") {
    const payload = input.request.payload as any;
    payload.hostModules.turn.methods = payload.hostModules.turn.methods.filter((method: string) => method !== "commit_compaction");
  }
  return native.createSidecarExecution(input);
};
export default factory;
