import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = "/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck";
const out = "/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W2";
if (process.cwd() !== root) throw new Error("W2 requires its fixed worktree");
const scope = JSON.parse(fs.readFileSync("docs/plan/nonfrontend-conformance/W2/scope.json", "utf8"));
const historical = "/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/candidate-09";
const rows = [];
for (const item of scope.files) {
  const raw = fs.readFileSync(item.path, "utf8");
  const source = ts.createSourceFile(item.path, raw, ts.ScriptTarget.Latest, true,
    item.path.endsWith(".js") ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const symbols = [], imports = [], writes = [], boundaries = [], assertions = [], tests = [];
  const location = node => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const snippet = node => node.getText(source).replace(/\s+/g, " ").slice(0, 220);
  function visit(node) {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) imports.push({ line: location(node), from: node.moduleSpecifier.text });
    }
    if ((ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isClassDeclaration(node)
      || ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name) {
      symbols.push({ line: location(node), kind: ts.SyntaxKind[node.kind], name: node.name.getText(source) });
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment
      && node.operatorToken.kind <= ts.SyntaxKind.LastAssignment) writes.push({ line: location(node), expression: snippet(node) });
    if (ts.isCallExpression(node)) {
      const name = node.expression.getText(source);
      if (/(^|\.)(test|it|describe)$/.test(name)) tests.push({ line: location(node), title: node.arguments[0] && snippet(node.arguments[0]) });
      if (/^assert\./.test(name)) assertions.push({ line: location(node), expression: snippet(node) });
      if (/(emit|observe|append|commit|save|persist|write|spawn|fetch|request|stream|complete|dispose|close|cancel|abort|set|delete|clear|register|flush|transaction|exec|prepare|run|rename|unlink)/i.test(name)) {
        boundaries.push({ line: location(node), call: name, expression: snippet(node) });
      }
    }
    ts.forEachChild(node, visit);
  }
  if (/\.(?:[cm]?js|tsx?)$/.test(item.path)) visit(source);
  const old = path.join(historical, item.path);
  const oldExists = fs.existsSync(old);
  const generated = item.path.includes("/edgeclaw-memory-core/lib/");
  const generatedPath = generated ? path.join(out, "vendor-build01/lib", item.path.split("/edgeclaw-memory-core/lib/")[1]) : undefined;
  const generatedEqual = generated && fs.existsSync(generatedPath) ? fs.readFileSync(generatedPath).equals(fs.readFileSync(item.path)) : undefined;
  rows.push({ path: item.path, owner: item.primary_owner, inventoryLines: item.line_count,
    actualLines: raw.split("\n").length - (raw.endsWith("\n") ? 1 : 0),
    symbols, imports, writes, boundaries, tests, assertions,
    historical: { candidate: "candidate-09", available: oldExists, byteEqual: oldExists ? fs.readFileSync(old).equals(fs.readFileSync(item.path)) : false, passInherited: false },
    ...(generated ? { generated: { emittedFrom: item.path.replace("/lib/", "/src/").replace(/(?:\.d)?\.js$|\.d\.ts$/, ".ts"), byteEqual: generatedEqual } } : {}),
  });
}
fs.writeFileSync(path.join(out, "structural-index.jsonl"), rows.map(row => JSON.stringify(row)).join("\n") + "\n");
const summary = { files: rows.length, lines: rows.reduce((n,r) => n+r.inventoryLines,0),
  historicalEqual: rows.filter(r => r.historical.byteEqual).length,
  historicalMissing: rows.filter(r => !r.historical.available).length,
  generated: rows.filter(r => r.generated).length, generatedEqual: rows.filter(r => r.generated?.byteEqual).length,
  generatedDifferent: rows.filter(r => r.generated && !r.generated.byteEqual).map(r => r.path),
  methods: rows.reduce((n,r) => n+r.symbols.length,0), writes: rows.reduce((n,r) => n+r.writes.length,0),
  calls: rows.reduce((n,r) => n+r.boundaries.length,0), assertions: rows.reduce((n,r) => n+r.assertions.length,0) };
fs.writeFileSync(path.join(out, "structural-summary.json"), JSON.stringify(summary,null,2)+"\n");
console.log(JSON.stringify(summary,null,2));
