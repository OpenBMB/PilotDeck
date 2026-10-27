import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), read = file => readFileSync(file, 'utf8');
const queue = join(base, 'coordination-requests.jsonl'), rows = read(queue).trimEnd().split('\n').map(JSON.parse);
assert.ok(rows.some(row => row.request_id === 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP' && row.status === 'OPEN_CONFIRMED'));
const w4 = read(join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation/coordination-requests.jsonl')).trimEnd().split('\n').map(JSON.parse);
const accepted = ['W4-TASK-GROUP-CONSUMER-1634', 'W4-AUTOMATION-1704'].map(id => { const row = w4.find(row => row.id === id); assert.equal(row.status, 'INDEPENDENTLY_VERIFIED_BOUNDED'); assert.ok(existsSync(join(cwd, 'docs/plan/nonfrontend-conformance/W4/remediation', row.report))); return row; });
const deliveries = ['cron-gateway-controls-2920', 'ao-gateway-controls-2950'].map(name => {
  const entry = JSON.parse(read(join(base, 'reviews/' + name + '.jsonl')).trim()), run = JSON.parse(readFileSync(entry.candidate.replace('candidate.json', 'receipt.json'), 'utf8'));
  assert.equal(run.exit_code, 0); assert.equal(entry.focused_type_diagnostics, 0);
  return { request_id: entry.id, status: 'STABLE_CANDIDATE_READY_FOR_W4', reviewer: 'W4 via coordinator dispatch', report: entry.report, run_id: entry.run_id,
    candidate: entry.candidate, frozen_root: run.cwd, artifact: entry.artifact, focused_types: 0, selected_assertions: 1,
    scope: entry.covered, limits: entry.remaining, independent_acceptance: false, cross_chat_message_sent: false };
});
const red = JSON.parse(read(join(base, 'reviews/automation-stop-overlap-2830.jsonl')).trim());
const entry = { id: 'W5-2990-RQ30-COORDINATION', status: 'COORDINATION_RECONCILED', report: 'reviews/coordination-2990.md', received: '2026-10-23 17:40 Asia/Shanghai',
  finding: { request_id: 'W5-2830-AUTOMATION-STOP-RELOAD-OVERLAP', status: 'OPEN_CONFIRMED_DISPATCHED_TO_W6', owner: 'W6 src/cli/ProjectAutomationBundle.ts',
    source_run: red.run_id, report: red.report, required: 'W6 stable candidate must be related to preserved original native test/first-red;W5 independent original combination pending.2750/2890 acceptance cannot override this failure.' },
  accepted_receipts: accepted, deliveries, selected_w5_green_names: 317, bounded_w6_groups: 54, new_tests: 0, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
const additions = [ { request_id: entry.id, status: entry.status, received: entry.received, report: entry.report, cross_chat_message_sent: false },
  { ...entry.finding, coordinator_dispatch_confirmed: true, received: entry.received, candidate_review: 'AWAIT_STABLE_W6_DELIVERY', cross_chat_message_sent: false },
  ...deliveries,
  { request_id: 'W5-2990-INDEPENDENT-RECEIPTS-CONSUMED', status: 'INDEPENDENTLY_VERIFIED_BOUNDED',
    accepted: ['task2720 consumer only', '2750 b2/2', '2890 h1/1'], source_receipts: accepted.map(row => row.report),
    exclusions: ['2830 OPEN', '2920 W4 pending', '2950 W4 pending', '2650 provider dual-failure W3/W2 pending'], cross_chat_message_sent: false } ];
const last = read(queue).trimEnd().split('\n').at(-1); replace(queue, last, last + '\n' + additions.map(JSON.stringify).join('\n'));
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 Coordination Reconciliation 2990\n\n17:40 coordinator dispatch consumed.2830 was already in W5 coordination queue OPEN_CONFIRMED;append-only update now records formally dispatched W6 sole-owner repair and requires original native test/first-red/candidate relation. Original red remains OPEN and no W5 production edit is authorized here.\n\nW4 receipts1634 and1704 inspected:task2720 consumer7/6/3/legacy1 separate runs plus2750 b2/2 and2890 h1/1 are independently bounded.2650 whole group not accepted while W3 provider dual-failure repair/W2 review remains pending.\n\n2920 b and2950 b final frozen candidates, test artifacts, types0 and exact boundaries queued separately STABLE_CANDIDATE_READY_FOR_W4. Neither inherits old review acceptance.\n\nNo new behavior/count,317 selected W5/54 bounded W6 groups. No cross-chat send,production edit or whole-clause acceptance. Goal active.\n');
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint2990:17:40 coordination reconciled;2830 existing OPEN queue now formally W6-dispatched/original candidate relation required.2920 b and2950 b stable frozen deliveries independently queued W4,not covered by accepted2750/2890. W4 task2720 consumer accepted separately;2650 provider dual-failure remains pending W3/W2.317 W5/54 W6 groups unchanged;goal active.'); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ queue_entries_added: additions.length, stable_w4_deliveries: 2, finding: entry.finding.status, no_recount: true }));
