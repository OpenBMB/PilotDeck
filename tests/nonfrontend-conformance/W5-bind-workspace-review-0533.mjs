import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const path = 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'; const lines = readFileSync(path, 'utf8').trim().split('\n');
const patches = [];
for (const [suffix, assertions] of [
  ['a', ['retired active snapshot cannot replace current replay generation', 'retired terminal snapshot cannot replace current replay generation']],
  ['b', ['POST /create-workspace preserves preexisting workspace when stored token is missing', 'GET /clone-progress preserves preexisting workspace when stored token is missing']],
]) {
  const line = lines.find(line => JSON.parse(line).run_id === 'W5-0503-w6-workspace-bridge-' + suffix); const row = JSON.parse(line);
  for (const name of assertions) assert.ok(row.passing.some(value => value.endsWith(name)));
  Object.assign(row, { independent_disposition: 'ACCEPTED_BOUNDED_EVIDENCE', accepted_assertions: assertions,
    author_approval_required: false, review_report: 'reviews/W6/workspace-bridge-0533.md',
    aggregate_acceptance: false, fixture_boundary: suffix === 'a' ? 'Workspace old-source guards fail before behavioral assertions; only bridge named greens accepted.' : 'Pattern executes only two workspace behavioral assertions; bridge file wrapper is not an additional assertion.' });
  patches.push('@@\n-' + line + '\n+' + JSON.stringify(row));
}
console.log('*** Begin Patch\n*** Update File: ' + cwd + '/' + path + '\n' + patches.join('\n') + '\n*** End Patch');
