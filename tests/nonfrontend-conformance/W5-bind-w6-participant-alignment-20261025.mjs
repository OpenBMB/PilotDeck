import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const base = join(process.cwd(), 'docs/plan/nonfrontend-conformance/W5/remediation');
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-participant-alignment-independent-20261025';
const read = path => readFileSync(path, 'utf8');
const json = path => JSON.parse(read(path));
const manifest = json(join(out, 'candidate.json')), run = json(join(out, 'receipt.json')), types = json(join(out, 'types-receipt.json'));
assert.equal(run.counts.pass, 17); assert.equal(run.counts.fail, 0); assert.equal(run.exit_code, 0);
assert.equal(run.natural_exit, true); assert.deepEqual(run.drift, []); assert.equal(types.exit_code, 0);
for (const row of manifest.inputs) assert.ok(readFileSync(row.source).equals(readFileSync(row.copy)), row.file);
const report = 'reviews/w6-participant-alignment-independent-20261025.md';
const details = { report, candidate: join(out, 'candidate.json'), receipt: run.receipt, types: join(out, 'types-receipt.json'),
  selected_tar_inputs: manifest.selected.length, source_inputs: manifest.inputs.length, private_dependencies: manifest.dependencies.length,
  disposition: 'INDEPENDENTLY_VERIFIED_BOUNDED_NATIVE17_WEB_CONSUMER_NOT_ALIGNED',
  original_test_files_unchanged: true, full_web_integration_accepted: false, current_workspace_equality_claimed: false,
  web_consumer_source: { file: 'ui/server/utils/plugin-runtime-owner.js', lines: [113, 116, 117],
    limitation: 'Frozen consumer writes unversioned prepared deletion before calling compatibility adapter; new stage writer refuses the existing same-binding unversioned row. W6 report already requires W8 consumption.' },
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
function add(file, value) {
  assert.ok(!existsSync(file), file);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
}
function replace(file, before, after) {
  patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n';
}
function append(name, row) {
  const file = join(base, name), lines = read(file).trimEnd().split('\n');
  replace(file, lines.at(-1), lines.at(-1) + '\n' + JSON.stringify(row));
}
for (const [name, expected] of [['runs.jsonl', 1161], ['coordination-requests.jsonl', 591], ['changes.jsonl', 250]]) {
  assert.equal(read(join(base, name)).trimEnd().split('\n').length, expected);
}
add(join(base, report.replace('.md', '.json')), JSON.stringify(details, null, 2));
add(join(base, report), `# W6 Participant Alignment Independent Review

Independently executed exact four original W6 test files from the alignment selected-inputs.tar:17/17, natural exit0, no force-exit. Raw TAP:${out}/test.log; complete command/cwd/times/names:${out}/receipt.json. Exact11 type roots plus imported dependencies:1433 sources,selected0/dependency0,exit0;full raw ${out}/types-raw.log. This accepts only the frozen native17 scope.

Frozen candidate:${manifest.candidate}. All28 selected tar entries were extracted unchanged. Manifest binds894 source files,70755 private dependency/SDK/builtin entries and their provenance; transitive closure is the private1715-c capture, with W6 tar inputs overlaid. Original tar bytes compare equal after execution; recorded input drift0. The one inherited dangling pilotdeck-desktop link remains internal and unused by these selected commands. This is not whole-current-source, historical complete dependency closure or all-package installability acceptance. The later W5 resource repair is a separate candidate and is not silently included.

Native SQLite tests cover the original owner.deletion row with no second table, prepared/completion/version/managed-root refusal, Gateway release before local release, SDK drain/reconstruction, authority child-process refusal and barrier/wire negative controls. Actual Web consumer is still unaligned in this selected tar:ui/server/utils/plugin-runtime-owner.js113 writes owner.deletion={...binding,stage} without version;116 records prepared before117 invokes the compatibility adapter. The new stage writer refuses that same-binding unversioned prepared row. This matches the W6 report's explicit requirement for W8 to consume recordPluginDeletionParticipantStage and preserve enriched fields. It is a known incomplete integration boundary established by source inspection, not a new executed Web defect or a claim that17 tests covered that caller.

Web subprocess/config/file observations in native tests are fixture-driven. Actual W8 helper consumer,authenticated HTTP/WS and original subprocess deletion remain unverified. Do not promote native17 or historical native26 into whole-chain success. W4 owns independent disposition of the separate W5 R70 resource repair. No W4/W6/production files edited,no cross-chat sends,build,commit,deployment or external provider effects.1162 runs/592 coordination/74 raw defects/531 subrequirements/251 changes;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.
`);
append('runs.jsonl', { ...run, review_report: report, focused_type_check: join(out, 'types-receipt.json'),
  classification: details.disposition, production_edits: [], windows: 'USER_EXCLUDED_NOT_TESTED' });
append('coordination-requests.jsonl', { request_id: 'W5-W6-PARTICIPANT-ALIGNMENT-INDEPENDENT-20261025', status: details.disposition,
  ...details, cross_chat_message_sent: false });
append('changes.jsonl', { change_id: 'W5-W6-PARTICIPANT-ALIGNMENT-INDEPENDENT-20261025', report,
  runs_added: 1, production_edits: [], full_web_integration_accepted: false, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 participant alignment independently17/17 natural0;11-root types0/1433,exact28 tar inputs/private candidate.Original Web consumer remains unaligned;formal chain unaccepted.R70 author repair new7 pass/original7of8 awaits W4.1162 runs/592 coordination/74 raw defects/531 subrequirements/251 changes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
console.log(JSON.stringify({ runs: 1162, coordination: 592, changes: 251, disposition: details.disposition }));
