import assert from "node:assert/strict";
import fs from "./W2-reference-archive-fs.mjs";
import path from "node:path";
import ts from "typescript";
import { spawnSync } from "node:child_process";

const workspace = process.cwd();
const sourceRoot = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/plan-todo-mc02-compat-20261026/candidate";
const sourceMeta = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W3/remediation/plan-todo-mc02-compat-20261026";
const root = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/review-w3-plan-todo-mc02-20261026";
const candidate = path.join(root, "candidate");
const free = () => { const stat = fs.statfsSync(workspace); return Number(stat.bavail) * Number(stat.bsize); };
assert.ok(free() >= 10 * 1024 ** 3, "Less than10GiB available");
assert.ok(!fs.existsSync(root), "review output already exists");
const manifest = JSON.parse(fs.readFileSync(path.join(sourceMeta, "files.json")));
const names = ["PilotDeckTodoItem", "PilotDeckTodoUpdate", "PilotDeckTodoDiagnostics", "PilotDeckTodoWriteHistoryEntry", "PilotDeckPlanTodoStateSnapshot", "PilotDeckPlanTodoMutationOptions", "PilotDeckPlanTodoStateHandle"];
const copied = [];
let bytes = 0;
for (const file of manifest) {
  assert.ok(!path.isAbsolute(file) && !file.split("/").includes(".."), file);
  const source = path.join(sourceRoot, file), target = path.join(candidate, file), body = fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body, { flag: "wx" });
  assert.ok(fs.readFileSync(target).equals(body), file);
  copied.push({ file, source, bytes: body.length }); bytes += body.length;
}
for (const dir of ["tmp", "home"]) fs.mkdirSync(path.join(root, dir), { recursive: true });
fs.symlinkSync(path.join(workspace, "node_modules"), path.join(candidate, "node_modules"), "dir");
const checks = path.join(candidate, "w2-mc02-checks"); fs.mkdirSync(checks);
const before = fs.readFileSync(path.join(sourceMeta, "tool-types-before.ts"), "utf8");
const beforeAst = ts.createSourceFile("before.ts", before, ts.ScriptTarget.Latest, true);
const definitions = beforeAst.statements.filter(node => ts.isTypeAliasDeclaration(node) && names.includes(node.name.text));
assert.equal(definitions.length, 7);
fs.writeFileSync(path.join(checks, "before-shapes.ts"), definitions.map(node => node.getText(beforeAst)).join("\n") + "\n");
const probe = [
  'import type * as Legacy from "../src/tool/protocol/types.js";',
  'import type * as Domain from "../src/plan-todo/protocol/types.js";',
  'import type * as Before from "./before-shapes.js";',
  'import type { PlanTodoPort } from "../src/plan-todo/runtime/PlanTodoPort.js";',
  'type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;',
  'type Assert<T extends true> = T;',
  ...names.flatMap(name => [`type Export_${name} = Assert<Equal<Legacy.${name}, Domain.${name}>>;`, `type Shape_${name} = Assert<Equal<Before.${name}, Domain.${name}>>;`]),
  'type ContextHandle = Assert<Equal<NonNullable<Legacy.PilotDeckToolRuntimeContext["planTodo"]>, Domain.PilotDeckPlanTodoStateHandle>>;',
  'type NativePortHandle = Assert<Equal<ReturnType<PlanTodoPort["forSession"]>, Domain.PilotDeckPlanTodoStateHandle>>;',
].join("\n") + "\n";
fs.writeFileSync(path.join(checks, "compatibility.ts"), probe);
const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext,
  strict: true, skipLibCheck: true, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX, types: ["node"], noEmit: true };
const roots = [
  "src/tool/protocol/types.ts", "src/plan-todo/protocol/types.ts", "src/plan-todo/runtime/NativePlanTodoRuntime.ts",
  "src/plan-todo/runtime/PlanTodoPort.ts", "src/plan-todo/runtime/planTodoStateHelpers.ts", "src/plan-todo/projection/PlanTodoProjection.ts",
  "src/agent/modules/capability/hostPlanTodoPort.ts", "src/tool/builtin/todoWrite.ts", "src/tool/builtin/planMode.ts",
].map(file => path.join(candidate, file)).concat(path.join(checks, "compatibility.ts"));
const program = ts.createProgram(roots, options), diagnostics = ts.getPreEmitDiagnostics(program);
fs.writeFileSync(path.join(root, "types.log"), ts.formatDiagnostics(diagnostics, { getCurrentDirectory: () => candidate,
  getCanonicalFileName: file => file, getNewLine: () => "\n" }));
assert.equal(diagnostics.length, 0, "Focused compatibility type diagnostics");
const currentTool = fs.readFileSync(path.join(candidate, "src/tool/protocol/types.ts"), "utf8");
const emitted = source => ts.transpileModule(source, { fileName: "types.ts", compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const beforeJs = fs.readFileSync(path.join(sourceMeta, "tool-types-before.js"));
const afterJs = fs.readFileSync(path.join(sourceMeta, "tool-types-after.js"));
assert.ok(beforeJs.equals(afterJs), "Frozen before/after JavaScript differs");
assert.ok(Buffer.from(emitted(before)).equals(Buffer.from(emitted(currentTool))), "Candidate transpiled JavaScript differs from preserved before");
const currentAst = ts.createSourceFile("types.ts", currentTool, ts.ScriptTarget.Latest, true);
const duplicates = currentAst.statements.filter(node => ts.isTypeAliasDeclaration(node) && names.includes(node.name.text)).map(node => node.name.text);
assert.deepEqual(duplicates, []);
for (const item of copied) assert.ok(fs.readFileSync(path.join(candidate, item.file)).equals(fs.readFileSync(item.source)), item.file);
const receipt = { id: "W2-review-W3-plan-todo-mc02-20261026", candidate, files: copied.length, bytes,
  typeAssertions: 16, diagnostics: diagnostics.length, runtimeJavascriptEqual: true, duplicateDomainDefinitions: duplicates,
  frozenBeforeAfterJavascriptEqual: true, currentCorrespondence: true, changedW3Production: ["src/tool/protocol/types.ts"],
  firstPreparationSpaceBytes: free(), minimumSpaceBytes: 10 * 1024 ** 3, noBehaviorRun: true, independentReview: true,
  wholeClausePass: false, productionAcceptance: false };
fs.writeFileSync(path.join(root, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify(receipt));
