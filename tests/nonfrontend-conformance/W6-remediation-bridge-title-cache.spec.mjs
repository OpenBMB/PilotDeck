import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const file = 'ui/server/pilotdeck-bridge.js';
const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const node = ast.statements.find(value => ts.isFunctionDeclaration(value) && value.name?.text === 'lookupSessionTitle');
assert.ok(node);
function fixture() {
  const calls = [], values = new Map();
  const lookup = vm.runInNewContext(node.getText(ast) + '\nlookupSessionTitle;', {
    Map, JSON, _sessionTitleCache: new Map(),
    _readFirstPrompt(session, project) { calls.push([session, project]); return values.get(JSON.stringify([project, session])) ?? null; },
  });
  return { lookup, calls, put(project, session, value) { values.set(JSON.stringify([project, session]), value); } };
}
test('Bridge title cache scopes the same session identity to its selected project', () => {
  const f = fixture(); f.put('one', 'same', 'first title'); f.put('two', 'same', 'second title');
  assert.equal(f.lookup('same', 'one'), 'first title');
  assert.equal(f.lookup('same', 'two'), 'second title');
  assert.equal(f.lookup('same', 'one'), 'first title'); assert.equal(f.calls.length, 2);
});
test('Bridge title cache does not permanently retain a missing transcript prompt', () => {
  const f = fixture(); assert.equal(f.lookup('late', 'one'), null);
  f.put('one', 'late', 'arrived title'); assert.equal(f.lookup('late', 'one'), 'arrived title');
  assert.equal(f.lookup('late', 'one'), 'arrived title'); assert.equal(f.calls.length, 2);
});
test('Bridge title cache tuple retains delimiter identity and optional project scope', () => {
  const f = fixture();
  for (const [project, session, title] of [['a:b', 'c', 'one'], ['a', 'b:c', 'two'], [undefined, 'c', 'general']]) {
    f.put(project, session, title); assert.equal(f.lookup(session, project), title);
  }
  assert.equal(f.calls.length, 3);
});
