import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../../../..");
const output = resolve(here, "../artifacts/sdk-isolated-node22");
assert.equal(Number(process.versions.node.split(".")[0]), 22);
assert(!existsSync(output), "Preserve existing SDK build evidence.");
await mkdir(output);
const sdk = resolve(root, "packages/sdk");
const packageJson = JSON.parse(await readFile(resolve(sdk, "package.json"), "utf8"));
const compiler = resolve(root, "node_modules/typescript/bin/tsc");
const args = [compiler, "-p", resolve(sdk, "tsconfig.json"), "--outDir", resolve(output, "dist"), "--listEmittedFiles"];
const env = { ...process.env };
delete env.NODE_OPTIONS;
const child = spawn(process.execPath, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
const finished = new Promise((resolveExit, reject) => {
  child.once("error", reject);
  child.once("exit", (code, signal) => resolveExit({ code, signal }));
});
let stdout = "";
let stderr = "";
child.stdout.on("data", data => { stdout += data; });
child.stderr.on("data", data => { stderr += data; });
const exit = await finished;
await writeFile(resolve(output, "compiler.stdout.log"), stdout);
await writeFile(resolve(output, "compiler.stderr.log"), stderr);
const report = { node: process.version, pid: process.pid, executable: process.execPath,
  compiler: { executable: process.execPath, args, pid: child.pid, ...exit },
  packageExports: packageJson.exports, emittedFiles: stdout.split("\n").filter(line => line.startsWith("TSFILE: ")).map(line => line.slice(8)),
  method: "Direct Node 22 TypeScript compiler; fresh D-only outDir; no package lifecycle scripts or shared dist writes",
  sourceModules: {}, builtModules: {}, importErrors: {} };
if (exit.code === 0) {
  const api = await import(pathToFileURL(resolve(output, "dist/index.js")));
  report.queryType = typeof api.query;
  report.entityExports = Object.keys(api).filter(name => /entit/i.test(name));
  for (const name of ["entities", "execution-entities"]) {
    report.sourceModules[name] = existsSync(resolve(sdk, "src", name + ".ts"));
    report.builtModules[name] = existsSync(resolve(output, "dist", name + ".js"));
    try { await import(pathToFileURL(resolve(output, "dist", name + ".js"))); }
    catch (error) { report.importErrors[name] = { code: error.code, message: error.message }; }
  }
}
await writeFile(resolve(output, "result.json"), JSON.stringify(report, null, 2) + "\n");
assert.equal(exit.code, 0, stderr || stdout);
assert(report.emittedFiles.every(path => path.startsWith(output + "/")));
assert.equal(report.queryType, "function");
assert.deepEqual(report.entityExports, []);
for (const name of ["entities", "execution-entities"]) {
  assert.equal(report.sourceModules[name], false);
  assert.equal(report.builtModules[name], false);
  assert.equal(report.importErrors[name].code, "ERR_MODULE_NOT_FOUND");
}
console.log(JSON.stringify(report, null, 2));
