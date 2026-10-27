import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const rows = file => readFileSync(join(base, file), 'utf8').trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 957); assert.equal(queue.length, 445); assert.equal(rows('defects.jsonl').length, 73);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
const ids = ['W5-W6-SDK-MCP-HANDLER-DRAIN-INDEPENDENT-20261025', 'W5-W6-SDK-DYNAMIC-MCP-CLOSE-INDEPENDENT-20261025',
  'W5-3300-ao-native-history-consumer-20261025-a', 'W5-W6-STARTUP-NATIVE-REMOVAL-INDEPENDENT-20261025',
  'W5-3300-ao-history-query-input-20261025-a', 'W5-W6-EXTENSION-RELOAD-SCOPE-INDEPENDENT-20261025',
  ...['a', 'b', 'c'].map(s => 'W5-3300-plan-todo-queued-input-20261025-' + s),
  'W5-3300-plugin-refresh-style-overlap-20261025-a'];
const selected = ids.map(id => { const found = runs.filter(row => row.run_id === id); assert.equal(found.length, 1, id); return found[0]; });
let preserved = 0, comparisons = 0;
const currentDrift = [];
for (const run of selected) {
  assert.equal(json(run.receipt).run_id, run.run_id); assert.deepEqual(run.drift, []);
  const candidate = json(run.candidate);
  const compareRoot = candidate.author ?? root;
  const changed = [];
  for (const file of candidate.files) {
    const frozen = readFileSync(join(run.cwd, file));
    if (run.counts.fail && file.startsWith('tests/')) continue;
    if (!frozen.equals(readFileSync(join(compareRoot, file)))) changed.push(file);
    comparisons++;
  }
  if (!candidate.author) {
    assert.ok(changed.every(file => file === 'src/cli/createLocalGateway.ts'), JSON.stringify(changed));
  } else assert.deepEqual(changed, []);
  currentDrift.push({ id: run.run_id, captured_to_author_or_current_changed: changed,
    execution_current_drift: run.current_drift ?? null });
  if (run.preserved) {
    assert.deepEqual(run.author_changed, []);
    for (const p of run.preserved) { const stat = statSync(p.file); assert.equal(stat.size, p.size); assert.equal(stat.mtimeMs, p.mtime_ms); preserved++; }
  }
}
assert.deepEqual(selected[1].current_drift, ['packages/sdk/src/mcp-server.ts']);
assert.deepEqual(selected[5].current_drift, ['src/cli/createLocalGateway.ts']);
assert.equal(selected.filter(run => run.evidence_classification === 'EXCLUDED_FIXTURE_FAILURE_RETAINED').length, 2);
const env = { ...process.env }; delete env.NODE_OPTIONS;
const scripts = ['W5-review-sdk-handler-dynamic-20261025.mjs', 'W5-register-sdk-and-ao-history-20261025.mjs',
  'W5-review-startup-native-removal-20261025.mjs', 'W5-register-startup-history-input-20261025.mjs',
  'W5-review-extension-reload-scope-20261025.mjs', 'W5-register-extension-scope-20261025.mjs',
  'W5-register-plan-todo-input-audit-20261025.mjs', 'W5-register-plugin-style-overlap-20261025.mjs',
  'W5-check-checkpoint-20261025-0410.mjs'];
for (const file of scripts) {
  const result = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', file)], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const focused = selected.filter(row => row.focused_types);
assert.equal(focused.length, 4); for (const run of focused) assert.equal(run.focused_types.diagnostics, 0);
const audit = [...rows('reviews/automation-exact-remainder-20261025-0346.jsonl'), ...rows('reviews/nonautomation-exact-remainder-20261025.jsonl')];
assert.equal(audit.length, 177); assert.equal(new Set(audit.map(x => x.parent_id)).size, 177);
for (const parent of audit) for (const exact of parent.exact_requirements) assert.equal(clauses.find(x => x.subrequirement_id === exact.id)?.requirement, exact.requirement);
assert.equal(audit.reduce((n, x) => n + x.exact_requirements.length, 0), 531);
const reports = [...new Set(selected.map(row => row.review_report))];
for (const file of reports) {
  assert.equal(json(join(base, file.replace('.md', '.json'))).whole_clause_pass, false);
  assert.equal(readFileSync(join(base, file), 'utf8').split('\n').some(line => /[ \t]+$/.test(line)), false);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
const space = statfsSync(root); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
console.log(JSON.stringify({ runs: 957, coordination: 445, defects: 73, clauses: 531, new_ids_each_once: ids.length,
  per_run_counts: selected.map(row => ({ id: row.run_id, counts: row.counts })), syntax: scripts.length,
  focused_types_zero: focused.length, frozen_file_comparisons: comparisons, independent_preserved_entries: preserved,
  currentDrift, exact_parents: audit.length, exact_texts: 531, ao31_ao32_preservation: 'passed',
  whole_clause_pass: false, local_exhaustion_proven: false }));
