import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = path => readFileSync(path, 'utf8');
const runs = read(join(base, 'runs.jsonl')).trim().split('\n').map(JSON.parse);
const old = runs.find(row => row.run_id === 'W5-0533-host-exact-reuse-and-installed-source'); assert.ok(old);
const name = 'B client distinguishes dispatch uncertainty from local rejection and query failures';
const source = 'src/sop/execution/SopExecutionClient.ts', test = 'tests/sop/protocol-remediation-B.spec.ts';
const sourceCopy = old.comparisons.find(row => row.file === source).copy;
const testCopy = old.comparisons.find(row => row.file === test).copy;
assert.ok(readFileSync(join(cwd, source)).equals(readFileSync(sourceCopy)));
function body(file) {
  return ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true).statements.find(node =>
    ts.isExpressionStatement(node) && ts.isCallExpression(node.expression) && node.expression.arguments[0]?.text === name)?.getText();
}
assert.ok(body(join(cwd, test))); assert.equal(body(join(cwd, test)), body(testCopy));
assert.ok(readFileSync(old.original).equals(readFileSync(old.copy)));
assert.equal(statSync(old.original).mtime.toISOString(), old.original_mtime);
const line = read(old.copy).split('\n').findIndex(line => /^ok \d+ - /.test(line) && line.endsWith(name)); assert.ok(line >= 0);
const entry = { id: 'W5-2200-sop-dispatch-reuse', source, source_copy: sourceCopy, test, test_copy: testCopy,
  assertions: [name], original: old.original, copy: old.copy, original_mtime: old.original_mtime,
  anchor: { line: line + 1, text: read(old.copy).split('\n')[line] },
  clauses: ['sop/CALL/BEHAVIOR', 'sop/TYPES/BEHAVIOR', 'sop/LIFE/BEHAVIOR', 'sop/ENTITY/BEHAVIOR', 'sop/UNI-05/BEHAVIOR'],
  covered: 'Exact existing name: mutation lost transport produces unsafe RESULT_UNKNOWN with original request/run/scope recovery identity; query/preflight errors remain original; pre-aborted mutation refuses without fetch. Current native Client source and selected original test AST equal capture.',
  remaining: 'Injected fetch refusal, not native HTTP response parsing/status or complete Runtime semantics. Existing historical log retained with original result and mtime; no current whole closure.',
  behavioral_tests_rerun: false, new_selected_green_names: 0, report: 'reviews/sop-dispatch-reuse-2200.md',
  whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
const file = join(base, 'clauses.jsonl'), lines = read(file).trimEnd().split('\n');
let patch = '*** Begin Patch\n*** Add File: ' + join(base, 'reviews/sop-dispatch-reuse-2200.jsonl') + '\n+' + JSON.stringify(entry) + '\n*** Update File: ' + file + '\n';
for (const original of lines) {
  const row = JSON.parse(original); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.sop_dispatch_reuse_2200);
  row.sop_dispatch_reuse_2200 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  patch += '@@\n-' + original + '\n+' + JSON.stringify(row) + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
