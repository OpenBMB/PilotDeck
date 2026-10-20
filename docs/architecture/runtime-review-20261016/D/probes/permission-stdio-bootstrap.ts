import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
process.env.PILOTDECK_AGENT_LOOP_FACTORY = resolve(here, "permission-stdio-sidecar.mjs");
await import(pathToFileURL(resolve(process.env.D_STDIO_SOURCE_ROOT!, "src/cli/pilotdeck-agent-loop-sidecar.ts")).href);
