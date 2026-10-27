import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const prior = 'reviews/plugin-generation-scope-mapping-20261025';
const historical = json(join(base, prior + '.json'));
assert.ok(historical.reused_evidence.some(item => item.scope.includes('PL04 original shutdown acquisition counterexample remains open')));
const r65 = json(join(base, 'reviews/w4-r65-consumed-20261025.json'));
const admission = r65.receipts.find(item => item.key === 'admission');
assert.equal(admission.counts.pass, 1); assert.equal(admission.counts.fail, 0);
const manifest = json(admission.candidate);
const drift = manifest.files.filter(file => !readFileSync(join(manifest.candidate, file)).equals(readFileSync(join(workspace, file))));
assert.deepEqual(drift, []);
const source = read(join(workspace, 'src/extension/plugins/runtime/PluginRuntime.ts'));
assert.ok(source.includes('this.disposalRequested = true;'));
assert.equal(source.split('this.assertContributionAdmission();').length - 1, 3);
assert.ok(source.includes('if (this.disposalRequested)'));
const report = 'reviews/plugin-generation-r65-successor-20261025.md';
const evidence = { status: 'PL04_BOUNDED_R65_SUCCESSOR_TO_HISTORICAL_GENERATION_MAPPING',
  historical_report: prior + '.md', historical_evidence: prior + '.json',
  successor_report: 'reviews/w4-r65-consumed-20261025.md', admission,
  captured_inputs: manifest.files.length, current_drift_at_registration: drift,
  covered: 'R65 unchanged4290 independently1/1 verifies all three Runtime lease acquisition methods reject during dispose while an admitted refresh is pending. All24 frozen inputs remain byte-equal to current checkout. Separate original1730 lease1/1 remains distinct;no behavior or compiler rerun and no combined acceptance count.',
  superseded: 'The earlier generation mapping statement PL04 remains open and its reused plugins-disposition-4300 counterexample wording are historical only. They are superseded for exact disposal-time contribution admission by consumed R65. Earlier current_correspondence entries record the old registration time,not a present whole-tree equality claim.',
  remaining: 'Project generationId remains a string project-runtime identity;plugin generation remains numeric and local to a registry. No public enumeration of bound session/catalog scopes,registry lifetime identity,per-retired-instance durable release completion/failure or atomic display-style freshness follows from PL04 repair. No new wire fields,full Gateway/provider physical disposal,current full dependency closure or containing clause acceptance.',
  behavior_runs_added: 0, production_edits: [], new_wire_fields: [], whole_clause_pass: false,
  parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED', goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1099);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 542);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Plugin Generation R65 Successor\n\n' + [evidence.covered, evidence.superseded, evidence.remaining,
  '1099 runs/543 coordination/73 raw defects/531 subrequirements;zero new execution;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
const oldFile = join(base, prior + '.md'), heading = read(oldFile).split('\n')[0];
replace(oldFile, heading, heading + '\n\n2026-10-25 bounded successor: reviews/plugin-generation-r65-successor-20261025.md supersedes historical PL04 open wording below only for R65 disposal-time contribution admission. All24 admission inputs remain current-equal. Generation/scope/protocol gaps and original historical evidence remain;no rerun or whole-clause acceptance.');
append('coordination-requests.jsonl', { request_id: 'W5-PLUGIN-GENERATION-R65-SUCCESSOR-20261025', report,
  status: evidence.status, behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false });
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!row.plugin_generation_scope_20261025) continue;
  row.plugin_generation_r65_successor_20261025 = { report, status: evidence.status, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 4);
append('changes.jsonl', { id: 'W5-PLUGIN-GENERATION-R65-SUCCESSOR-20261025', report, linked,
  production: [], behavior_runs_added: 0, runs: 1099, coordination: 543, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Plugin generation mapping PL04 historical wording has exact R65 admission successor;24 inputs current-equal,scope enumeration/identity/release protocol gaps remain.1099 runs/543 queue/73 defects/531 subrequirements;zero rerun;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1099, coordination: 543, linked, inputs: manifest.files.length, drift }));
