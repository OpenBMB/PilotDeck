import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-activity-binding-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/ao-activity-binding-20261025.md';
const clauses = ['always-on/CONF/BEHAVIOR', 'always-on/RUNTIME/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR'];
const result = { status: 'AUTHOR_EXECUTED_RUNTIME_LEASE_AND_MANAGER_BUSY_BINDING', receipt, run,
  assertion: run.passing.map(line => line.replace(/^ok \d+ - /, '')), test: candidate.tests[0], frozen_inputs: candidate.files.length,
  types, clauses, whole_clause_pass: false,
  covered: 'Public Runtime getter returns stable native lease registry consumed by its actual bound Scheduler. Foreign-project busy lease does not block this project;own busy blocks,markIdle gives recent_user_msg,exact stale30s boundary remains fresh,+1ms expires,markBusy refreshes,and removeByWriter removes both projects. Public Manager binding captures each original project for live busy callback;changing selected busy project flips agent_busy versus daily_budget independently. Native state files remain absent,budget0,dispatch0,and all schedulers stop/locks absent. Tests access original private Scheduler solely to invoke runTickOnce,not replace gate/registry.',
  remaining: 'Controlled direct registry writes and busy callback;dailyBudget0 sentinel ensures no effects. Source search found no production getChannelLeases caller;standard createLocalGateway returns Router.hasActiveUserTurn via isProjectBusy and ProjectAutomationBundle/Manager forwards only busy callback. This is not real channel heartbeat/recent-message wiring proof;assembly ownership/policy remains open. No full Gateway/channel/timer/provider,cross-process lease persistence,gate preference delivery or whole clause acceptance.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Runtime Lease and Manager Busy Binding

${result.covered}

2/2,strict0/${types.sources},${candidate.files.length} frozen runtime inputs drift0. Receipt:${receipt}.

${result.remaining}

Reuse:0503 registry methods,0650 parsed lease gates,0705 preferred lease and latest AO32 late activity cover lower layers;this adds actual Runtime registry and Manager binding correspondence. Source anchors:AlwaysOnRuntime.ts:199/241/289;AlwaysOnManager.ts:155-170;ProjectAutomationBundle.ts:430;createLocalGateway.ts:1890. No production changes.

916 runs/408 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 915); assert.equal(rows('coordination-requests.jsonl').length, 407);
append('runs.jsonl', { ...run, receipt, review_report: report, focused_types: types });
append('coordination-requests.jsonl', { request_id: 'W5-AO-ACTIVITY-BINDING-20261025', report, receipt, status: result.status, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_activity_binding_20261025, undefined); links++;
  row.ao_activity_binding_20261025 = { report, receipt, assertion: result.assertion,
    status: result.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 activity binding checkpoint:actual Runtime lease getter/original Scheduler and Manager per-project busy binding2/2 strict0,drift0;real channel lease writer absent from inspected production call graph,kept as assembly boundary. Public CronManager process CAS1/1 retained.916 runs/408 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\\n\\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));

