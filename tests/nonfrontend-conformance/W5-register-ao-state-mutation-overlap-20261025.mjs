import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-state-mutation-overlap-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const report = 'reviews/ao-state-mutation-overlap-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_NATIVE_STATE_LOST_UPDATE_CHARACTERIZATION', receipt, run, types,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY', 'always-on/UNI-05/BOUNDARY', 'always-on/UNI-07/BEHAVIOR'],
  covered: 'Two original DiscoveryStateStore instances address same native state path. Each selected read delegates native read before returning a held original snapshot. Held markFireStarted read sees count4/previous-run/original-cycle;independent clear acknowledges absent pointer and cold native read confirms it,then released start restores original-cycle while persisting admitted-run/count5. Reverse held clear read sees original state;independent start acknowledges admitted-run/count5/start timestamp and cold read confirms it,then released clear persists count4/previous-run with no start timestamp. Both original calls fulfill;final JSON parses and cold native read matches exact overwritten fields,day/failure retained. No fake state result or write substitutes native methods.',
  remaining: 'Concrete same-process two-store lost update,not cross-process Cron CAS or all AO concurrency. 3250 explicitly lacked held native state mutation proof;these two orders fill that observation only. Scheduler markFireStarted and UI clear consumers are source-located but not executed together here;Scheduler discovery lock does not occur in this direct-store test. Lifecycle/storage owner must decide required shared mutation ordering and state field ownership before implementation. No new production edit/canonical defect assigned,no assertion that user Cron multiwriter requirement automatically defines all AO contracts. No physical crash/torn JSON,power-loss,budget admission bypass or real Gateway/Web consequence proven. Existing archive pointer scope,event receipt,recovery and AO30 requirements remain separate.',
  reuse: '3250 Minimum Unproven State Boundaries requested separate held read/write assertion before concurrent mutation claims. Normalization2/2 and service-state-scope2/2 are separate groups;this group neither reruns Scheduler UTC gates nor relabels earlier same-path plan/cycle queue repairs as state serialization.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Native State Mutation Overlap

AUTHOR_EXECUTED_BOUNDED_NATIVE_STATE_LOST_UPDATE_CHARACTERIZATION2/2 exit0,${manifest.files.length} frozen inputs drift0,current sole-root strict0/209. Receipt:${receipt}.

${result.covered}

${result.remaining}

${result.reuse}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 900); assert.equal(rows('coordination-requests.jsonl').length, 396);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-STATE-MUTATION-OVERLAP-20261025', report, receipt,
  status: result.status, counts: run.counts, original_owner_input: result.remaining, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_state_mutation_overlap_20261025, undefined); links++;
  row.ao_state_mutation_overlap_20261025 = { report, receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO state overlap checkpoint:two native store orders2/2,strict0/209,drift0;held start restores cleared pointer,held clear overwrites acknowledged start budget/run/time,owner mutation ordering required.901 runs/397 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
