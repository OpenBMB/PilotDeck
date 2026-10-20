import assert from "node:assert/strict";
import { appendFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const directory = resolve(process.env.D_STDIO_DIRECTORY);
const root = resolve(process.env.D_STDIO_SOURCE_ROOT);
assert(directory.startsWith(resolve(here, "../artifacts") + "/"));
const lifecycle = { pid: process.pid, ppid: process.ppid, node: process.version, sourceRoot: root };
const suffix = process.env.D_STDIO_PID_LOGS === "1" ? `-${process.pid}` : "";
writeFileSync(resolve(directory, `stdio-lifecycle${suffix}.json`), JSON.stringify(lifecycle, null, 2) + "\n");
process.on("exit", exitCode => writeFileSync(resolve(directory, `stdio-lifecycle${suffix}.json`), JSON.stringify({ ...lifecycle, exitCode }, null, 2) + "\n"));

export default async function createExecution(input) {
  const { createSidecarExecution } = await import(pathToFileURL(resolve(root, "src/cli/pilotdeck-agent-loop-default-factory.ts")));
  const record = value => appendFileSync(resolve(directory, `stdio-module-calls${suffix}.jsonl`), JSON.stringify({ pid: process.pid, ...value }) + "\n");
  record({ kind: "execute", operationId: input.request.operationId, requestId: input.request.requestId });
  return createSidecarExecution({ ...input, callModule: async call => {
    record({ kind: "request", call });
    try {
      const response = await input.callModule(call);
      record({ kind: "response", requestId: call.requestId, response });
      return response;
    } catch (error) {
      record({ kind: "rejected", requestId: call.requestId, error: String(error) });
      throw error;
    }
  } });
}

