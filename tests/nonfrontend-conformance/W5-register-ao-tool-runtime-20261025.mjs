import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => {
  const artifact = join(artifacts, 'r3300-ao-tool-runtime-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []);
  return { artifact, receipt, run, manifest, types: json(join(artifact, 'focused-types-3810.json')) };
});
assert.equal(captures[0].types.diagnostics, 1); assert.equal(captures[1].types.diagnostics, 0);
for (const file of captures[1].manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(captures[1].artifact, file))), file);
const delta = captures[0].manifest.files.filter(file => !readFileSync(join(captures[0].artifact, file)).equals(readFileSync(join(captures[1].artifact, file))));
assert.deepEqual(delta, ['tests/nonfrontend-conformance/W5-ao-tool-runtime-boundary-20261025.spec.ts']);
const report = 'reviews/ao-tool-runtime-boundary-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_TOOL_RUNTIME', captures,
  receipt: captures[1].receipt, assertions: captures[1].run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  covered: 'Actual ToolRegistry alias/schema/ToolRuntime permission selection plus original native DiscoveryPlanStore. Permission updatedInput selected once;caller and selected objects mutated while Markdown write held,but original selected command body/metadata persisted together. Native index empty before release;one write/upsert;exact result call/tool/run/data identity. Second call wraps quota as tool_execution_failed without new persistence. Invalid title schema refuses before permission/context quota. Held permission then context unregister followed by allow wraps outside-discovery error with no write/upsert/quota.',
  remaining: 'Controlled PermissionDecisionPort;no default permission policy,PreToolUse/PermissionRequest hook effects,all generic input snapshots,mutation before tool admission,AgentLoop/sidecar/wire,concurrent scheduling or real provider effects. ToolRuntime result wrapper is distinct from cancellation/drain or durable source completeness. Existing direct4130/4252 repairs and reds retained.',
  fixture_correction: 'a2/2 had one TS narrowing diagnostic after asserting ctx.plan undefined;final b2/2 reads planFilePath from native cold record instead. Same production inputs;both frozen test/log/type records retained;two distinct names only.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Actual ToolRuntime Boundary

AUTHOR_EXECUTED_BOUNDED final b2/2 exit0,frozen${captures[1].manifest.files.length} runtime inputs drift0,current sole-root strict0/${captures[1].types.sources}. Actual ToolRegistry alias and schema,ToolRuntime permission and result wrapping call the original plan tool/native store. Receipt:${result.receipt}.

${result.covered}

${result.remaining}

${result.fixture_correction} This is an actual missing consumer boundary,not a re-count of4130/4252. No production/W6/external/cross-chat writes,subagents or new product finding. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 875); assert.equal(rows('coordination-requests.jsonl').length, 379);
append('runs.jsonl', captures.map(capture => ({ ...capture.run, receipt: capture.receipt, focused_types: capture.types, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-ACTUAL-TOOL-RUNTIME-20261025', report,
  receipt: result.receipt, status: result.status, counts: captures[1].run.counts, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_actual_tool_runtime_20261025, undefined); links++;
  row.ao_actual_tool_runtime_20261025 = { report, receipt: result.receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 actual-tool checkpoint:AO ToolRegistry/ToolRuntime/native plan chain final2/2,frozen drift0,strict0/1350;permission-selected command survives native wait,quota wraps,invalid schema prepermission and retired context late allow refuse without write. Initial2/2/one fixture type diagnostic retained.877 runs/380 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
