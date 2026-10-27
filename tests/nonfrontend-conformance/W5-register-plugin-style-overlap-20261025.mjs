import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 956); assert.equal(rows('coordination-requests.jsonl').length, 444);
const receipt = join(artifacts, 'r3300-plugin-refresh-style-overlap-20261025-a/receipt.json');
const run = json(receipt), types = json(join(artifacts, 'r3300-plugin-refresh-style-overlap-20261025-a/focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/plugin-refresh-style-overlap-20261025.md';
const observations = read(run.artifact).split('\n').filter(line => line.startsWith('# {"heldOperation"')).map(line => JSON.parse(line.slice(2)));
assert.equal(observations.length, 2);
assert.deepEqual(observations.map(x => ({ held: x.heldOperation, generation: x.finalGeneration, output: x.outputStyle, registry: x.registryStyle })),
  [{ held: 'full', generation: 2, output: 'Original style', registry: 'Original style' },
    { held: 'style', generation: 2, output: 'Original style', registry: 'Newer style' }]);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify({ status: 'AUTHOR_EXECUTED_NATIVE_FULL_REFRESH_STYLE_PUBLICATION_ORDER', receipt, run, types, observations,
  conclusion: 'Numeric plugin generation does not version independently reloaded style map. Both full/style operations may publish older captured native bytes after newer operation;style-last can disagree with same numeric generation registry snapshot.',
  owner_policy_pending: 'No shared full/style publication order or freshness policy established;characterization only,no canonical defect/repair.',
  whole_clause_pass: false, new_wire_fields: [], production_edits: [], cross_chat_message_sent: false }, null, 2));
add(join(base, report), `# W5 Plugin Full Refresh And Style Publication Order\n\nTwo missing local interleavings now execute2/2,strict0/${types.sources}. Original native readFile result for old style is held before loader consumption;disk then changes to Newer style and overlapping operation fully publishes newer value. No mocked style content or production member replacement.\n\nFull-refresh-held:style-only reload publishes Newer style without advancing generation1;release full refresh publishes captured Original style and registry generation2. Style-held:full refresh publishes Newer style/generation2;release older style-only operation overwrites display style with Original style while generation remains2 and deprecated registry snapshot still contains Newer style. Native disk remains Newer style in both;old session contribution lease retains generation1 until original release.\n\nThis refines plugin-generation-scope-mapping:Runtime.generation describes registry contribution publication,not the independently mutable outputStyleRegistry. A management projection cannot use numeric plugin generation as a style revision or infer all extension surfaces are one atomic generation. The two public operations currently use separate pending sets with no shared publication fence. Intended full/style freshness order remains owner policy;no canonical defect or production repair is assigned here. Existing1590/1680 bounded style shutdown acceptance and PL04 acquisition red remain separate.\n\nSingle-process controlled native read-result barrier,two reads per schedule,local files and no Gateway/UI/real callback/provider effect. No every-file atomic snapshot,cross-process reload ordering,durable activation receipt or full extension acceptance. Receipt:${receipt}.\n\n957 runs/445 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: run.run_id, report, receipt,
  status: 'AUTHOR_NATIVE_FULL_STYLE_PUBLICATION_ORDER_OWNER_POLICY_PENDING', whole_clause_pass: false, cross_chat_message_sent: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['plugins/CALL/BOUNDARY', 'plugins/ACTIVATION/BOUNDARY', 'plugins/PROJECTION/BOUNDARY', 'plugins/UNI-07/BOUNDARY'].includes(row.subrequirement_id)) continue;
  assert.equal(row.plugin_full_style_overlap_20261025, undefined); links++;
  row.plugin_full_style_overlap_20261025 = { report, receipt, status: 'AUTHOR_NATIVE_PUBLICATION_ORDER_CHARACTERIZATION',
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
const mappingMd = join(base, 'reviews/plugin-generation-scope-mapping-20261025.md');
const last = read(mappingMd).trimEnd().split('\n').at(-1);
replace(mappingMd, last, last + '\n\nNew local full/style overlap2/2 is registered separately in plugin-refresh-style-overlap-20261025.md. Numeric generation does not version independent display-style publication:style-last may show old captured content while same registry generation holds newer style. Do not project plugin numeric generation as all-surface freshness or atomic style revision.');
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 plugin native full/style overlap2/2 strict0:older captured read can overwrite newer style;numeric generation is registry-only,not display-style revision.Owner order policy pending,no canonical defect.957 runs/445 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
