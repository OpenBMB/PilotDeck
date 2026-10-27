import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join, relative, resolve } from 'node:path';

const workspace = process.cwd();
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-resource-repair-frozen-20261025-2300';
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json'));
const candidate = manifest.candidate;
const predecessor = json(join(prior, 'candidate.json'));
const runs = ['repair', 'original', 'legacy-supplement'].map(name => json(join(out, name + '-receipt.json')));
assert.deepEqual(runs.map(run => [run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit]),
  [[7, 0, 0, true], [7, 1, 1, true], [4, 1, 1, true]]);
for (const run of runs) assert.deepEqual(run.drift, []);
const types = json(join(out, 'types-receipt.json'));
assert.equal(types.exit_code, 0);
assert.equal(types.diagnostics.length, 0);
const changes = new Set(manifest.changed);
const sourceDifferences = [];
const copyMetadata = [];
for (const row of manifest.sources) {
  assert.equal(statSync(row.copy).size, row.bytes, row.file);
  copyMetadata.push({ file: row.file, copy: row.copy, bytes: statSync(row.copy).size,
    copy_mtime_ms: statSync(row.copy).mtimeMs, recorded_source_mtime_ms: row.source_mtime_ms });
  if (changes.has(row.file)) {
    assert.ok(readFileSync(join(workspace, row.file)).equals(readFileSync(row.copy)), row.file);
  } else {
    assert.ok(readFileSync(join(predecessor.candidate, row.file)).equals(readFileSync(row.copy)), row.file);
  }
  const previous = join(predecessor.candidate, row.file);
  if (!existsSync(previous) || !readFileSync(previous).equals(readFileSync(row.copy))) sourceDifferences.push(row.file);
}
assert.deepEqual(sourceDifferences.sort(), [...changes].sort());
for (const row of manifest.controls) assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)), row.file);
const priorDependencies = json(join(prior, 'dependency-inputs.json'));
const dependencyRows = [];
const danglingLinks = [];
for (const row of priorDependencies) {
  const file = relative(predecessor.candidate, row.path), copy = join(candidate, file), info = lstatSync(copy);
  assert.equal(info.size, row.bytes, file);
  if (row.kind === 'symlink') {
    assert.equal(readlinkSync(copy), row.target, file);
    assert.ok(resolve(copy, '..', row.target).startsWith(candidate + '/'), file);
    if (existsSync(copy)) assert.ok(realpathSync(copy).startsWith(candidate + '/'), file);
    else { assert.equal(existsSync(row.path), false, file); danglingLinks.push(file); }
  } else {
    assert.ok(readFileSync(row.path).equals(readFileSync(copy)), file);
  }
  dependencyRows.push({ file, copy, predecessor: row.path, kind: row.kind, bytes: info.size,
    mtime_ms: info.mtimeMs, ...(row.kind === 'symlink' ? { target: row.target } : {}) });
}
let actualEntries = 0;
function countEntries(directory) {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (lstatSync(path).isDirectory()) countEntries(path); else actualEntries++;
  }
}
for (const directory of ['node_modules', 'packages/sdk/dist', 'packages/sdk/generated', 'src/extension/plugins/builtin']) {
  countEntries(join(candidate, directory));
}
assert.equal(actualEntries, priorDependencies.length);
const historical = json(join(prior, 'preservation.json'));
for (const row of historical) {
  assert.equal(statSync(row.source).mtimeMs, row.source_mtime_ms);
  assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)));
}
const verification = {
  checked_at: new Date().toISOString(), candidate, predecessor: manifest.predecessor,
  captured_source_inputs: manifest.sources.length, source_differences_from_predecessor: sourceDifferences,
  copy_metadata: copyMetadata,
  changed_sources_equal_current: true, unchanged_sources_equal_predecessor: true,
  exact_original_control_files: manifest.controls, dependencies: { entries: dependencyRows.length,
    byte_equal_predecessor: true, all_symlinks_internal: true, actual_entries: actualEntries, inherited_dangling_links: danglingLinks },
  preserved_first_red: join(prior, 'supplement-receipt.json'), historical_preservation_drift: [],
  inherited_selected_metadata: 'Provenance from predecessor tar only; PluginRuntime is intentionally changed. No new W6 native26 execution or acceptance.',
  runs, types, whole_clause_pass: false, parent_acceptance: 0,
};
const report = 'reviews/r70-resource-repair-frozen-20261025.md';
let patch = '*** Begin Patch\n';
function add(file, text) {
  assert.ok(!existsSync(file), file);
  patch += '*** Add File: ' + file + '\n' + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  assert.ok(read(file).includes(before), file);
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, rows) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n'));
}
const counts = Object.fromEntries(['runs.jsonl', 'coordination-requests.jsonl', 'changes.jsonl', 'defects.jsonl'].map(name =>
  [name, read(join(base, name)).trimEnd().split('\n').length]));
