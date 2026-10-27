import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const path = 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'; const lines = readFileSync(path, 'utf8').trim().split('\n');
const patches = [];
for (const [id, fields] of [
  ['W5-0503-w6-hello-a', { disposition: 'CANDIDATE_IMPORT_SETUP_FAILURE', behavioral_assertions_executed: false,
    reason: 'Candidate omitted official SDK generated/tool-protocol before test import; preserved and superseded by b.' }],
  ['W5-0503-w6-hello-b', { independent_disposition: 'ACCEPTED_BOUNDED_EVIDENCE', author_approval_required: false,
    review_report: 'reviews/W6/sdk-hello-0533.md' }],
]) {
  const line = lines.find(line => JSON.parse(line).run_id === id); assert.ok(line);
  const row = JSON.parse(line); assert.equal(row.exit_code, id.endsWith('-a') ? 1 : 0);
  Object.assign(row, fields); patches.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + path + '\n' + patches.join('\n') + '\n*** End Patch');
