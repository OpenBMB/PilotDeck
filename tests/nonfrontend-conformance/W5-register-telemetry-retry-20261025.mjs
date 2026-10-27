import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 963); assert.equal(rows('coordination-requests.jsonl').length, 451);
const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-telemetry-retry-independent-20261025/receipt.json';
const run = json(receipt); assert.equal(run.exit_code, 0);
assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, ['src/telemetry/sender.ts']); assert.deepEqual(run.author_changed, []);
assert.equal(run.preserved.length, 23); assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/w6-telemetry-retry-independent-20261025.md';
const review = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_HISTORICAL_REPAIR', receipt, run_id: run.run_id,
  source_files: 6, delta: run.delta, counts: run.counts, current_drift: run.current_drift, author_changed: [],
  observations: run.observations, author_controls_provenance_only: run.author_controls_provenance_only,
  whole_clause_pass: false, boundary: run.boundary, production_writes: 0, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(review, null, 2));
add(join(base, report), `# W5 Independent Telemetry Explicit Retry\n\nINDEPENDENTLY_VERIFIED_BOUNDED_HISTORICAL_REPAIR. Two unchanged original assertions independently2/2 in private W5 copy. Six frozen inputs,red-to-fixed delta only src/telemetry/sender.ts. Current sender has later atomic-write change;this run tests frozen retry predecessor only. Original0/2,7/7 shutdown/queue and3/3 response-release controls inspected,not rerun. All23 author/red/provenance bytes/mtimes preserved. No blocking finding in the reviewed delta.\n\nNative file-as-parent EEXIST and directory-as-queue removal refusal preserve blockers and fulfill/log failed shutdown. After private repair,explicit sender shutdown retries;pending callers share promise,successful completion remains cached. Original event persists with attempts1,cold restores1,late enqueue refused. Exactly one injected offline fetch callback before shutdown,zero additional sends;no actual network request. Empty queue retry removes absent path and sends0.\n\n${run.boundary}\n\nReceipt:${receipt}. Author strict receipt diagnostics[]/194 files is provenance only. Later current atomic replacement independently2/2 is separate,not a synthetic combined run. Failed-shutdown outcome/automatic host retry and all8 owner facets remain open. No W6/production edit,cross-chat send,build or new canonical defect.964 runs/452 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.\n`);
append('runs.jsonl', [{ ...run, receipt, review_report: report, evidence_classification: review.status }]);
append('coordination-requests.jsonl', [{ request_id: run.run_id, receipt, report,
  status: review.status, cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 telemetry explicit retry predecessor independently2/2,6 frozen inputs/current sender later atomic delta excluded,23 author/red/provenance preserved;native EEXIST/removal refusal,explicit retry/cold restore1,closed admission,no real HTTP.964 runs/452 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
