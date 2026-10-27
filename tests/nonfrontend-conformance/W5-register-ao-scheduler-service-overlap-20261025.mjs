import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-scheduler-service-overlap-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const report = 'reviews/ao-scheduler-service-overlap-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_SCHEDULER_SERVICE_LOST_UPDATE_CONSEQUENCE', receipt, run, types,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/PERSIST/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/CONF/BEHAVIOR',
    'always-on/UNI-03/BOUNDARY', 'always-on/UNI-05/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'],
  covered: 'Actual DiscoveryScheduler.runTickOnce,parsed dailyBudget1/cooldown0,native discovery lock/provider/state/cycle/plan and actual DiscoveryPlanService.archiveCycle share one project. First holds original second state read inside native markFireStarted while lock exists;service archive commits archived target/plan and native pointer clear,then scheduler resumes from original snapshot and completed controlled Fire leaves active pointer targeting archived cycle. Count1 correctly blocks next tick. Reverse holds original native clear read before write;Scheduler commits count1/admitted-1 and enters held controlled Fire with lock held. Archive resumes stale clear,acknowledges archive and overwrites count0/previous-run/no-start. Controlled Fire delegates native markFireCompleted,which retains overwritten count0;lock releases. Same original Scheduler admits admitted-2 despite dailyBudget1,then count1 blocks third tick. Two controlled Fire calls,one archive/disposal/clear,no service events,final target plan/cycle archived,all promises stopped/lock absent.',
  interpretation: 'This closes the direct-store report limitation about consumer consequences:configured daily budget can be undercounted by a concurrent original project-state cleanup even within one process. Native discovery lock serializes discovery owners but this Web service cleanup does not participate. Reverse order leaves stale active-cycle linkage. Tests assert observed failure behavior and therefore pass as characterization;they are not budget-safety passes. Coordinator/domain owner should disposition shared state mutation ordering and identity,not infer safety from existing plan/cycle queues.',
  remaining: 'Controlled Fire implementation only:it checks actual lock and calls original native markFireCompleted but does not execute DiscoveryFire phases,Gateway/AgentLoop/model/tool/provider or physical workspace disposal. Native state callback mirrors UI wiring,not full route/OS boot. No independent-process budget or cross-host test,no crash/torn-write claim. Existing supported UTC/terminal/lock gates are not rerun as a suite. No production repair/new canonical defect row assigned in this read-only continuation;original owner defect disposition and independent review pending. Cron expectedRevision multiwriter requirement remains settled separately. AO30/native event-gap/recovery/physical boundaries and whole_clause_pass=false retained.',
  reuse: 'Separate state-mutation-overlap2/2 established native read/write mechanics;this adds actual parsed Scheduler gate and service archive consumers plus measured second-fire consequence. Existing0705 UTC daily gate and0835 stop-drain assertions are provenance only and not rerun.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Scheduler And Archive State Overlap

AUTHOR_EXECUTED_BOUNDED_SCHEDULER_SERVICE_LOST_UPDATE_CONSEQUENCE2/2 exit0,${manifest.files.length} frozen inputs drift0,current sole-root strict0/1368. Receipt:${receipt}.

${result.covered}

${result.interpretation}

${result.remaining}

${result.reuse}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 901); assert.equal(rows('coordination-requests.jsonl').length, 397);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-SCHEDULER-SERVICE-OVERLAP-20261025', report, receipt,
  status: result.status, counts: run.counts, original_owner_input: result.interpretation + ' ' + result.remaining, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_scheduler_service_overlap_20261025, undefined); links++;
  row.ao_scheduler_service_overlap_20261025 = { report, receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 6);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO Scheduler/service checkpoint:actual runTickOnce+archive two orders2/2,strict0/1368,drift0;native clear lost update admits2 controlled fires at dailyBudget1,reverse restores archived pointer,owner repair/disposition pending.902 runs/398 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
