import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 962); assert.equal(rows('coordination-requests.jsonl').length, 450);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-telemetry-atomic-independent-20261025/receipt.json';
const run = json(receipt); assert.equal(run.exit_code, 0);
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/w6-telemetry-atomic-independent-20261025.md';
const review = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR', receipt, run_id: run.run_id,
  source_files: 6, delta: run.delta, counts: run.counts, current_drift: [], author_changed: [],
  observations: run.observations, author_controls_provenance_only: 12, whole_clause_pass: false,
  boundary: run.boundary, production_writes: 0, cross_chat_message_sent: false,
  preflight_correction: 'First runner preflight compared author diagnostics array [] to numeric0;failed before candidate directory creation or behavior execution. Corrected to deepEqual([]);not a product failure or additional behavior run.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(review, null, 2));
add(join(base, report), `# W5 Independent Telemetry Queue Replacement\n\nINDEPENDENTLY_VERIFIED_BOUNDED_REPAIR. Two unchanged original assertions independently2/2 in private W5 copy. Six frozen inputs all equal current workspace;red-to-fixed delta only src/telemetry/sender.ts. Author original0/2 and12/12 control receipts inspected,not rerun. All21 author/red/provenance byte/mtime entries preserved.\n\nActual19-byte partial temporary write then injected ENOSPC,and injected pre-native rename EACCES,each preserve exact previous queue bytes and remove temporary file. Explicit shutdown retry retains exact original/new envelopes with attempts2/0,cold sender restores2,no HTTP. Concurrent retry promise shared,successful completion cached. No blocking finding within this delta.\n\n${run.boundary}\n\nFirst script preflight used wrong diagnostics receipt shape ([] versus0),failed before candidate creation/behavior;corrected without changing author evidence or fixture. No extra behavior run/product defect.\n\nReceipt:${receipt}. Author type receipt diagnostics[]/194 sources is provenance only. This independent review does not accept all8 owner facets,outer Gateway retry,first-failure shutdown outcome or whole parent. No W6/production edit,cross-chat send or build.963 runs/451 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
append('runs.jsonl', [{ ...run, receipt, review_report: report, evidence_classification: 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR' }]);
append('coordination-requests.jsonl', [{ request_id: run.run_id, receipt, report,
  status: review.status, cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 telemetry atomic queue replacement independently2/2,6 frozen inputs current-equal,21 author/red/provenance preserved;partial write/rename preserve old bytes,explicit retry/cold restore2,sends0;12 author controls not rerun.963 runs/451 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
