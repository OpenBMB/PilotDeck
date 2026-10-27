import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const directory = join(source, 'docs/plan/nonfrontend-conformance/W6');
const json = name => JSON.parse(readFileSync(join(directory, name), 'utf8'));
const jsonl = name => readFileSync(join(directory, name), 'utf8').trim().split('\n').map(JSON.parse);
const unique = (rows, field) => {
  assert.equal(new Set(rows.map(row => row[field])).size, rows.length, `duplicate ${field}`);
};
const scope = json('scope.json');
const checkpoint = json('checkpoint.json');
const coverage = jsonl('coverage.jsonl');
const matrix = jsonl('matrix.jsonl');
const methods = json('method-evidence.json');
const emittedMethods = jsonl('method-matrix.jsonl');
const runs = jsonl('runs.jsonl');
const requirements = jsonl('subrequirements.jsonl');
const crossOwner = json('cross-owner-evidence.json').references;
const cards = json('module-cards.json');
const requirementSummary = json('requirement-summary.json');
const verification = json('verification.json');
unique(scope.files, 'path');
unique(coverage, 'path');
unique(matrix, 'id');
unique(methods, 'id');
unique(runs, 'id');
unique(requirements, 'id');
unique(crossOwner, 'id');
unique(cards, 'module_id');
assert.equal(scope.files.length, 1191);
assert.equal(matrix.length, 223);
assert.equal(cards.length, 11);
assert.equal(requirementSummary.parents, matrix.length);
assert.equal(requirementSummary.subrequirements, requirements.length);
assert.equal(verification.methods, methods.length);
assert.equal(verification.runs, runs.length);
assert.equal(verification.module_acceptances, 0);
assert.equal(verification.independent_signoffs, 0);
assert.deepEqual(verification.source_comparison.different, []);
assert.deepEqual(verification.source_comparison.missing, []);
assert.deepEqual(new Set(coverage.map(row => row.path)), new Set(scope.files.map(row => row.path)));
assert.deepEqual(emittedMethods.map(row => row.id), methods.map(row => row.id));
const parentIds = new Set(matrix.map(row => row.id));
assert.deepEqual(new Set(requirements.map(row => row.parent)), parentIds);
for (const row of requirements) {
  assert.ok(parentIds.has(row.parent));
  assert.notEqual(row.disposition, 'PASS');
  for (const method of row.related_named_methods) assert.ok(methods.some(item => item.id === method));
  for (const path of row.source.split(';').map(value => value.trim())) assert.ok(existsSync(join(source, path)), `missing requirement source ${path}`);
}
for (const item of crossOwner) {
  for (const parent of item.parents) assert.ok(parentIds.has(parent));
  for (const key of ['finding', 'handoff', 'completion', 'evidence_catalog', 'run_catalog']) {
    if (item[key]) assert.ok(existsSync(join(source, item[key])), `missing cross-owner ${item[key]}`);
  }
  for (const log of item.logs ?? []) assert.ok(existsSync(log));
}
const runIds = new Set(runs.map(row => row.id));
const findings = readFileSync(join(directory, 'findings.md'), 'utf8');
for (const method of methods) {
  for (const parent of method.parents) assert.ok(parentIds.has(parent), `${method.id}: missing parent ${parent}`);
  assert.ok(runIds.has(method.run), `${method.id}: missing run ${method.run}`);
  for (const test of method.test.split(';').map(value => value.trim())) {
    assert.ok(existsSync(join(source, test.split(':')[0])), `${method.id}: missing test ${test}`);
  }
  for (const path of method.source.split(';').map(value => value.trim())) {
    assert.ok(existsSync(join(source, path.split(':')[0])), `${method.id}: missing source ${path}`);
  }
  if (method.finding) assert.ok(findings.includes(`## ${method.finding} `), `missing finding ${method.finding}`);
}
for (const parent of matrix) {
  assert.notEqual(parent.status, 'PASS');
  for (const run of parent.runs) assert.ok(runIds.has(run), `${parent.id}: missing run ${run}`);
  for (const method of parent.method_rows) assert.ok(methods.some(row => row.id === method && row.parents.includes(parent.id)));
  for (const finding of parent.findings) assert.ok(findings.includes(`## ${finding} `));
  for (const reference of parent.cross_owner_refs ?? []) assert.ok(crossOwner.some(item => item.id === reference));
}
for (const run of runs) {
  assert.ok(existsSync(run.log), `missing log ${run.id}`);
  assert.equal(run.candidate, checkpoint.candidate);
}
const counts = {};
for (const row of coverage) {
  counts[row.review_status] = (counts[row.review_status] ?? 0) + 1;
  assert.equal(row.candidate, checkpoint.candidate);
  assert.equal(row.acceptance, 'NOT_CERTIFIED');
}
assert.deepEqual(counts, checkpoint.coverage);
assert.equal(checkpoint.commands, runs.length);
assert.ok(['active', 'complete'].includes(checkpoint.goal));
if (checkpoint.goal === 'complete') {
  assert.equal(json('completion.json').goalReceipt.goal.status, 'complete');
  assert.equal(checkpoint.coverage.REVIEWED, 856);
  assert.equal(checkpoint.coverage.TRANSFERRED_TO_W7, 335);
  assert.equal(checkpoint.phase, 'BOUNDED_R0_R3_REVIEW_DELIVERED_IMPLEMENTATION_NOT_ACCEPTED');
}
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: source, encoding: 'utf8' }).trim(), checkpoint.candidate);
console.log(JSON.stringify({ files: coverage.length, parents: matrix.length, subrequirements: requirements.length, methods: methods.length, runs: runs.length,
  findings: [...findings.matchAll(/^## (W6-[A-Z]+-\d+) /gm)].length, coverage: counts, result: 'STRUCTURE_VALID_NOT_ACCEPTANCE' }, null, 2));
