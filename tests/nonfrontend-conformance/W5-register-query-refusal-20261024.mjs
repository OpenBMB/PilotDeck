import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-query-refusal-20261024';
const read = path => readFileSync(path, 'utf8');
const receipt = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'types-successor.json')));
assert.equal(receipt.exit_code, 0); assert.equal(receipt.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(receipt.counts, { tests: 4, pass: 4, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(receipt.focused_types.diagnostics, 13); assert.equal(types.diagnostics, 0); assert.equal(types.transpiled_js_equal_frozen, true);
const manifest = JSON.parse(read(receipt.candidate));
const drift = manifest.files.filter(file => !readFileSync(join(cwd, file)).equals(readFileSync(join(receipt.cwd, file))));
assert.deepEqual(drift, ['tests/nonfrontend-conformance/W5-cron-query-refusal-20261024.spec.ts']);
const report = 'reviews/cron-query-refusal-20261024.md';
const result = { id: 'W5-CRON-QUERY-REFUSAL-20261024', report,
  status: 'AUTHOR_EXECUTED_BOUNDED_PUBLIC_QUERY_REFUSAL', receipt: join(root, 'receipt.json'), run: receipt,
  types_successor: types, types_receipt: join(root, 'types-successor.json'),
  scope: ['CronRuntime.listTasks', 'CronManager.listTasks scoped', 'actual cron_list execute', 'CronManager.listTasks global'],
  covered: 'Four named tests each execute task/history failure with Error/undefined. Original reason preserved,one failing read,no subsequent history/second-project read or automatic retry,no partial fulfilled result. Restored original native methods allow explicit retry;history bytes/mtime unchanged,effects0 and owner stop complete.',
  reuse: 'Existing0830/0915/0930 cover startup/activation read refusal,not post-acquisition public task/history query. Existing1470/global-input cover successful ordering/admission;3570 is entity authorization,not native Cron query.',
  limits: 'Exact-method pre-read controlled refusal against native stores,not actual EIO/permission/disk corruption. Empty tasks/history-backed queries;global fails first project,not second-project partial-read schedule. No query cancellation/drain or concurrent-write atomicity claim.',
  new_defects: [], production_writes: 0, w6_writes: 0, cross_chat_message_sent: false,
  original_issue_denominator: 67, original_accounting_denominator: 1096, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(path, content) { assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) { const last = read(path).trimEnd().split('\n').at(-1); replace(path, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-query-refusal-20261024.json'), JSON.stringify(result, null, 2));
add(join(base, report), `# Public Cron Query Read Refusal

New four-case native query group4/4 exit0/cancel0/skip0 at ${result.receipt}.809 frozen inputs,drift0 at execution. Runtime,scoped Manager,actual cron_list and global Manager each cover task-read and history-read refusal with original Error and undefined. No production/W6 writes,new defect or whole-clause acceptance. Original67/1096 unchanged.

Reuse before execution:0830/0915/0930 test activation/startup read failure rather than public query after runtime acquisition;1470 and current global-input2/2 test successful query ordering/input ownership;3570 tests entity-query authorization. These four cases fill the separate public native query error path and were the only behavior group run.

Wrappers reject at selected taskStore.listTasks or listRuns before native read and otherwise delegate originals. Failure is detected with explicit rejection boolean and strict original-reason equality,including undefined. Task failure calls only tasks-0;history failure calls tasks-0 then history-0. No second project read occurs after first-project failure. Public Promise rejects without partial success or automatic retry. Original methods are restored,then explicit retry returns run0 for scoped queries or run1 for global query. Native history bytes/mtime remain equal before/after,Gateway submit/abort/close effects0 and owner.stop completes.

Initial sole-root strict emitted13 fixture inference diagnostics while behavior passed4/4. Explicit home/projects/stores type annotations resolve all13:current focused strict0 diagnostics/1358 sources at ${result.types_receipt}. Transpiled JavaScript equals frozen fixture before/after,so no old-green behavior rerun. Original types.log and receipt remain unchanged;current source differs from frozen candidate only in these erased test annotations. Type successor is current-workspace check,not a new frozen closure.

Controlled pre-read port rejection is not actual filesystem EIO,permission failure or corrupted native bytes. Empty task stores with real persisted history;global failure is first-project only. No cancellation,query drain,atomic cross-project snapshot,concurrent-write consistency,remote Gateway wire or external effect acceptance. Windows USER_EXCLUDED_NOT_TESTED;W4 exact repair review and AO30 policy remain pending.
`);
append(join(base, 'runs.jsonl'), [{ ...receipt, receipt: result.receipt, review_report: report,
  classification: result.status, focused_type_successor: types, current_drift_at_registration: drift }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: result.id, report, receipt: result.receipt,
  status: result.status, request: 'Consume bounded public query refusal/retry evidence;retain fixture type diagnostics and explicit erased-annotation successor. No whole clause acceptance.',
  cross_chat_message_sent: false, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl');
for (const line of read(clauses).trimEnd().split('\n')) {
  const row = JSON.parse(line);
  if (row.subrequirement_id === 'cron/CALL/BEHAVIOR' || row.subrequirement_id === 'cron/PERSIST/BEHAVIOR') {
    row.query_refusal_20261024 = { report, receipt: result.receipt, counts: '4/4 exit0', types: '0/1358 current after erased annotations', whole_clause_pass: false };
    replace(clauses, line, JSON.stringify(row));
  }
}
const checkpoint = '2026-10-24 public-query refusal checkpoint:new Runtime/scoped Manager/actual tool/global Manager task+history Error/undefined refusal4/4,809 frozen inputs drift0;initial13 fixture type diagnostics retained,erased annotations JS-equal,current strict0/1358. Global input2/2 and W6 registry delta1/1 registered separately.838 runs/344 queue/71 raw defects/531 clauses;original67/1096 unchanged;no production/W6 writes;AO30 contract pending;W4 repair review pending;goal ACTIVE;whole_clause_pass=false.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), first = read(path).split('\n')[0]; replace(path, first, checkpoint + '\n\n' + first); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
