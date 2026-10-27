import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import ts from 'typescript';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('/src/pilot/config/hash.ts')) return nextLoad(url, context);
    const source = readFileSync(new URL(url), 'utf8');
    const ast = ts.createSourceFile(url, source, ts.ScriptTarget.Latest, true);
    const original = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'sha256');
    assert.ok(original?.body);
    const adapted = source.slice(0, original.body.getStart(ast)) + '{ return value; }' + source.slice(original.body.end);
    const compiled = ts.transpileModule(adapted, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    return { format: 'module', source: compiled, shortCircuit: true };
  },
});
