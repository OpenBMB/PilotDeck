const fs = require("node:fs");
const path = require("node:path");
const cp = require("node:child_process");
const assert = require("node:assert/strict");
const localRoot = process.argv[2];
const label = process.argv[3];
assert.ok(["initial", "final"].includes(label));
const manifest = JSON.parse(fs.readFileSync(path.join(localRoot, "manifest.json")));
cp.execFileSync("scp", ["-r", `jinan40:${manifest.remoteRoot}/artifacts`, localRoot], { cwd: process.cwd() });
const evidence = JSON.parse(fs.readFileSync(path.join(localRoot, "artifacts/execution-fork.json")));
assert.equal(evidence.status, "PASS");
const processes = cp.execFileSync("ssh", ["-o", "BatchMode=yes", "jinan40", "ps -eo pid,ppid,args"], { cwd: process.cwd(), encoding: "utf8" });
const remainingMatchingProcesses = processes.split("\n").filter(line => /nsjail|pilotdeck-agent-loop-sidecar/.test(line)
  && (line.includes(manifest.remoteRoot) || line.includes(evidence.root)));
assert.deepEqual(remainingMatchingProcesses, []);
const removed = cp.spawnSync("ssh", ["-o", "BatchMode=yes", "jinan40", `test ! -e ${evidence.root}`], { cwd: process.cwd() });
assert.equal(removed.status, 0);
fs.writeFileSync(path.join(localRoot, "artifacts/cleanup.json"), JSON.stringify({ checkedAt: new Date().toISOString(),
  temporaryRoot: evidence.root, removed: true, remainingMatchingProcesses }, null, 2));
const output = path.resolve("docs/architecture/runtime-review-20261016/D/artifacts/phase1-execution-fork-hook-20261020/linux", label);
fs.mkdirSync(output, { recursive: true });
fs.cpSync(path.join(localRoot, "artifacts"), path.join(output, "artifacts"), { recursive: true });
for (const name of ["manifest.json", "files.txt"]) fs.copyFileSync(path.join(localRoot, name), path.join(output, name));
for (const file of [manifest.rootTest, "src/sandbox/SessionExecutionForks.ts", "src/sandbox/SessionExecutionProviderHost.ts", "src/sandbox/nsjail/NsjailProvider.ts"]) {
  const source = cp.execFileSync("tar", ["-xOf", path.join(localRoot, "source.tgz"), file], { cwd: process.cwd() });
  const target = path.join(output, "inputs", file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, source);
}
console.log(JSON.stringify({ output, evidence, remainingMatchingProcesses }));