assert.deepEqual(counts, { 'runs.jsonl': 1158, 'coordination-requests.jsonl': 590, 'changes.jsonl': 249, 'defects.jsonl': 74 });
add(join(out, 'dependency-correspondence.json'), JSON.stringify(dependencyRows, null, 2));
add(join(out, 'verification.json'), JSON.stringify(verification, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(verification, null, 2));
add(join(base, report), `# R70 Resource Reconstruction Repair

Authorized R70 cancellation resource repair is frozen at ${candidate}. This is an author repair pending W4 independent disposition. The original 1715-c resource counterexample remains unchanged: cancellation succeeded but its shallow wrapper called the disposed original router. New behavior requires builtin rebuild() to create fresh contributions and a validate() callback that confirms resource usability before publication. Missing factory, original callback reuse, identity mismatch or failed validation leaves result_unknown and the deletion fence installed. New resources created before verification failure receive cleanup; cleanup errors are retained. Factories/validators are trusted plugin capabilities; callback identity alone cannot detect every distinct wrapper over shared state.

New repair controls: 7/7 natural exit0. Actual resource1 is disposed, factory creates resource2, validation invokes its router, publication exposes usable resource2, refresh retains it, and final runtime teardown disposes resource2 exactly once. Original closed router still throws. Separate no-factory, false/throwing validation, wrong identity, shallow callback reuse and held validation cases assert refusal or continued sealing. Raw TAP: ${out}/repair.log; full command/cwd/times/exit and names: repair-receipt.json.

The exact unchanged original R70 pair now has 7pass/1fail, natural exit1. The failing original W4 cancellation control supplies no rebuild factory and expects success; the tightened authorized contract explicitly refuses it with result_unknown. The unchanged legacy supplement is 4pass/1fail, natural exit1: its first no-factory test also expects cancellation success, while disk reconstruction failure/retry, held full/style publication and held native reconstruction controls pass. These are retained failed commands, not advertised as original8/8 or a newly accepted contract. W4 must decide the original-control disposition independently. New7 explicitly asserts the intended no-factory refusal and real factory success. No original test/log/receipt was edited.

Full focused type check: 17 roots, ${types.sources} source files, selected0/dependency0, exit0. Full raw output/command/roots/times: ${out}/types-raw.log and types-receipt.json. Historical broad exit2 remains historical; no replacement of missing historical raw compiler evidence.

Candidate manifest binds ${manifest.sources.length} source paths/lengths/source mtimes; verification.json additionally records actual copy mtimes because copying can round timestamp precision. Exactly two production files plus the new7 test differ from private1715-c; all remaining source bytes and exact original test bytes compare equal. ${dependencyRows.length} private node_modules/SDK/builtin entries compare byte-equal to predecessor, all symlink target paths and existing real targets stay candidate-local. ${danglingLinks.length} inherited dangling internal package links are listed in verification.json; selected behavior/type commands did not require them, and this is not an all-package installability claim. dependency-correspondence.json and verification.json record the check. Inherited selected/tar fields in candidate.json describe provenance, not equality of changed Runtime or another W6 native26 run. This successor has no new W6 independent acceptance. 1715-c preserved historical source/copy bytes/mtimes and first red are unchanged.

This batch registers three actual frozen behavior commands, including both failed legacy commands. Type check is attached to those runs. 1161 runs/591 coordination/74 raw defects/531 subrequirements/250 changes. Documentary correction: 1715-c had1436 type sources, not b's1440; new repair has1437. Original67/1096 unchanged, whole_clause_pass=false, parent_acceptance0, goal ACTIVE. No cross-chat send, W4/W6 edit, build, commit, deployment or external provider effects.
`);
append('runs.jsonl', runs.map(run => ({ ...run, review_report: report,
  classification: run === runs[0] ? 'AUTHOR_REPAIR_NEW_RESOURCE_AND_EXPLICIT_REFUSAL_PASS_PENDING_W4' : 'UNCHANGED_LEGACY_CONTROL_EXPECTS_NO_FACTORY_SUCCESS_PRESERVED_FAILURE',
  focused_type_check: join(out, 'types-receipt.json'), production_edits: manifest.changed.slice(0, 2), windows: 'USER_EXCLUDED_NOT_TESTED' })));
append('coordination-requests.jsonl', [{ request_id: 'W5-R70-RESOURCE-REPAIR-FROZEN-20261025', responds_to: 'Authorized23:00 R70 cancellation resource repair delegation',
  status: 'AUTHOR_REPAIRED_FROZEN_NEW7_PASS_ORIGINAL7_OF8_PENDING_W4', report, candidate: join(out, 'candidate.json'),
  original_first_red: join(prior, 'supplement-receipt.json'), new_repair: runs[0].receipt, original_controls: runs[1].receipt,
  legacy_supplement: runs[2].receipt, types: join(out, 'types-receipt.json'), cross_chat_message_sent: false,
  whole_clause_pass: false, parent_acceptance: 0 }]);
append('changes.jsonl', [{ change_id: 'W5-R70-RESOURCE-REPAIR-FROZEN-20261025', report, runs_added: 3,
  candidate: join(out, 'candidate.json'), production_edits: manifest.changed.slice(0, 2), original_red_preserved: true,
  independent_acceptance: false, documentation_correction: '1715-c types1436; predecessor b1440', whole_clause_pass: false }]);
const defectsPath = join(base, 'defects.jsonl');
const oldDefect = read(defectsPath).trimEnd().split('\n').find(line => JSON.parse(line).id === 'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01');
const defect = JSON.parse(oldDefect);
replace(defectsPath, oldDefect, JSON.stringify({ ...defect, status: 'AUTHOR_REPAIRED_PENDING_W4_INDEPENDENT_REVIEW', production_repair: true,
  repair_authorized: true, repair_evidence: { report, candidate: join(out, 'candidate.json'), receipt: runs[0].receipt,
    original_controls: runs[1].receipt, legacy_supplement: runs[2].receipt, types: join(out, 'types-receipt.json'),
    first_red_preserved: true, original8_pass: false, independent_review: 'PENDING_W4', whole_clause_pass: false } }));
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  const corrected = first.replace('types selected0/dependency0/1440', 'types selected0/dependency0/1436');
  replace(path, first, '2026-10-25 R70 authorized resource repair frozen:new7/7 natural0;unchanged original7/8 and legacy4/5 natural1 reflect explicit no-factory result_unknown refusal.1437-source type0,889 inputs/private70755 dependencies;1715-c first red preserved;W4 independent disposition pending.1161 runs/591 coordination/74 raw defects/531 subrequirements/250 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + corrected);
}
const delivery = join(base, 'reviews/r70-frozen-successor-delivery-20261025.md');
const typeLine = read(delivery).split('\n').find(line => line.startsWith('Complete focused type output:'));
replace(delivery, typeLine, typeLine.replace(';1440 source files', ';1436 source files'));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1161, coordination: 591, changes: 250, raw_defects: 74, sourceDifferences, dependencyEntries: dependencyRows.length }));
