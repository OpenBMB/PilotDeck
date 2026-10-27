import assert from 'node:assert/strict';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0503-ao-cycle-capacity-c';
const read = path => readFileSync(path, 'utf8');
const run = JSON.parse(read(join(root, 'receipt.json'))), candidate = JSON.parse(read(run.candidate));
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.equal(run.passing.length, 3);
assert.equal(read(join(root, 'workspace-focused-type-diagnostics.log')), '');
for (const file of candidate.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const entry = { id: 'W5-2260-ao-cycle-capacity', status: 'AUTHOR_EXECUTED_BOUNDED',
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/PERSIST/BEHAVIOR',
    'always-on/CONF/BEHAVIOR', 'always-on/UNI-03/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  source: ['src/always-on/runtime/DiscoveryScheduler.ts', 'src/always-on/storage/WorkCycleStore.ts',
    'src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/config/parseAlwaysOnConfig.ts'],
  test: candidate.tests[0], run_id: run.run_id, artifact: run.artifact, candidate: run.candidate,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Native active cycle with three plan IDs blocks both current/cold scheduler before run ID allocation, lock, budget mutation or injected Fire. Native state/cycle bytes and state mtime unchanged. Archiving same original cycle permits one Fire and persists one admitted run/budget. Held cycle read is drained by stop and resumes into project_disabled without claim. Exact Error/undefined read refusals reach caller with original native state/cycle bytes unchanged.',
  remaining: 'Direct original scheduler with native W5 files and fixed clock/injected Fire, not full phases or public Gateway. Archived ID remains in state and is explicitly observed; no automatic cycle replacement claim. Capacity check precedes lock and is not an atomic distributed capacity claim. Duplicate plan IDs/corrupt schemas, concurrent cycle growth, multiple process writers, real channel/provider effects and crash durability remain separate.',
  focused_dependency_diagnostics: 0, type_diagnostics: join(root, 'workspace-focused-type-diagnostics.log'),
  copied_type_limit: 'Initial b type command used workspace rootDir and fixture omitted required WorkspaceHandle.runId; original diagnostics preserved. Fixture corrected in c; c copied-only type command retains five TS7016 because copier omitted existing composition .d.mts declarations. Current test/imported dependency check separately passes0. No production/dependency edit or old closure promotion.',
  fixture_attempts: ['W5-0503-ao-cycle-capacity-a', 'W5-0503-ao-cycle-capacity-b'],
  report: 'reviews/ao-cycle-capacity-2260.md', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, independent_review: 'W4 pending' };
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n')
    + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
add(join(base, 'reviews/ao-cycle-capacity-2260.jsonl'), JSON.stringify(entry) + '\n');
add(join(base, entry.report), '# W5 Native Cycle Capacity 2260\n\nAUTHOR_EXECUTED_BOUNDED: final c3/3, '
  + run.started_at + ' to ' + run.finished_at + ', exit0/drift0.\n\n' + entry.covered + '\n\n'
  + entry.remaining + '\n\n' + entry.copied_type_limit + '\n\n'
  + 'Three new selected names extend252 to255; no new finding or first red. Historical41 first-red assertions/31 findings, eight FIXED_PENDING_REVIEW and PT01 OPEN_CONFIRMED remain unchanged.33 accepted bounded W6 groups remain unchanged. Original earlier tests and first reds retained. W4/PT01 owner response still absent from coordination files. Goal active; no whole clause or repository typecheck acceptance.\n');
const clausePath = join(base, 'clauses.jsonl'); let bound = 0;
for (const before of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!entry.clauses.includes(row.subrequirement_id)) continue;
  assert.ok(!row.ao_cycle_capacity_2260); bound++;
  row.ao_cycle_capacity_2260 = { evidence: entry, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(clausePath, before, JSON.stringify(row));
}
assert.equal(bound, entry.clauses.length);
const update = 'Checkpoint2260: original Scheduler native cycle capacity/preclaim stop/read refusal3/3 in c, current test/imported-dependency diagnostics0; three new unique selected names252 to255. Earlier a/b and copied-only type fixture/declaration diagnostics preserved. Native active full cycle blocks before UUID/lock/budget and cold block survives; archive permits one injected Fire; stop drains held cycle read; Error/undefined read cause retained. No new defect,41 historical first-red assertions/31 findings unchanged, eight repairs pending W4/PT01 owner request unchanged,33 bounded W6 groups. No production edit, whole clause/current full closure or goal completion. Report reviews/ao-cycle-capacity-2260.md.';
for (const name of ['status.md', 'handoff.md', 'reviews/local-obligations-0503.md', 'reviews/remaining-obligations-1440.md',
  'reviews/other-obligations-1580.md', 'reviews/task-goal-plugin-source-1850.md']) {
  const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update);
}
const file = join(base, 'changes.jsonl'), last = read(file).trimEnd().split('\n').at(-1);
replace(file, last, last + '\n' + JSON.stringify({ id: entry.id, author: 'W5', production: [], report: entry.report,
  run_id: run.run_id, unique_selected_green_names: 255, whole_clause_pass: false }));
patch += '*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8', maxBuffer: 1024 * 1024 }));
