import fs from "node:fs";
import path from "node:path";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const base = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation";
if (process.cwd() !== root) throw new Error("Wrong W2 worktree");
const source = "src/context/memory/edgeclaw-memory-core";
const emitted = path.join(base, process.argv[2], "lib");
const packageDirectory = process.argv[3] ?? "isolated-package";
if (!/^[a-zA-Z0-9-]+$/.test(packageDirectory)) throw new Error("Invalid package directory");
const installed = path.join(base, packageDirectory, "node_modules/edgeclaw-memory-core");
if (fs.existsSync(installed)) throw new Error("Use fresh isolated package path");
const scope = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/remediation/W2-scope.json"));
const mappings = [];
for (const file of scope.write_existing_files.filter(file => file.startsWith(source + "/lib/"))) {
  const relative = file.slice((source + "/lib/").length);
  const input = path.join(emitted, relative);
  fs.copyFileSync(input, file);
  mappings.push({ source: input, tracked: file, equal: fs.readFileSync(input).equals(fs.readFileSync(file)) });
}
fs.mkdirSync(installed, { recursive: true });
fs.copyFileSync(path.join(source, "package.json"), path.join(installed, "package.json"));
fs.cpSync(path.join(source, "lib"), path.join(installed, "lib"), { recursive: true });
fs.writeFileSync(path.join(base, `${packageDirectory}-generated-mapping.json`), JSON.stringify({ mappings, installed, mode: "isolated tsc -> tracked owned lib -> isolated installed copy; no shared node_modules or dependency changes" }, null, 2));
console.log(JSON.stringify({ outputs: mappings.length, allEqual: mappings.every(row => row.equal), installed }));
