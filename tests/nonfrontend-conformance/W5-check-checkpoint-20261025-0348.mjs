import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const rows = name => readFileSync(join(base, name), 'utf8').trimEnd().split('\n').map(JSON.parse);
const runs = rows('runs.jsonl'), queue = rows('coordination-requests.jsonl'), clauses = rows('clauses.jsonl');
assert.equal(runs.length, 947); assert.equal(queue.length, 435); assert.equal(rows('defects.jsonl').length, 73);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
const ids = [
  'W5-3300-ao-clock-project-gates-20261025-a', 'W5-3300-cron-persisted-mode-consumer-20261025-a',
  'W5-3300-cron-persisted-mode-consumer-20261025-b', 'W5-3300-ao-postevaluation-cycle-window-20261025-a',
  'W5-W6-SDK-NORMAL-MCP-DISPOSAL-INDEPENDENT-20261025', 'W5-3300-ao-runtime-late-busy-20261025-a',
  'W5-3300-ao-runtime-late-busy-20261025-b', 'W5-W6-MCP-ACTIVE-TOOL-INDEPENDENT-20261025',
  'W5-3300-ao-preferred-lease-consumer-20261025-a',
];
const selected = ids.map(id => { const found = runs.filter(row => row.run_id === id); assert.equal(found.length, 1, id); return found[0]; });
assert.deepEqual(selected.reduce((count, row) => ({ tests: count.tests + row.counts.tests, pass: count.pass + row.counts.pass, fail: count.fail + row.counts.fail }),
  { tests: 0, pass: 0, fail: 0 }), { tests: 14, pass: 12, fail: 2 });
for (const run of selected) {
  assert.deepEqual(run.drift, []); assert.equal(json(run.receipt).run_id, run.run_id);
  const candidate = json(run.candidate);
  for (const file of candidate.files) {
    if (run.counts.fail && file.startsWith('tests/')) continue;
    assert.ok(readFileSync(join(run.cwd, file)).equals(readFileSync(join(candidate.author ?? root, file))), file);
  }
}
const modeFixture = 'tests/nonfrontend-conformance/W5-cron-persisted-mode-consumer-20261025.spec.ts';
assert.equal(readFileSync(join(selected[2].cwd, modeFixture), 'utf8').replace('timeoutMs: 3600000', 'timeoutMs: 300000'),
  readFileSync(join(selected[1].cwd, modeFixture), 'utf8'));
const busyFixture = 'tests/nonfrontend-conformance/W5-ao-runtime-late-busy-20261025.spec.ts';
assert.equal(readFileSync(join(selected[6].cwd, busyFixture), 'utf8').replaceAll("'dormant_no_signal'", "'agent_busy'"),
  readFileSync(join(selected[5].cwd, busyFixture), 'utf8'));
let preserved = 0;
for (const run of selected.filter(row => row.author_changed)) {
  assert.deepEqual(run.author_changed, []);
  for (const item of run.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); preserved++; }
}
const env = { ...process.env }; delete env.NODE_OPTIONS;
const scripts = [
  'W5-register-clock-mode-20261025.mjs', 'W5-register-ao-postevaluation-20261025.mjs',
  'W5-review-sdk-normal-mcp-disposal-20261025.mjs', 'W5-register-sdk-disposal-ao-busy-20261025.mjs',
  'W5-review-mcp-active-tool-20261025.mjs', 'W5-register-mcp-active-tool-20261025.mjs',
  'W5-register-lease-and-core-audit-20261025.mjs', 'W5-check-checkpoint-20261025-0348.mjs',
];
for (const file of scripts) {
  const result = spawnSync(process.execPath, ['--check', join(root, 'tests/nonfrontend-conformance', file)], { env, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const focused = selected.filter(row => row.focused_types);
for (const run of focused) assert.equal(run.focused_types.diagnostics, 0);
const audit = rows('reviews/automation-exact-remainder-20261025-0346.jsonl'); assert.equal(audit.length, 38);
assert.equal(audit.reduce((count, row) => count + row.exact_requirements.length, 0), 114);
const reportFiles = [
  'ao-clock-project-gates-20261025', 'cron-persisted-mode-consumer-20261025', 'ao-postevaluation-cycle-window-20261025',
  'w6-sdk-normal-mcp-disposal-independent-20261025', 'ao-runtime-late-busy-20261025',
  'w6-mcp-active-tool-independent-20261025', 'ao-preferred-lease-consumer-20261025',
];
for (const file of reportFiles) {
  assert.equal(json(join(base, 'reviews', file + '.json')).whole_clause_pass, false);
  assert.equal(readFileSync(join(base, 'reviews', file + '.md'), 'utf8').split('\n').some(line => /[ \t]+$/.test(line)), false);
}
const preservation = spawnSync(process.execPath, ['tests/nonfrontend-conformance/W5-check-ao31-ao32-preservation-20261025.mjs'], { cwd: root, env, encoding: 'utf8' });
assert.equal(preservation.status, 0, preservation.stdout + preservation.stderr);
console.log(JSON.stringify({ runs: runs.length, coordination: queue.length, defects: 73, clauses: clauses.length,
  new_ids_each_once: ids.length, new_run_counts: { tests: 14, pass: 12, fail: 2 }, syntax: scripts.length,
  focused_types: focused.length, independent_preserved_entries: preserved, exact_audit_parents: audit.length,
  exact_requirement_texts: 114, ao31_ao32_preservation: 'passed', whole_clause_pass: false, local_exhaustion_proven: false }));
