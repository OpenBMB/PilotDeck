import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025/migration-failure';
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 997); assert.equal(rows('coordination-requests.jsonl').length, 477);
const run = json(join(artifact, 'receipt.json'));
assert.equal(rows('runs.jsonl').some(row => row.run_id === run.run_id), false);
assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
for (const item of run.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
const before = join(authorBase, 'session-selected-format-resume-20261025/PilotDeck');
const oldFiles = json(join(before, 'candidate-manifest.json')).files;
const files = json(join(run.author, 'candidate-manifest.json')).files;
assert.deepEqual(files, oldFiles);
const delta = files.filter(file => !readFileSync(join(before, file)).equals(readFileSync(join(run.author, file))));
assert.deepEqual(delta, ['tests/nonfrontend-conformance/W6-session-selected-native-turn.spec.mjs']);
const native = join(artifact, 'runtime/selected-native-turn');
const failures = json(join(native, 'migration-failure-evidence.json')), recovery = json(join(native, 'recovery-evidence.json'));
assert.equal(failures.entries, 30); assert.equal(failures.observations.length, 2);
assert.deepEqual(failures.observations.map(row => row.stage), ['partial-temporary-write', 'publish-rename']);
for (const item of failures.observations) {
  for (const key of ['originalErrorPreserved', 'originalBytesUnchanged', 'temporaryCleaned', 'lockReleased']) assert.equal(item[key], true);
  assert.equal(item.injected, 1); assert.equal(item.reopenedLogicalEntries, 30);
}
assert.equal(recovery.originalPrefixUnchanged, true); assert.equal(recovery.resumedProcessExited, true);
assert.equal(recovery.toolResults, 1); assert.equal(recovery.acceptedInputs, 2); assert.equal(recovery.modelRequests, 3); assert.equal(recovery.turnResults, 2);
assert.equal(failures.toolReceipt, recovery.originalToolReceipt); assert.equal(failures.turnReceipt, recovery.originalTurnReceipt);
const report = 'reviews/w6-session-selected-migration-failure-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SUFFIX', execution: { ...run, receipt: join(artifact, 'receipt.json') },
  failures, recovery, lineage: { predecessor: before, sole_common_delta: delta, production_delta: [], added: [],
    repeated_prefix_new_coverage: 0 },
  finding: 'Exact frozen Session/default sidecar/selected local HTTP fixture independently1/1. Two sequential fs faults preserve original Error,legacy30-fact source and exact backups;19-byte temporary write then refusal,or complete format1 staging then pre-publication rename refusal. Temporary files cleaned;writer remains owned until explicit close. Fresh read-only owner after each close loads original30 logical facts. Explicit new-writer upgrade and graceful cross-Node followup retain original prefix/receipts,tool total1 and distinct followup receipt.',
  limits: 'One test with two controlled fault schedules,not two tests. Reconstructed absent/0 envelopes around current facts,not released historical business schemas. Graceful close/reopen only;no process kill,power-loss,fsync,directory durability,cleanup refusal,multiwriter or remote-effect confirmation. Full-turn/successful-format/cold-resume prefixes reused with zero additional coverage credit. No production delta or product red-green. Session storage evidence does not close native Cron/AO domain source/migration/event-gap contracts.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, beforeText, afterText) => { assert.ok(read(file).includes(beforeText)); patch += '*** Update File: ' + file + '\n@@\n'
  + beforeText.split('\n').map(line => '-' + line).join('\n') + '\n' + afterText.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Independent Session Migration Failure Reopen\n\n' + [result.status, result.finding,
  files.length + ' frozen inputs current-equal;source/log/receipt size+mtime preserved. Sole change from format-resume is optional fixture mode;production delta0.',
  result.limits, 'No production/W6 edit,build/install,external provider/channel/account effect or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED.',
  '998 runs/478 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent_acceptance0.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const value = name === 'runs.jsonl' ? { ...run, receipt: result.execution.receipt, review_report: report }
    : { request_id: 'W5-W6-SESSION-SELECTED-MIGRATION-FAILURE-INDEPENDENT-20261025', status: result.status,
      report, receipt: result.execution.receipt, repeated_prefix_new_coverage: 0, whole_clause_pass: false, cross_chat_message_sent: false };
  replace(file, last, last + '\n' + JSON.stringify(value));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Session migration-failure suffix independently1/1:two controlled fs faults,original30 facts/backups/Errors retained,read-only reopen then explicit upgrade/graceful cross-Node resume;874 inputs current-equal,no production delta,prefix credit0.998 runs/478 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 998, coordination: 478, source_files: files.length, preserved_entries: run.preserved.length,
  production_delta: [], repeated_prefix_new_coverage: 0, whole_clause_pass: false, goal_status: 'active' }));
