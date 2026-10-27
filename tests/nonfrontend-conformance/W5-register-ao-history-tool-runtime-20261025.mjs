import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-ao-history-tool-runtime-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt); return { artifact, receipt, run, manifest: json(run.candidate), types: json(join(artifact, 'focused-types-3810.json')) }; });
for (const c of captures) { assert.equal(c.run.exit_code, 0); assert.deepEqual(c.run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(c.run.drift, []); }
assert.equal(captures[0].types.diagnostics, 1); assert.equal(captures[1].types.diagnostics, 0);
for (const file of captures[1].manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(captures[1].artifact, file))), file);
assert.deepEqual(captures[0].manifest.files.filter(file => !readFileSync(join(captures[0].artifact, file)).equals(readFileSync(join(captures[1].artifact, file)))),
  ['tests/nonfrontend-conformance/W5-ao-history-tool-runtime-20261025.spec.ts']);
const report = 'reviews/ao-history-tool-runtime-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_HISTORY_TOOL_RUNTIME', captures, unique_assertions: 1,
  assertion: captures[1].run.passing[0].replace(/^ok \d+ - /, ''),
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY'],
  covered: 'Actual ToolRegistry/ToolRuntime/controlled permission/original history tool/transcript replay. Numeric sessionId refuses before permission/read;AlwaysOnReadChatHistory resolves canonical name. Permission updatedInput selects discovery alias selected->original-chat,reader gets exact project/home/session,catalog exact includeInternal=false. Result preserves real session,title,one original user text,run metadata and call/tool identities. Empty transcript wraps exact diagnostic and alias with no extra catalog read. Hold permission,next context unregister,late allow refuses before reader/catalog;reads2/catalog1/decisions3 and original entry bytes unchanged.',
  remaining: 'Controlled transcript/catalog and permission ports;not native durable reader,default authorization,hooks,AgentLoop,network wire or all projection fields.2330 title precedence,300/301 assistant projection and already-admitted reader retirement results reused separately,not rerun as controls. Late permission is before domain reader admission and does not decide behavior of an already-admitted read. No whole CALL/LIFE or persistence acceptance.',
  fixture_correction: 'Initial a1/1 behavior but strict1 because fixture used ENOENT with missing severity. Final b changes diagnostic code to transcript_missing and adds warning severity,matching original AgentTranscriptDiagnostic;behavior1/1 and strict0/1349. Original a log/source/type diagnostic retained;one distinct assertion,not two. No product defect.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO History Actual ToolRuntime

AUTHOR_EXECUTED_BOUNDED final b1/1 exit0,${captures[1].manifest.files.length} frozen runtime inputs drift0,current sole-root strict0/1349. Receipt:${captures[1].receipt}.

${result.covered}

${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 886); assert.equal(rows('coordination-requests.jsonl').length, 386);
for (const c of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === c.run.run_id).length, 0);
append('runs.jsonl', captures.map(c => ({ ...c.run, receipt: c.receipt, focused_types: c.types, review_report: report, fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AO-HISTORY-ACTUAL-TOOL-RUNTIME-20261025', report, receipt: captures[1].receipt,
  status: result.status, counts: captures[1].run.counts, unique_assertions: 1, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_history_tool_runtime_20261025, undefined); links++;
  row.ao_history_tool_runtime_20261025 = { report, receipt: captures[1].receipt, assertion: result.assertion,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO history tool checkpoint:actual schema/permission-selected alias/diagnostic/late allow1/1,strict0/1349,drift0;initial fixture diagnostic shape/type1 retained.888 runs/387 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
