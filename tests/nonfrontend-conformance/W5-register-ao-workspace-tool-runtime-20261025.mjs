import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-workspace-tool-runtime-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of manifest.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/ao-workspace-tool-runtime-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_ACTUAL_WORKSPACE_TOOL_RUNTIME', receipt, run, types,
  assertion: run.passing[0].replace(/^ok \d+ - /, ''),
  clauses: ['always-on/CALL/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  covered: 'Actual ToolRegistry/ToolRuntime/schema/controlled permission/original workspace tool/native SnapshotCopyProvider. Invalid strategy enum refuses before permission/provider. Allowed missing git-worktree strategy wraps exact unavailable error without handle. AlwaysOnPrepareWorkspace alias resolves canonical name;permission-selected snapshot-copy prepares exact original project/run/title once. Later caller/selection strategy mutation during provider wait cannot change selected provider. Exact call/tool/run metadata and output cwd/strategy/reused=false;native copied original.txt and original project unchanged. Next duplicate then retired-context call wrap distinct failures without extra provider preparation. State activeWorkCycleId stays undefined:workspace preparation alone does not link a cycle. Exact created handle disposed in finally.',
  remaining: 'Controlled permission,not default auth,hooks,AgentLoop,wire or full workspace lifecycle. Native snapshot only,not git-worktree,provider-allocation failure rollback,auto provider selection or concurrent same-context preparation. Context retirement occurs after successful preparation here;4160 admitted-provider-wait retirement evidence remains separately reused. No cycle persistence/terminal receipt or full PERSIST acceptance follows from one snapshot. Borrowed dependencies shared/unfrozen.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Workspace Actual ToolRuntime

AUTHOR_EXECUTED_BOUNDED1/1 exit0,${manifest.files.length} frozen runtime inputs drift0,current sole-root strict0/${types.sources}. Receipt:${receipt}.

${result.covered}

4160 direct native provider refusal/retry/retirement and older physical provider profiles remain separate. This fills only actual schema/permission/result wrapper consumer evidence,with one new unique name. ${result.remaining}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects preserved;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 independent review pending.
`);
assert.equal(rows('runs.jsonl').length, 885); assert.equal(rows('coordination-requests.jsonl').length, 385);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report, focused_types: types });
append('coordination-requests.jsonl', { request_id: 'W5-AO-WORKSPACE-ACTUAL-TOOL-RUNTIME-20261025', report, receipt,
  status: result.status, counts: run.counts, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_workspace_tool_runtime_20261025, undefined); links++;
  row.ao_workspace_tool_runtime_20261025 = { report, receipt, assertion: result.assertion,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO workspace tool checkpoint:actual schema/permission/alias/native snapshot/duplicate/retired context1/1,strict0/1350,drift0,owned snapshot disposed.886 runs/386 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
