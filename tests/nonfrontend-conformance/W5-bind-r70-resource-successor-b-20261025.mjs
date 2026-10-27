import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, lstatSync, readFileSync, readlinkSync } from './W5-archive-inputs-20261026.mjs';
import { join, relative } from 'node:path';

const base = join(process.cwd(), 'docs/plan/nonfrontend-conformance/W5/remediation');
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-resource-repair-frozen-20261025-2300';
const out = prior + '-b';
const read = path => readFileSync(path, 'utf8'), json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), previous = json(join(prior, 'candidate.json'));
const types = json(join(out, 'types-receipt.json'));
const runs = ['repair', 'original', 'legacy-supplement'].map(name => json(join(out, name + '-receipt.json')));
assert.deepEqual(runs.map(run => [run.counts.pass, run.counts.fail, run.exit_code, run.natural_exit]), [[8, 0, 0, true], [7, 1, 1, true], [4, 1, 1, true]]);
assert.equal(types.exit_code, 0);
const differences = [];
for (const row of manifest.sources) {
  const old = join(previous.candidate, row.file);
  assert.ok(readFileSync(row.copy).equals(readFileSync(join(process.cwd(), row.file))) || !manifest.changed.includes(row.file), row.file);
  if (!readFileSync(old).equals(readFileSync(row.copy))) differences.push(row.file);
}
assert.deepEqual(differences.sort(), ['src/extension/plugins/runtime/PluginRuntime.ts', 'tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts'].sort());
const dependencies = json(join(prior, 'dependency-correspondence.json'));
for (const row of dependencies) {
  const copy = join(manifest.candidate, relative(previous.candidate, row.copy));
  assert.equal(lstatSync(copy).size, row.bytes, row.file);
  if (row.kind === 'symlink') assert.equal(readlinkSync(copy), row.target, row.file);
  else assert.ok(readFileSync(row.copy).equals(readFileSync(copy)), row.file);
}
for (const row of manifest.controls) assert.ok(readFileSync(row.original).equals(readFileSync(row.copy)), row.file);
for (const run of runs) assert.deepEqual(run.drift, []);
const report = 'reviews/r70-resource-repair-successor-b-20261025.md';
const verification = { candidate: manifest.candidate, predecessor: previous.candidate, differences,
  sources: manifest.sources.length, private_dependency_entries: dependencies.length, dependencies_byte_equal: true,
  dependency_limits: 'Inherits verified internal links and one unused dangling pilotdeck-desktop link from2300/c.',
  types, runs, original_tests_unchanged: true, whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(file, content) {
  assert.ok(!existsSync(file));
  patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, rows) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  replace(file, last, last + '\n' + rows.map(JSON.stringify).join('\n'));
}
for (const [name, count] of [['runs.jsonl', 1162], ['coordination-requests.jsonl', 592], ['changes.jsonl', 251]]) {
  assert.equal(read(join(base, name)).trimEnd().split('\n').length, count);
}
add(join(out, 'verification.json'), JSON.stringify(verification, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(verification, null, 2));
add(join(base, report), `# R70 Resource Repair Successor B

New frozen review target:${manifest.candidate}. B supersedes2300 author repair only: empty builtin rebuild result now explicitly refuses result_unknown instead of falling back to disk loading without validation. A new control creates a valid plugin.json and asserts refusal/fence persistence. Before the first b execution the fixture filename was corrected from manifest.json to the actual loader's plugin.json;manifest records this pre-execution correction. No executed candidate was modified. Earlier2300 logs/receipts remain unchanged.

New repair8/8 natural exit0;exact unchanged original7/8 natural exit1;legacy supplement4/5 natural exit1. Both legacy failures still expect success without a factory,contrary to the authorized refusal contract. New8 verifies actual fresh usable router/disposal,missing/empty factory refusal,false/throwing verification,identity mismatch,shallow callback reuse and held validation. Raw commands/TAP/times are in ${out}/*-receipt.json and corresponding logs. New8 is not original8 acceptance. W4 independent disposition remains pending.

Full17-root type check:${types.sources} source files,selected0/dependency0,exit0;raw ${out}/types-raw.log. Verification compares all889 source inputs to2300:only Runtime and repair test differ;protocol is identical. All70755 dependency/SDK/builtin entries compare equal,including internal symlink targets and inherited unused dangling pilotdeck-desktop link. Original R70 files and1715-c first red remain preserved. This successor does not include the separate W6 alignment candidate or claim formal Web integration.

Author repair pending W4;1165 runs/593 coordination/74 raw defects/531 subrequirements/252 changes. Original67/1096 unchanged. Goal ACTIVE;whole_clause_pass=false;parent_acceptance0. No cross-chat sends,W4/W6 edits,build,commit,deployment or external provider effects.
`);
append('runs.jsonl', runs.map(run => ({ ...run, review_report: report, focused_type_check: join(out, 'types-receipt.json'),
  classification: run === runs[0] ? 'AUTHOR_RESOURCE_REPAIR_B8_PASS_PENDING_W4' : 'UNCHANGED_LEGACY_NO_FACTORY_SUCCESS_EXPECTATION_PRESERVED_FAILURE',
  production_edits: ['src/extension/plugins/protocol/plugin.ts', 'src/extension/plugins/runtime/PluginRuntime.ts'] })));
append('coordination-requests.jsonl', [{ request_id: 'W5-R70-RESOURCE-REPAIR-B-20261025', status: 'AUTHOR_B8_PASS_ORIGINAL7_OF8_PENDING_W4',
  report, candidate: join(out, 'candidate.json'), receipt: runs[0].receipt, types: join(out, 'types-receipt.json'),
  cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0 }]);
append('changes.jsonl', [{ change_id: 'W5-R70-RESOURCE-REPAIR-B-20261025', report, runs_added: 3,
  production_edits: ['src/extension/plugins/runtime/PluginRuntime.ts'], original_red_preserved: true, whole_clause_pass: false }]);
const defects = join(base, 'defects.jsonl');
const old = read(defects).trimEnd().split('\n').find(line => JSON.parse(line).id === 'W5-PLUGIN-DELETE-CANCELLED-RESOURCE-01');
replace(defects, old, JSON.stringify({ ...JSON.parse(old), repair_successor_b: { report, candidate: join(out, 'candidate.json'),
  receipt: runs[0].receipt, original_controls: runs[1].receipt, legacy_supplement: runs[2].receipt,
  original8_pass: false, independent_review: 'PENDING_W4', whole_clause_pass: false } }));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 R70 resource repair successor-b:new8/8 natural0;original7/8 and legacy4/5 preserve no-factory refusal mismatch,types0/1437.889 source/private70755 dependency inputs verified;W4 pending.W6 alignment independent17/17 remains native-only.1165 runs/593 coordination/74 defects/531 subrequirements/252 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
