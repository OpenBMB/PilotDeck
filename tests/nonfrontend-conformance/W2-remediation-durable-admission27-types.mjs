import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const workspace = process.cwd();
const root = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/durable-admission27-01";
const candidate = path.join(root, "candidate");
const ts = createRequire(path.join(workspace, "package.json"))("typescript");
const free = fs.statfsSync(workspace);
assert.ok(Number(free.bavail) * Number(free.bsize) >= 10 * 1024 ** 3);
assert.ok(!fs.existsSync(path.join(root, "durable-admission27-types02.json")));
const added = [];
const inspected = new Set();
const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ES2022 };
function supplement(file) {
  assert.ok(!path.isAbsolute(file) && !file.split("/").includes(".."));
  const target = path.join(candidate, file);
  if (!fs.existsSync(target)) {
    const source = path.join(workspace, file);
    const body = fs.readFileSync(source);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body, { flag: "wx" });
    assert.ok(fs.readFileSync(target).equals(body));
    added.push({ file, source, bytes: body.length, purpose: "missing type-check dependency only" });
  }
  if (inspected.has(file)) return;
  inspected.add(file);
  const source = ts.createSourceFile(target, fs.readFileSync(target, "utf8"), ts.ScriptTarget.Latest, true);
  function visit(node) {
    let specifier;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) specifier = node.moduleSpecifier.text;
    if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) specifier = node.argument.literal.text;
    if (specifier?.startsWith(".")) {
      const resolved = ts.resolveModuleName(specifier, target, options, ts.sys).resolvedModule;
      if (!resolved || /\.mjs$/.test(resolved.resolvedFileName)) {
        const current = ts.resolveModuleName(specifier, path.join(workspace, file), options, ts.sys).resolvedModule;
        if (current && current.resolvedFileName.startsWith(workspace + path.sep)) supplement(path.relative(workspace, current.resolvedFileName));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
for (const file of ["src/composition/knowledgeCoreOperations.d.mts", "src/composition/localKnowledgeRuntime.d.mts",
  "src/sandbox/SessionExecutionTracking.ts", "src/session/filesystem/ForkFileCheckpoint.ts",
  "src/sop/staffdeck/PortableSopRuntimeClient.ts", "src/web/client/webMessage.ts"]) supplement(file);
fs.writeFileSync(path.join(root, "type-supplement.json"), JSON.stringify({ added, replacesFrozenFiles: false,
  limit: "Only missing type dependencies copied from current workspace; behavior12/12 ran before this supplement against original frozen closure." }, null, 2) + "\n");
const args = [path.join(workspace, "node_modules/typescript/bin/tsc"), "--noEmit", "--target", "ES2022", "--module", "NodeNext",
  "--moduleResolution", "NodeNext", "--strict", "--esModuleInterop", "--skipLibCheck", "--jsx", "react-jsx", "--types", "node",
  "tests/nonfrontend-conformance/W2-remediation-durable-admission27.spec.ts", "tests/nonfrontend-conformance/W2-remediation-native-provenance.spec.ts"];
const env = { ...process.env, TMPDIR: path.join(root, "tmp"), PILOT_HOME: path.join(root, "home") };
delete env.NODE_OPTIONS;
const startedAt = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: "utf8", timeout: 120000, maxBuffer: 2 * 1024 ** 2 });
const output = (result.stdout ?? "") + (result.stderr ?? "");
const log = path.join(root, "durable-admission27-types02.log");
fs.writeFileSync(log, output);
const receipt = { id: "durable-admission27-types02", command: [process.execPath, ...args], cwd: candidate, startedAt,
  endedAt: new Date().toISOString(), exit: result.status, signal: result.signal, error: result.error?.message,
  log, addedFiles: added.length, typeSupplement: path.join(root, "type-supplement.json") };
fs.writeFileSync(path.join(root, "durable-admission27-types02.json"), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify(receipt));
assert.equal(result.status, 0, output.slice(-6000));
