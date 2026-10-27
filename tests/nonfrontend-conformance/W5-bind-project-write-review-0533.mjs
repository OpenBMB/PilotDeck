import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const path = 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'; const lines = readFileSync(path, 'utf8').trim().split('\n');
const line = lines.find(line => JSON.parse(line).run_id === 'W5-0503-w6-project-write-a'); const row = JSON.parse(line);
assert.equal(row.exit_code, 0); assert.equal(row.passing.length, 3); assert.deepEqual(row.drift, []);
Object.assign(row, { independent_disposition: 'ACCEPTED_BOUNDED_EVIDENCE', author_approval_required: false,
  review_report: 'reviews/W6/project-write-0533.md' });
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + path + '\n@@\n-' + line + '\n+' + JSON.stringify(row) + '\n*** End Patch');
