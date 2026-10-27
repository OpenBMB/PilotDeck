import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import ts from "typescript";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
assert.equal(process.cwd(), root);
const dest = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2/remediation/review-w3-projected-pure0333-01";
assert.ok(!fs.existsSync(dest));
const source = path.join(dest, "source"), emitted = path.join(dest, "emitted");
fs.mkdirSync(source, { recursive: true });
const files = ["projectedResult.ts", "resultFields.ts", "errors.ts"];
const imports = [];
for (const file of files) {
  const text = fs.readFileSync(`src/tool/protocol/${file}`, "utf8");
  fs.writeFileSync(path.join(source, file), text);
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const visit = node => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) {
      assert.ok(ts.isStringLiteral(node.moduleSpecifier));
      const specifier = node.moduleSpecifier.text;
      assert.ok(["./errors.js", "./resultFields.js"].includes(specifier), specifier);
      imports.push({ file, specifier });
    }
    assert.ok(!(ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword
      || (ts.isIdentifier(node.expression) && node.expression.text === "require"))), "no dynamic dependency");
    ts.forEachChild(node, visit);
  };
  visit(ast);
}
const program = ts.createProgram(files.map(file => path.join(source, file)), {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022, moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ["lib.es2022.d.ts"], types: [], strict: true, noEmitOnError: true, outDir: emitted,
});
const diagnostics = ts.getPreEmitDiagnostics(program);
assert.equal(diagnostics.length, 0, ts.formatDiagnosticsWithColorAndContext(diagnostics, {
  getCanonicalFileName: name => name, getCurrentDirectory: () => root, getNewLine: () => "\n",
}));
const actual = program.getSourceFiles().filter(file => !program.isSourceFileDefaultLibrary(file)).map(file => path.basename(file.fileName)).sort();
assert.deepEqual(actual, [...files].sort());
assert.equal(program.emit().emitSkipped, false);
fs.writeFileSync(path.join(emitted, "package.json"), JSON.stringify({ type: "module" }));
const code = `import { strict as assert } from 'node:assert';
import { isPilotDeckToolResultProjection as valid, assertPilotDeckToolResultProjection as check } from './projectedResult.js';
import { PILOTDECK_TOOL_ERROR_CODES as codes } from './errors.js';
const value = Object.freeze({type:'tool_call_finished',toolCallId:'',ok:false,data:Object.freeze({opaque:true})});
check(value); assert.equal(valid(value),true); assert.equal('content' in value,false);
for(const errorCode of codes) check({...value,errorCode});
for(const patch of [{errorCode:'unknown'},{resultBytes:-1},{images:Array(1)}]) assert.equal(valid({...value,...patch}),false);
console.log(JSON.stringify({coldImport:true,originalCodes:codes.length,minimalAccepted:true,invalidRejected:true}));`;
const cold = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: emitted, encoding: "utf8", timeout: 10000 });
assert.equal(cold.status, 0, cold.stdout + cold.stderr);
fs.writeFileSync(path.join(dest, "verification.json"), JSON.stringify({ actualSources: actual, imports, diagnostics: 0,
  lib: "ES2022 only; types=[]; no Node/DOM/global package resolution", cold: cold.stdout.trim(),
  candidate: source, emitted, SDK_package_review: "W5; W6 SDK128 separately cited" }, null, 2));
console.log(cold.stdout.trim());
