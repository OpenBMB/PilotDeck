import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';

test('W6 recreate dependency merge preserves explicit Context ownership and binding identity', () => {
  const source = readFileSync('src/cli/ProjectSessionFactory.ts', 'utf8');
  const ast = ts.createSourceFile('ProjectSessionFactory.ts', source, ts.ScriptTarget.Latest, true);
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === 'mergeSessionDependencies');
  assert.ok(declaration, 'execute original W6 merge function');
  const compiled = ts.transpileModule(declaration.getText(ast), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const merge = vm.runInNewContext(compiled + '\nmergeSessionDependencies;');
  const base = { context: { name: 'base' }, ownedContext: true };
  const context = { name: 'session' }, binding = {}, memory = {};
  for (const ownedContext of [true, false]) {
    const result = merge(base, { context, ownedContext, compactionModelBinding: binding, memoryModelBinding: memory });
    assert.equal(result.context, context); assert.equal(result.ownedContext, ownedContext);
    assert.equal(result.compactionModelBinding, binding); assert.equal(result.memoryModelBinding, memory);
    assert.equal(base.context.name, 'base'); assert.equal(base.ownedContext, true);
  }
  assert.equal(merge(base, {}).ownedContext, true, 'omitted ownership retains base');
  assert.equal(merge({}, { context, ownedContext: true }).ownedContext, true);
});
