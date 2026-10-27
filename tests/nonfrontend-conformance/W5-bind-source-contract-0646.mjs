import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const entries = readFileSync(base + '/reviews/local-obligations-0503.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const selections = {
  'cron/EXT/BEHAVIOR': ['W5-0503-cron-native-controls', 'W5-0503-cron-admission-rollback', 'W5-0533-cron-actual-gateway-loop', 'W5-0633-cron-unknown-admission'],
  'cron/CODE/BEHAVIOR': ['W5-0503-cron-terminal-failure', 'W5-0503-cron-rename-failure', 'W5-0633-cron-unknown-admission'],
  'always-on/CODE/BEHAVIOR': ['W5-0503-ao-migration-partial', 'W5-0633-ao-second-claim', 'W5-0633-ao-plan-index-prelude', 'W5-0633-ao-full-discovery-claims'],
};
const hunks = [];
for (const line of readFileSync(base + '/clauses.jsonl', 'utf8').trim().split('\n')) {
  const row = JSON.parse(line); const ids = selections[row.subrequirement_id]; if (!ids) continue;
  row.source_contract_0646 = { classification: 'EXISTING_EVIDENCE', method: 'Selected current source inspection plus exact existing named cases; no new behavioral run',
    report: 'reviews/source-contract-0646.md', entries: ids.map(id => { const entry = entries.find(value => value.id === id); assert.ok(entry); return {
      id, assertions: entry.assertions, selected_receipt: entry.current_evidence_0533 ?? entry.repair_evidence ?? { run_id: entry.run_id, artifact: entry.artifact, candidate: entry.candidate } }; }),
    original_remaining_preserved: row.remaining, whole_clause_pass: false,
    remaining: 'Selected branches only. Physical provider cleanup, all public method/profile permutations, cross-process transactions, fsync/platform fallback and full code-style compliance remain unproved.',
    owner: 'W5; W4 independent review pending for new supplemental branches' };
  hunks.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
assert.equal(hunks.length, 3);
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + base + '/clauses.jsonl\n' + hunks.join('\n') + '\n*** End Patch');
