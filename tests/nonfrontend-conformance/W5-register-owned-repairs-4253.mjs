import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.equal(rows(join(base, 'runs.jsonl')).length, 686);
const ao = 'src/always-on/tool/AlwaysOnDiscoveryPlanTool.ts', task = 'src/task/runtime/BackgroundTaskRuntime.ts';
const originalRoots = ['r3300-ao-plan-input-4130-a', 'r3300-task-input-4190-a'].map(n => join(artifacts, n));
const replacements = [
  [['      let parsed;', '      const command = structuredClone(input);\n      let parsed;'],
    ['parsePlanMarkdown(input.content,', 'parsePlanMarkdown(command.content,'], ['title: input.title.trim()', 'title: command.title.trim()'],
    ['summary: input.summary.trim()', 'summary: command.summary.trim()'], ['rationale: input.rationale.trim()', 'rationale: command.rationale.trim()'],
    ['dedupeKey: input.dedupeKey.trim()', 'dedupeKey: command.dedupeKey.trim()']],
  [['    const taskId = randomUUID();', '    const command = structuredClone(spec);\n    const taskId = randomUUID();'],
    ['agentId: spec.agentId,', 'agentId: command.agentId,'], ['sessionId: spec.sessionId,', 'sessionId: command.sessionId,'],
    ['kind: spec.kind ??', 'kind: command.kind ??'], ['command: spec.command,', 'command: command.command,'],
    ['cwd: spec.cwd,', 'cwd: command.cwd,'], ['env: spec.env,', 'env: command.env,']]
];
for (const [i, file] of [ao, task].entries()) {
  let expected = read(join(originalRoots[i], file));
  for (const [before, after] of replacements[i]) { assert.ok(expected.includes(before)); expected = expected.replaceAll(before, after); }
  assert.equal(read(join(cwd, file)), expected, 'Only authorized command snapshot delta:' + file);
}
const tests = ['tests/nonfrontend-conformance/W5-ao-plan-input-4130.spec.ts', 'tests/nonfrontend-conformance/W5-task-input-4190.spec.ts'];
for (const [i, file] of tests.entries()) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(originalRoots[i], file))));
const preservedRoot = join(artifacts, 'preserved-owned-command-4253'); assert.ok(!existsSync(preservedRoot)); mkdirSync(preservedRoot);
const preserved = [];
for (const [i, root] of originalRoots.entries()) for (const file of ['receipt.json', 'test.log', 'candidate.json', 'focused-types-3810.json', [ao, task][i], tests[i]]) {
  const original = join(root, file), copy = join(preservedRoot, 'original-' + preserved.length);
  copyFileSync(original, copy); preserved.push({ original, copy, bytes: statSync(original).size, mtime_ms: statSync(original).mtimeMs });
}
const names = ['r3300-ao-plan-repair-4250-a', 'r3300-task-input-repair-4251-a', 'r3300-owned-command-controls-4252-a'];
const runs = names.map((name, i) => {
  const root = join(artifacts, name), run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, [1, 1, 11][i]); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
  const manifest = JSON.parse(read(run.candidate)); for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
  for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
  return { ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: 'reviews/owned-command-repairs-4253.md' };
});
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const status = 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW';
const report = 'reviews/owned-command-repairs-4253.md';
const common = { status, authorization: 'User coordinator23:16 explicit delegation:only AlwaysOnDiscoveryPlanTool.ts and BackgroundTaskRuntime.ts;owned input once at admission,consistent metadata/content/provider/durable identity;preserve quota/partial persistence/errors/single execution,no automatic retry;4130/4190 first-red tests unchanged;exact W4 local handoff,no cross-chat sends.',
  report, runs, preserved, production: [ao, task], controls_candidate: runs[2].candidate,
  proven: 'Original unchanged4130 and4190 each1/1. Controls11/11 include two new getter/clone/quota/stopped/explicit-retry assertions and nine unchanged original4040/1870/2710 persistence/lifetime assertions. Focused strict noEmit0/1350,0/213,0/1353. Exact native Error getter and DataCloneError identity before effects;no automatic retries;quota/stopped/retired input getters untouched. Both current sources equal original first-red source plus only authorized substitutions.',
  remaining: 'W4 independent exact review pending. Direct public tool/Port only;other actors,ToolRuntime,AgentLoop or wire mutation unexecuted. No broad concurrency/physical process/cross-process/durable-history acceptance. structuredClone now rejects uncloneable extensions with native DataCloneError. Getter exceptions propagate as original values;new snapshot reads own enumerable input once after original guards.',
  source_delta: 'Original4130/4190 source plus only admitted command snapshot and references;existing group-disposal and all unrelated dirty changes retained.', whole_clause_pass: false };
