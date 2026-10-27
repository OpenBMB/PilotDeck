import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8');
const json = file => JSON.parse(read(file));
const rows = file => read(join(base, file)).trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 959); assert.equal(queue.length, 448);
assert.equal(rows('defects.jsonl').length, 73); assert.equal(clauses.length, 531);
assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
let comparisons = 0;
const selected = ['skills-partial-publication-20261025', 'skills-import-source-window-20261025'].map((name, index) => {
  const id = 'W5-3300-' + name + '-a', found = runs.filter(row => row.run_id === id);
  assert.equal(found.length, 1, id);
  const run = found[0], receipt = json(run.receipt), count = index === 0 ? 3 : 1;
  assert.equal(receipt.run_id, id); assert.equal(receipt.exit_code, 0);
  assert.deepEqual(receipt.counts, { tests: count, pass: count, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(run.focused_types.diagnostics, 0);
  assert.equal(run.focused_types.sources, 251);
  for (const file of json(run.candidate).files) {
    assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(run.cwd, file))), file);
    comparisons++;
  }
  const report = json(join(base, run.review_report.replace('.md', '.json')));
  assert.equal(report.whole_clause_pass, false); assert.equal(report.count, count);
  return { id, counts: receipt.counts };
});
const support = rows('reviews/support-deployment-node-semantics-20261025.jsonl');
assert.equal(support.length, 3);
let preserved = 0, anchors = 0, links = 0;
for (const item of support) {
  assert.equal(item.whole_clause_pass, false);
  for (const input of item.inputs) {
    const stat = statSync(join(root, input.file));
    assert.equal(stat.size, input.size, input.file); assert.equal(stat.mtimeMs, input.mtime_ms, input.file);
    preserved++;
  }
  for (const anchor of item.anchors) {
    assert.equal(read(join(root, anchor.file)).split('\n')[anchor.line - 1].trim(), anchor.text);
    anchors++;
  }
  for (const link of item.local_links) { assert.ok(statSync(link.path).isFile(), link.path); links++; }
}
for (const id of ['W5-3300-skills-partial-publication-20261025-a', 'W5-3300-skills-import-source-window-20261025-a',
  'W5-SUPPORT-DEPLOYMENT-NODE-SEMANTICS-20261025']) assert.equal(queue.filter(row => row.request_id === id).length, 1, id);
assert.equal(clauses.filter(row => row.skills_partial_publication_20261025).length, 5);
assert.equal(clauses.filter(row => row.support_deployment_node_20261025).length, 3);
const env = { ...process.env }; delete env.NODE_OPTIONS;
for (const script of ['W5-register-skills-support-20261025.mjs', 'W5-check-checkpoint-20261025-0515.mjs']) {
  const result = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', script)], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'],
  { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const space = statfsSync(root); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
console.log(JSON.stringify({ runs: 959, coordination: 448, defects: 73, clauses: 531, selected,
  syntax: 2, focused_types_zero: 2, frozen_file_comparisons: comparisons,
  support_input_preservation_entries: preserved, exact_source_anchors: anchors, local_link_files: links,
  ao31_ao32_preservation: 'passed', whole_clause_pass: false, local_exhaustion_proven: false }));
