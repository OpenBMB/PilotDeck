import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-ao-service-state-scope-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt); return { artifact, receipt, run,
    manifest: json(run.candidate), types: json(join(artifact, 'focused-types-3810.json')) }; });
assert.equal(captures[0].run.exit_code, 1); assert.equal(captures[0].run.counts.fail, 2);
assert.equal(captures[1].run.exit_code, 0); assert.deepEqual(captures[1].run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
for (const c of captures) { assert.deepEqual(c.run.drift, []); assert.equal(c.types.diagnostics, 0); }
const report = 'reviews/ao-service-state-scope-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_PROJECT_STATE_CLEAR_CHARACTERIZATION', captures, unique_assertions: 2,
  assertions: captures[1].run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/UNI-05/BOUNDARY'],
  covered: 'Actual service archive and completed finalize each run with native state pointer selecting target,other or absent. State callback matches native UI wiring shape:project-only input delegates original DiscoveryStateStore.clearActiveWorkCycleId. All6 branch samples remove any existing pointer,including other active cycle,while target reaches archived/applied and target plan archived. Other native cycle remains active and other plan completed,unchanged by record equality. Cold state retains original run/budget/failure/dormant fields. Absent-pointer branch preserves exact state bytes/mtime. Only target workspace disposal recorded;one clear callback,archive events0/finalize queue event1. Two named assertions,not6 unique tests.',
  interpretation: 'Service cleanup accepts only projectRoot and native method removes whichever activeWorkCycleId is current. There is no target cycle identity available to compare at clear. Existing archive test preserved other cycle/plan records but used a recording-only state stub;this closes that specific native-state observation gap. Concrete unrelated pointer loss is retained as owner input,without inventing a new mandatory cleanup/CAS policy or assigning a new canonical defect.',
  remaining: 'Lifecycle/state owner must decide whether ending a nonselected cycle should preserve current pointer and how identity is passed across StateManager. No production repair authorized here. Seeded two-cycle scenario is accepted by native stores;test does not show scheduler naturally generates that state or prove downstream dispatch consequences. Callback is constructed from inspected ui/server/discovery-plans.js native wiring,not full UI route execution;fixed same-day clock avoids rollover. Borrowed workspace/events record calls only,no real physical disposal or apply/Gateway/model effect. State writes are not shown atomic across processes or multiple files;existing recovery/event/AO30 requirements remain.',
  fixture_correction: 'Initial a0/2 failed in first target branch because expected object deleted activeWorkCycleId but native normalized read exposes own activeWorkCycleId:undefined. Final expected shape matches native read;all6 branch samples execute in b2/2 strict0/213. Initial frozen log/source retained as fixture failure,not product red.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Service State Cleanup Scope

AUTHOR_EXECUTED_BOUNDED_PROJECT_STATE_CLEAR_CHARACTERIZATION final b2/2 exit0,${captures[1].manifest.files.length} frozen inputs drift0,current sole-root strict0/213. Receipt:${captures[1].receipt}.

${result.covered}

${result.interpretation}

${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 897); assert.equal(rows('coordination-requests.jsonl').length, 394);
for (const c of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === c.run.run_id).length, 0);
append('runs.jsonl', captures.map(c => ({ ...c.run, receipt: c.receipt, focused_types: c.types, review_report: report, fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-SERVICE-STATE-SCOPE-20261025', report, receipt: captures[1].receipt,
  status: result.status, counts: captures[1].run.counts, original_owner_input: result.remaining, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_service_state_scope_20261025, undefined); links++;
  row.ao_service_state_scope_20261025 = { report, receipt: captures[1].receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO state scope checkpoint:archive/finalize native project-only cleanup2/2,strict0/213,drift0;other active cycle pointer cleared while other records unchanged,owner identity policy required;initial fixture0/2 retained.899 runs/395 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
