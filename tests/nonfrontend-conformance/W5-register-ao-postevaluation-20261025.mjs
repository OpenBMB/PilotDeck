import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-postevaluation-cycle-window-20261025-a';
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const candidate = json(run.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
assert.equal(rows('runs.jsonl').length, 941); assert.equal(rows('coordination-requests.jsonl').length, 430);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/ao-postevaluation-cycle-window-20261025.md';
const clauses = ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/CONF/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'];
const result = { status: 'AUTHOR_EXECUTED_POSTEVALUATION_CYCLE_AWAIT_WINDOW_CHARACTERIZATION', receipt, run, types,
  frozen_inputs: candidate.files.length, clauses, canonical_defect_added: false, whole_clause_pass: false,
  covered: 'Two native Scheduler characterizations hold second active-cycle getRecord after locked state/gate evaluation;actual discovery lock present and busy callback already evaluated twice. Late busy=true is not reread after cycle lookup:resumed tick fires once,count1,following tick blocks agent_busy. Separate controlled native markFireStarted from another DiscoveryStateStore bypasses discovery lock during same await;queue serializes both writes without loss,but resumed admission increments count1 to2 against dailyBudget1 and next tick blocks daily_budget. Original cycle pointer/admitted identity retained,controlled Fire completes,lock released,Gateway effects0.',
  remaining: 'No whole later-await safety guarantee follows from AO31/AO32 bounded repair. Busy scenario uses actual live hook interface but direct Scheduler fixture;budget scenario deliberately calls public native mutator outside discovery-lock policy and is not evidence of a normal second Scheduler bypassing native lock. Owner must decide admission linearization/gate freshness across asynchronous capacity lookup and allowed state writer policy before assigning repair. No new canonical defect,production edit or full Gateway effect. Existing R61 bounded independent acceptance remains valid for supplied schedules. Initial focused-types invocation preceded behavior receipt and refused before compiler/no artifact;after receipt,strict0 check completed. No behavior rerun. Windows USER_EXCLUDED_NOT_TESTED.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Post-Evaluation Cycle Await Window\n\n${result.covered}\n\n2/2 strict0/${types.sources};${candidate.files.length} frozen inputs drift0. Receipt:${receipt}.\n\n${result.remaining}\n\n942 runs/431 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-POSTEVALUATION-CYCLE-WINDOW-20261025', report, receipt,
  status: result.status, request: 'Owner disposition of asynchronous capacity-lookup admission point/live busy freshness;native external budget mutator variant deliberately bypasses discovery lock and is not normal second-Scheduler proof. No production repair or canonical defect added.', whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_postevaluation_cycle_window_20261025, undefined); links++;
  row.ao_postevaluation_cycle_window_20261025 = { report, receipt, assertions: run.passing, status: result.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, clauses.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO post-evaluation native cycle-await2/2 strict0:late live busy not reread before Fire;controlled outside-lock native budget commit retained then incremented2/budget1,not normal second-Scheduler proof.Owner admission/writer policy needed;R61 bounded acceptance retained.942 runs/431 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
