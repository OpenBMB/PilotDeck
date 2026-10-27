import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-archive-queue-overlap-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const report = 'reviews/ao-archive-queue-overlap-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ARCHIVE_QUEUE_ORDERING_CHARACTERIZATION', receipt, run, types,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY'],
  covered: 'Actual DiscoveryPlanService and cold native cycle/plan stores. Queue-first transitions original active->applying,issues one token;later archive rejects INVALID_STATE with exact index bytes/mtime and no cleanup. Reverse order holds archive after active-status check at its borrowed disposeWorkspace await. A separate service queues the same native cycle,commits applying and publishes one queued token. Releasing archive overwrites applying with archived,archives linked plan,clears state and returns archived:true. Completed finalize carrying original queue token resolves with archived and no new writes/cleanup. Both original operations settle. This intentionally characterizes observed ordering,not two lifecycle safety green claims.',
  interpretation: 'Source archive guard rejects applying only before its cleanup await;queueCycleApply ordering map covers queue callers only. archive later unconditionally calls native updateStatus,whose queue serializes writes but does not compare the original status. An acknowledged queued token and later archived state can coexist. This is a concrete missing transition coordination boundary for the original lifecycle owner. No declared cross-operation ordering policy is supplied,so this record does not assign a new unconditional defect or change existing raw defect count.',
  remaining: 'Owner must decide whether archive reserves the cycle before asynchronous disposal,or rereads/refuses when queue wins,and how an already published token is settled. No production repair authorized here. Borrowed disposal/state/event sinks record calls only;no physical workspace removal,Gateway/model/business apply,live UI router,independent process admission or durable event receipt executes. Source ui/server/discovery-plans.js:116-155 awaits queue then Gateway and finalizes separately;source-only context,not executed or frozen in this minimal candidate. No full UI/lifecycle/schema acceptance;AO30 and native event-loss policies remain distinct.',
  reuse: 'Earlier ao-plan-lifecycle covers queue invalid states,archive best-effort cleanup,failed finalize/retry,duplicate completed finalization and concurrent queue-only callers. This adds archive versus queue interleaving at original async disposal,not a rerun of the existing queue-only double-token assertion.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Archive And Queue Ordering

AUTHOR_EXECUTED_BOUNDED_ARCHIVE_QUEUE_ORDERING_CHARACTERIZATION2/2 exit0,${manifest.files.length} frozen inputs drift0,current sole-root strict0/212. Receipt:${receipt}.

${result.covered}

${result.interpretation}

${result.remaining}

${result.reuse}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 895); assert.equal(rows('coordination-requests.jsonl').length, 392);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-ARCHIVE-QUEUE-OVERLAP-20261025', report, receipt,
  status: result.status, counts: run.counts, original_owner_input: result.remaining, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_archive_queue_overlap_20261025, undefined); links++;
  row.ao_archive_queue_overlap_20261025 = { report, receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO archive/queue checkpoint:two original service orderings characterized2/2,strict0/212,drift0;held archive can overwrite acknowledged applying token,owner transition policy required,no physical apply.896 runs/393 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