const repairs = [
  { ...common, id: 'W5-4253-AO23-AUTHORIZED-REPAIR', defect_id: 'W5-AO-23', production: [ao], original_source: join(originalRoots[0], ao), candidate: runs[0].candidate,
    detail: 'After original context/quota checks and call-count increment,snapshot input once;parse command.content and create all metadata from same command. Markdown/index remain original order,partial Markdown on index refusal preserved;no new concurrency claim.' },
  { ...common, id: 'W5-4253-TASK01-AUTHORIZED-REPAIR', defect_id: 'W5-TASK-01', production: [task], original_source: join(originalRoots[1], task), candidate: runs[1].candidate,
    detail: 'After original active runtime/maxTasks checks,snapshot spec once before ID/entry/output/admission;task identity and provider command/cwd/env use same owned command. Original activeStarts finally drains snapshot refusal;no provider/write on getter/clone failure.' }
];
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
for (const [i, file] of [ao, task].entries()) {
  const result = spawnSync('git', ['diff', '--no-index', '--', join(originalRoots[i], file), join(cwd, file)], { encoding: 'utf8' }); assert.equal(result.status, 1);
  add(join(base, 'reviews/owned-command-repair-4253-' + ['ao23', 'task01'][i] + '.diff'), result.stdout);
}
add(join(base, 'reviews/owned-command-repairs-4253.json'), JSON.stringify({ ...common, repairs }, null, 2));
add(join(base, report), `# W5 Authorized Owned Command Repairs4253

AO23 and TASK01 ${status}. Coordinator23:16 explicitly authorized exactly two W5 production files. ${repairs[0].detail} ${repairs[1].detail}

${common.proven}

${common.remaining}

Original4130/4190 tests unchanged;12 original receipts/logs/manifests/types/source/tests preserved byte-equal with unchanged mtimes. Each current production source is independently reconstructed from its original red by only the authorized substitutions,not a git-base reset. Separate AO23/TASK01 diffs and exact sparse candidate manifests accompany JSON. Native clone errors/getter Error are not wrapped;original admission guards retain precedence. AO planCallCount still increments before snapshot/validation failures;successful prior plan prevents reading new input. Task activeStarts decrements on snapshot error and late starts after disposal do not read input. Existing partial persistence and cached provider cleanup errors are unchanged.

W4 local review handoff:AO23 candidate ${runs[0].candidate};TASK01 candidate ${runs[1].candidate};shared controls candidate ${runs[2].candidate}. Three actual runs1/1,1/1,11/11,not synthetic13/13 suite. No message sent. CR16 remains separate4062 already delegated to W4;this does not countersign W5 repairs.

689 unique W5 runs/369 selected green names(+4130,+4190,+2 new controls)/193 coordination rows;116 detailed parents/61 remaining.65 W6 repaired groups/provider10/original67 findings and1096 parents unchanged. Goal unchanged ACTIVE;Windows USER_EXCLUDED_NOT_TESTED,no parent/global acceptance or local-exhaustion claim.
`);
const defectsPath = join(base, 'defects.jsonl');
for (const before of read(defectsPath).trimEnd().split('\n')) { const row = JSON.parse(before), repair = repairs.find(r => r.defect_id === row.id); if (!repair) continue; row.status = status; row.repair_authorized = true; row.production_repair = true; row.repair_4253 = repair; replace(defectsPath, before, JSON.stringify(row)); }
for (const [file, idKey] of [['clauses.jsonl', 'subrequirement_id'], ['reviews/remaining-disposition-3720.jsonl', 'parent_id']]) {
  const path = join(base, file); for (const before of read(path).trimEnd().split('\n')) {
    const row = JSON.parse(before), domain = row[idKey].split('/')[0]; if (!['task', 'always-on'].includes(domain)) continue;
    const repair = repairs[domain === 'task' ? 1 : 0]; row.owned_command_repair_4253 = { report, defect_id: repair.defect_id, status, candidate: repair.candidate, controls_candidate: runs[2].candidate, coverage: repair.detail, remaining: common.remaining, whole_clause_pass: false }; replace(path, before, JSON.stringify(row));
  }
}
append(join(base, 'runs.jsonl'), runs);
append(join(base, 'coordination-requests.jsonl'), repairs.map(r => ({ request_id: r.id, owner: 'W4', status, defect_id: r.defect_id, report, candidate: r.candidate, controls_candidate: r.controls_candidate,
  request: 'Independent exact candidate review after coordinator23:16 delegated production repair;unchanged original first-red,guard/error/partial persistence controls. Other actor/wire scope excluded.', cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-4253-AUTHORIZED-OWNED-COMMAND-REPAIRS', production: [ao, task], authorization: common.authorization, new_runs: runs.map(r => r.run_id),
  w5_runs: 689, selected_w5_green_names: 369, bounded_w6_repaired_groups: 65, queue_rows: 193, whole_clause_pass: false }]);
const update = 'Checkpoint4253:coordinator23:16 authorized AO23/TASK01 owned command repairs only2 W5 files. Unchanged original4130/4190 each1/1 strict0/1350 and0/213;controls11/11 strict0/1353 preserves getter/clone exact errors,quota/stopped gating,explicit retry and9 original partial-persistence/group controls.12 first-red records bytes/mtime preserved;source exact original+authorized delta;W4 local candidates ready,no cross-chat send.689 runs/369 W5 names/65 W6 groups/193 queue;116 detailed/61 remain. AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW;goal unchanged ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 689, queue: 193, names: 369, preserved: 12, status, goal_modified: false }));
