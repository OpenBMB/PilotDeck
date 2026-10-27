import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const old = join(artifacts, 'r3300-workflow-output-boundary-3880-red');
const path = 'src/workflow/runtime/WorkflowRun.ts', current = read(join(cwd, path));
const reverted = current.replace('        const output = structuredClone(result.output);\n', '')
  .replace('stepState.output = output;', 'stepState.output = result.output;')
  .replace('await this.append("step_completed", next, output);', 'await this.append("step_completed", next, result.output);')
  .replace('...(output === undefined ? {} : { output }),', '...(output === undefined ? {} : { output: structuredClone(output) }),');
assert.equal(reverted, read(join(old, path)));
const testPath = 'tests/nonfrontend-conformance/W5-workflow-output-boundary-3880.spec.ts';
assert.equal(read(join(cwd, testPath)), read(join(old, testPath)));
assert.ok(current.includes('const output = structuredClone(result.output);'));
const names = ['workflow-output-refusal-3910-before', 'workflow-output-refusal-3910-baseline', 'workflow-output-boundary-3880-repaired', 'workflow-output-refusal-3910-repaired', 'workflow-output-refusal-3910-final'];
const runRows = names.map(name => {
  const root = join(artifacts, 'r3300-' + name), r = JSON.parse(read(join(root, 'receipt.json'))); assert.deepEqual(r.drift, []);
  return { ...r, receipt: join(root, 'receipt.json'), review_report: 'reviews/authorized-workflow-output-3920.md',
    interpretation: name.endsWith('before') ? 'Fixture incorrectly expected successful dispose after failed execution;excluded/preserved.' : name.endsWith('baseline') ? 'Pre-repair clone/refusal baseline;not repair acceptance.' : 'Authorized bounded author verification;W4 pending.' };
});
assert.deepEqual(runRows.map(r => r.exit_code), [1, 0, 0, 0, 0]); assert.equal(runRows.at(-1).counts.pass, 2);
const types = JSON.parse(read(join(artifacts, 'r3300-workflow-output-refusal-3910-final/focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
const typeRed = JSON.parse(read(join(artifacts, 'r3300-workflow-output-refusal-3910-repaired/focused-types-3810.json'))); assert.equal(typeRed.diagnostics, 4);
const refusalPath = 'tests/nonfrontend-conformance/W5-workflow-output-refusal-3910.spec.ts';
const normalize = s => ts.transpileModule(s, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const corrected = read(join(cwd, refusalPath));
const earlier = read(join(artifacts, 'r3300-workflow-output-refusal-3910-repaired', refusalPath));
assert.equal(normalize(corrected.slice(corrected.indexOf("test('W5 3910 uncloneable"))), normalize(earlier.slice(earlier.indexOf("test('W5 3910 uncloneable"))));
const entry = { id: 'W5-3920-AUTHORIZED-WF03-REPAIR', defect: 'W5-WF-03', status: 'AUTHOR_FIXED_PENDING_W4',
  authorization: 'Coordinator22:16 explicitly delegated WorkflowRun.ts uniquely W5;detach once and reuse for live/durable result;preserve original3880 red and clone/error/no-replay semantics',
  production: [path], original_red: join(old, 'receipt.json'), unchanged_original_test: testPath,
  repair: 'Clone completed adapter output once before publishing it to stepState;pass same admitted value to private append without recloning adapter object. Existing store owns its own persistence copy.',
  source_delta: 'Exact original3880 source restored by reversing only four output-admission edits;all existing WF01/WF02/declaration changes preserved.',
  runs: runRows, focused_types: types, preserved_type_red: typeRed,
  proven: 'Unchanged3880 now1/1;3910 final2/2 includes held append,getter-read exactly1,late retained nested mutation isolated,live/cold equality,single adapter execution;DataCloneError/Error/undefined original reason retained by start/dispose,cold unfinished execution unknown/no replay.',
  limits: 'No definition-reference isolation,external provider effect,distributed lease,format-version/durable entity-query or whole-clause acceptance.',
  report: 'reviews/authorized-workflow-output-3920.md', whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, text) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + text.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/authorized-workflow-output-3920.json'), JSON.stringify(entry, null, 2));
add(join(base, entry.report), `# W5 Authorized Workflow Output Repair3920

Coordinator22:16 explicitly authorized WF03 production repair in WorkflowRun.ts. Completed adapter output is detached once before live step publication;the same admitted value goes to durable append. Private append no longer clones the adapter-owned object. Injected EventStore remains owner of persistence copying. Reversing only these four edits restores byte-equal source to3880 original red;WF01/WF02/3810 and concurrent changes are preserved.

3880 test is unchanged and now1/1,original0/1 untouched.3910 final2/2 proves one original output getter read before held EventStore append;adapter late nested mutation cannot alter live/durable/cold result;single execution/no replay. Separate DataCloneError,original Error and undefined getter rejection preserve original start/dispose refusal,cold interrupted step/run unknown without effect replay. Pre-repair baseline1/1 records original behavior. Initial fixture wrongly expected dispose success after failed execution;its0/1 is retained/excluded. An intermediate strict check had four inference diagnostics;explicit directory/store annotations are runtime-equivalent for that refusal test. Final sole-root strict0/208. Original type-red and intermediate runs retained.

Author-fixed pending independent W4 review,local queue only. No external send or whole-clause acceptance. Definition-reference boundary,durable query/version/graph and physical profiles remain separate.652 prior plus five registered runs=657 unique;three new unique repaired/guard assertion names increase selected W5 green names345 to348. Other counts unchanged;goal ACTIVE.
`);
append(join(base, 'runs.jsonl'), runRows);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: entry.id, target_owner: 'W4', status: entry.status, report: entry.report,
  structured: 'reviews/authorized-workflow-output-3920.json', source_request: 'W5-3890-WF03-OUTPUT-ALIAS', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: entry.id, production: [path], new_runs: runRows.map(r => r.run_id), w5_runs: 657, selected_w5_green_names: 348, report: entry.report, whole_clause_pass: false }]);
for (const before of read(join(base, 'defects.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (row.id !== 'W5-WF-03') continue;
  row.status = entry.status; row.after = entry.repair; row.authorized_repair_3920 = { report: entry.report, structured: 'reviews/authorized-workflow-output-3920.json', whole_clause_pass: false }; replace(join(base, 'defects.jsonl'), before, JSON.stringify(row)); }
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!(row.subrequirement_id ?? row.parent_id).startsWith('workflow/')) continue;
  row.authorized_output_repair_3920 = { status: entry.status, report: entry.report, structured: 'reviews/authorized-workflow-output-3920.json', whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
const update = 'Checkpoint3920:Coordinator22:16 authorized WF03 repair;detach completed output once/reuse live+append,unchanged3880 now1/1 and3910 final2/2(types0/208),original red/type-red/fixture failure preserved. Error/undefined/DataCloneError and one-execution/no-replay verified. Author-fixed pending W4 local queue,no cross-chat.657 unique runs/531 clauses/170 queue,348 selected W5 names/63 W6 repaired groups/provider10;57 detailed/120 parents remain,goal ACTIVE.';
for (const [name, header] of [['status.md', '# W5 Remediation Status'], ['handoff.md', '# W5 Remediation Handoff']]) replace(join(base, name), header, header + '\n\n' + update);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 657, status: entry.status, types: types.diagnostics }));
