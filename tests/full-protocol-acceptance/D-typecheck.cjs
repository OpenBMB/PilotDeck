const ts = require("typescript");
const path = require("node:path");
const fs = require("node:fs");
const entries = ["D-gateway-query.spec.ts", "D-persistence-matrix.spec.ts", "D-mcp-http.spec.ts", "D-interaction-worker.ts",
  "D-interaction-cold.spec.ts", "D-lsp.spec.ts", "D-final-profile.spec.ts"];
const roots = entries.map(name => path.resolve(__dirname, name));
const config = ts.readConfigFile(path.resolve("tsconfig.json"), ts.sys.readFile);
if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, process.cwd());
const program = ts.createProgram(roots, { ...parsed.options, noEmit: true, declaration: false });
const diagnostics = ts.getPreEmitDiagnostics(program).map(item => {
  const position = item.file && item.start !== undefined ? item.file.getLineAndCharacterOfPosition(item.start) : undefined;
  return { file: item.file?.fileName, line: position ? position.line + 1 : undefined, code: item.code,
    entry: item.file ? roots.includes(path.resolve(item.file.fileName)) : false,
    message: ts.flattenDiagnosticMessageText(item.messageText, "\n") };
});
const report = { entries, strict: parsed.options.strict, noEmit: true,
  entryDiagnostics: diagnostics.filter(item => item.entry).length,
  dependencyDiagnostics: diagnostics.filter(item => !item.entry).length, diagnostics };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
process.exitCode = diagnostics.length ? 1 : 0;
