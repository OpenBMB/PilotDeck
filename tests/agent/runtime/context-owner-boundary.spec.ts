import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";
import ts from "typescript";

test("Loop authority stays behind ContextStore and declared operation adapters", () => {
  const root = join(process.cwd(), "src/agent");
  const files = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap(entry =>
    entry.isDirectory() ? files(join(directory, entry.name)) : entry.name.endsWith(".ts") ? [join(directory, entry.name)] : []);
  for (const path of files(join(root, "loop"))) {
    const name = relative(root, path);
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isNewExpression(node) && node.expression.getText(source) === "ContextStore") {
        assert.equal(name, "loop/AgentLoop.ts", `Context authority created by ${name}`);
      }
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const dependency = node.moduleSpecifier.text;
        assert.ok(!/session\/transcript\/(?:Jsonl|InMemory)TranscriptWriter/.test(dependency), `${name} imports a writer`);
        if (node.importClause?.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
          for (const binding of node.importClause.namedBindings.elements) {
            if (binding.name.text === "bindLoopContext") assert.equal(name, "loop/AgentLoop.ts");
          }
        }
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
        assert.notEqual(node.left.getText(source), "run.messages", `${name} bypasses Context owner`);
        assert.notEqual(node.left.getText(source), "run.state.messages", `${name} bypasses Context owner`);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
});
