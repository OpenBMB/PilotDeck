import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const lines = path => readFileSync(path, 'utf8').trim().split('\n');
const run = lines(base + '/runs.jsonl').map(JSON.parse).find(row => row.run_id === 'W5-0503-local-bb');
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.passing.length, 5);
const candidate = JSON.parse(readFileSync(run.candidate, 'utf8'));
for (const file of candidate.files) assert.ok(readFileSync(file).equals(readFileSync(join(run.cwd, file))), file);
const selected = new Set(['W5-0503-cron-rename-failure', 'W5-0503-ao-discovery-outcomes', 'W5-0503-ao-lock',
  'W5-0503-ao-unknown-refusal', 'W5-0503-ao-incompatible']);
const entries = lines(base + '/reviews/local-obligations-0503.jsonl').map(JSON.parse);
const patches = new Map();
const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after;
  patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
for (const line of lines(base + '/reviews/local-obligations-0503.jsonl')) {
  const row = JSON.parse(line); if (!selected.has(row.id)) continue;
  for (const name of row.assertions) assert.ok(run.passing.some(value => value.endsWith(name)));
  row.current_evidence_0533 = { run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
    assertions: row.assertions, source_closure_equal: true, original_receipt_preserved: row.run_id, whole_clause_pass: false };
  entries[entries.findIndex(value => value.id === row.id)] = row;
  update(base + '/reviews/local-obligations-0503.jsonl', line, JSON.stringify(row));
}
for (const line of lines(base + '/clauses.jsonl')) {
  const row = JSON.parse(line); let changed = false;
  for (const entry of row.continuation_0503?.evidence ?? []) {
    if (!selected.has(entry.id)) continue;
    entry.current_evidence_0533 = entries.find(value => value.id === entry.id).current_evidence_0533; changed = true;
  }
  if (changed) update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + join(cwd, path) + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
