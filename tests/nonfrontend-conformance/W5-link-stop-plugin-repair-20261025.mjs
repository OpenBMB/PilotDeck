import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8');
const report = 'reviews/cr13-pl04-authorized-repair-20261025.md';
const repair = JSON.parse(read(join(base, report.replace('.md', '.json'))));
assert.equal(repair.status, 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW');
const runs = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
const queue = read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').map(JSON.parse);
assert.equal(runs.length, 1046); assert.equal(queue.length, 507);
for (const run of repair.authorRuns) assert.equal(runs.filter(row => row.run_id === run.run_id).length, 1);
const sdk = JSON.parse(read(join(base, 'reviews/w6-sdk-store-read-admission-independent-20261025.json')));
for (const run of sdk.executions) assert.equal(runs.filter(row => row.run_id === run.run_id).length, 1);
for (const id of ['W5-CR-13-REPAIR-20261025', 'W5-PL-04-REPAIR-20261025', 'W5-W6-SDK-STORE-READ-ADMISSION-INDEPENDENT-20261025']) {
  assert.equal(queue.filter(row => row.request_id === id).length, 1);
}
const target = ['cron/LIFE/BEHAVIOR', 'cron/CALL/BEHAVIOR', 'cron/UNI-07/BEHAVIOR', 'plugins/LIFE/BEHAVIOR', 'plugins/CALL/BEHAVIOR'];
let patch = '*** Begin Patch\n', linked = 0;
const file = join(base, 'clauses.jsonl');
for (const before of read(file).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!target.includes(row.subrequirement_id)) continue;
  assert.equal(row.authorized_stop_plugin_repair_20261025, undefined);
  const cron = row.subrequirement_id.startsWith('cron/');
  row.authorized_stop_plugin_repair_20261025 = { report, defect_id: cron ? 'W5-CR-13' : 'W5-PL-04', status: repair.status,
    candidate: repair.authorRuns[cron ? 0 : 1].candidate, controls_candidate: repair.authorRuns[cron ? 2 : 3].candidate,
    independent_review: 'PENDING_LOCAL_W4_REVIEW', whole_clause_pass: false };
  patch += '*** Update File: ' + file + '\n@@\n-' + before + '\n+' + JSON.stringify(row) + '\n'; linked++;
}
assert.equal(linked, 5);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ linked, runs: runs.length, coordination: queue.length, historical_duplicate_queue_ids_preserved: true }));
