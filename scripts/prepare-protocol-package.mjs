import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";

const [sourceArg, outputArg] = process.argv.slice(2);
if (!sourceArg || !outputArg) throw new Error("Usage: node scripts/prepare-protocol-package.mjs built-source new-output-directory");
const source = resolve(sourceArg); const output = resolve(outputArg);
await mkdir(output);
const root = JSON.parse(await readFile(join(source, "package.json"), "utf8"));
const sdk = JSON.parse(await readFile(join(source, "packages/sdk/package.json"), "utf8"));
const memory = JSON.parse(await readFile(join(source, "src/context/memory/edgeclaw-memory-core/package.json"), "utf8"));
const dependencies = { ...root.dependencies, "@pilotdeck/sdk": sdk.version, "edgeclaw-memory-core": memory.version };
await cp(join(source, "dist/src"), join(output, "dist/src"), { recursive: true });
await cp(join(source, "src/extension/plugins/builtin"), join(output, "dist/src/extension/plugins/builtin"), { recursive: true });
await cp(join(source, "ui/server"), join(output, "dist/ui/server"), { recursive: true });
await cp(join(source, "skills"), join(output, "dist/skills"), { recursive: true });
await mkdir(join(output, "node_modules/@pilotdeck"), { recursive: true });
await cp(join(source, "packages/sdk/dist"), join(output, "node_modules/@pilotdeck/sdk/dist"), { recursive: true });
await writeFile(join(output, "node_modules/@pilotdeck/sdk/package.json"), JSON.stringify(sdk, null, 2));
await cp(join(source, "src/context/memory/edgeclaw-memory-core/lib"), join(output, "node_modules/edgeclaw-memory-core/lib"), { recursive: true });
await writeFile(join(output, "node_modules/edgeclaw-memory-core/package.json"), JSON.stringify(memory, null, 2));
await cp(join(source, "packages/protocols/README.md"), join(output, "README.md"));
await writeFile(join(output, "package.json"), JSON.stringify({ name: "@pilotdeck/protocols", version: root.version,
  description: "PilotDeck ACP and A2A protocol commands", type: "module", engines: root.engines,
  bin: { "pilotdeck-acp": "dist/src/cli/pilotdeck-acp.js", "pilotdeck-a2a": "dist/src/cli/pilotdeck-a2a.js" },
  files: ["dist", "README.md"], dependencies, bundledDependencies: ["@pilotdeck/sdk", "edgeclaw-memory-core"],
}, null, 2));
console.log(JSON.stringify({ output, bundled: ["@pilotdeck/sdk", "edgeclaw-memory-core"], commands: ["pilotdeck-acp", "pilotdeck-a2a"] }));
