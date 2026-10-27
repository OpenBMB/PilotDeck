import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const path = base + '/runs.jsonl'; const lines = readFileSync(path, 'utf8').trim().split('\n');
const changes = [];
for (const line of lines) {
  const row = JSON.parse(line); if (!['W5-0855-native-async-a', 'W5-0855-native-async-b'].includes(row.run_id)) continue;
  assert.equal(row.exit_code, 0); assert.deepEqual(row.drift, []); assert.equal(row.passing.length, row.run_id.endsWith('-a') ? 36 : 10);
  assert.equal(row.independent_disposition, 'PENDING_W5_REVIEW');
  row.independent_disposition = 'ACCEPTED_BOUNDED_EVIDENCE'; row.review_report = 'reviews/W6/native-async-0855.md';
  row.old_sync_acceptance = false; row.all_host_business_behavior_acceptance = false;
  changes.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
assert.equal(changes.length, 2);
const coordination = base + '/coordination-requests.jsonl'; const last = readFileSync(coordination, 'utf8').trim().split('\n').at(-1);
const entry = { id: 'W5-W6-ASYNC370-INDEPENDENT-0910', from: 'W5', to: 'W6/coordinator', status: 'ACCEPTED_BOUNDED_EVIDENCE',
  responds_to: 'W6-NATIVE-STORAGE-ASYNC-370', report: 'reviews/W6/native-async-0855.md', runs: ['W5-0855-native-async-a', 'W5-0855-native-async-b'],
  actual: 'Independent immutable370 original controls36/36 plus separate W5 migrated host controls10/10, drift[]. Five selected production roots current_equal. Actual20 invalid host entrances and source inventory of all migrations; not every business operation or every dual-error branch.',
  remaining: 'Original sync red341 and retained37012/13 dispose0 explicitly unrepaired; no full factory/current dependency closure/platform/durability acceptance. Original hosts with only source-inspected variants listed in report.',
  cross_chat_message_sent: false, whole_clause_acceptance: false, old_sync_acceptance: false };
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + path + '\n' + changes.join('\n') + '\n*** Update File: ' + cwd + '/' + coordination + '\n@@\n-' + last + '\n+' + last + '\n+' + JSON.stringify(entry) + '\n*** End Patch');
