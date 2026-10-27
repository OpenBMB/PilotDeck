import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao32-late-activity-gates-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const run = json(join(artifact, 'receipt.json')), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of json(run.candidate).files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))));
const report = 'reviews/ao32-late-activity-gates-20261025.md';
const result = { status: 'AUTHOR_GATE_REVALIDATION_CONTROLS_PENDING_W4', receipt: join(artifact, 'receipt.json'), run, types,
  covered: 'Three actual Scheduler/native-lock scenarios start with no busy signal. Hold second state read before native snapshot with lock present,then change session busy hook or original ChannelLeaseRegistry busy/recent-user signal. Resume returns agent_busy/agent_busy/recent_user_msg,controlled Fire0,persisted budget0,and stop drains with lock absent. This directly verifies new under-lock busy/listFresh evaluation,not only a fresh sequential tick. No production edit after AO31/AO32 repair.',
  remaining: 'Native in-memory registry,one process,finite late activity schedules only;not cross-process lease persistence,all priority combinations,heartbeat expiry,physical channel,real Gateway/model,UTC boundary or all TOCTOU windows. AO31/AO32 remain AUTHOR_FIXED_PENDING_W4. No whole clause or parent accepted.',
  whole_clause_pass: false };
assert.equal(rows('runs.jsonl').length, 912); assert.equal(rows('coordination-requests.jsonl').length, 405);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO32 Late Activity Gates\n\n${result.covered}\n\n3/3,strict0/${types.sources},drift0. Receipt:${result.receipt}.\n\n${result.remaining}\n\n913 runs/406 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt: result.receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO32-LATE-ACTIVITY-GATES-20261025', finding: 'W5-AO-32', report,
  status: result.status, request: 'Additional exact under-lock session/lease/recent-message control evidence for pending AO32 author repair.', whole_clause_pass: false });
for (const name of ['defects.jsonl', 'clauses.jsonl']) for (const before of read(join(base, name)).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!(name === 'defects.jsonl' ? row.id === 'W5-AO-32' : row.ao_stale_gate_counterexample_20261025)) continue;
  row.ao32_late_activity_gates_20261025 = { report, receipt: result.receipt, whole_clause_pass: false };
  replace(join(base, name), before, JSON.stringify(row));
}
for (const name of ['status.md','handoff.md']) {
  const file = join(base,name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 late activity checkpoint:AO32 held native lock observes session busy/lease busy/recent user signal3/3 strict0,drift0;author repair remains pendingW4. SDK initialization3/3 frozen-only and timeout2/2 current-equal independently reviewed.913 runs/406 queue/73 defects/531 clauses;Cron multiwriter CAS required,R57/R58/R59 bounded evidence reused;AO30/CR13/event gap/dead lock policy open;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
