import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const runs = readFileSync(base + '/runs.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const run = runs.find(value => value.run_id === 'W5-0503-local-bw'); assert.equal(run.exit_code, 0);
const name = 'W5 0715 concurrent Always-On manager reruns use shared report tool with isolated original project contexts';
assert.ok(run.passing.some(line => line.endsWith(name)));
const entry = { id: 'W5-0715-ao-manager-concurrent-report', status: 'AUTHOR_EXECUTED_BOUNDED', assertions: [name],
  clauses: ['always-on/MAN/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR'],
  source: ['src/always-on/runtime/AlwaysOnManager.ts', 'src/always-on/runtime/AlwaysOnRuntime.ts', 'src/always-on/runtime/DiscoveryFire.ts', 'src/always-on/tool/AlwaysOnReportTool.ts'],
  test: 'tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts',
  covered: 'Two native project reruns overlap both report phases with intentionally identical run/plan/cycle IDs. One manager-published report tool uses original distinct session contexts/overrides to write each project report, never the other project. Four unique execution/report sessions close, all overrides clear, each cold completed plan/cycle/history retains original identity. Late original-session report call refuses after cleanup.',
  remaining: 'Injected Gateway terminal and local seeded workspaces; no scheduler startup, cross-process manager, external model, concurrent stop while sibling project remains admitted or partial provider acquisition rollback proof.',
  run_id: run.run_id, artifact: run.artifact, candidate: run.candidate, whole_clause_pass: false, independent_review: 'W4 pending' };
const patches = new Map(); const update = (path, before, after) => {
  const hunk = '@@\n-' + before + '\n+' + after.split('\n').join('\n+'); patches.set(path, [...(patches.get(path) ?? []), hunk]);
};
const ledger = base + '/reviews/local-obligations-0503.jsonl'; const old = readFileSync(ledger, 'utf8').trim().split('\n'); assert.equal(old.length, 89);
update(ledger, old.at(-1), old.at(-1) + '\n' + JSON.stringify(entry));
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  row.continuation_0503 ??= { classification: 'TARGETED_SUBBEHAVIOR_ONLY', whole_clause_pass: false, evidence: [],
    original_remaining_preserved: row.remaining, ledger: 'reviews/local-obligations-0503.jsonl' };
  row.continuation_0503.evidence.push(entry); update(base + '/clauses.jsonl', line, JSON.stringify(row));
}
console.log('*** Begin Patch\n' + [...patches].map(([path, hunks]) => '*** Update File: ' + cwd + '/' + path + '\n' + hunks.join('\n')).join('\n') + '\n*** End Patch');
