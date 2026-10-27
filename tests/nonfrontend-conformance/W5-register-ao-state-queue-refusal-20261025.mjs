import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-state-queue-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/ao-state-queue-refusal-20261025.md';
const clauses = ['always-on/PERSIST/BOUNDARY', 'always-on/UNI-03/BOUNDARY', 'always-on/LIFE/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_STATE_QUEUE_WRITE_REFUSAL', receipt, run,
  assertion: run.passing.map(line => line.replace(/^ok \d+ - /, '')), test: candidate.tests[0], frozen_inputs: candidate.files.length,
  types, clauses, whole_clause_pass: false,
  covered: 'Held original state write rejects exact Error/undefined before native publication. Same-path second instance remains queued without reading until refusal;then reads actual persisted count4/original run,clears cycle pointer without publishing failed start/count5,and explicit retry increments once to5. Another project native mutation completes while first path held;no-op dormant/pointer clears invoke zero writes and preserve bytes/mtime. Queues and all promises settle. No production change.',
  remaining: 'Prewrite injected refusal only,not partial write/truncate failure,atomic publication,OS crash,independent-process state coordination,symlink/module alias or all UTC overlap. Public raw write remains replacement outside queue;direct state primitives only,no actual Scheduler/service effect. AO31 author repair still pending W4;not self-independent acceptance. User Cron multiwriter CAS requirement remains separate and required.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO State Queue Write Refusal

${result.covered}

2/2 strict0/${types.sources},${candidate.files.length} frozen inputs drift0. Receipt:${receipt}. Existing AO31 successor tests cover read failure and successful mutation orders;this supplies distinct write-refusal successor and path/no-op checks.

${result.remaining}

919 runs/411 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 918); assert.equal(rows('coordination-requests.jsonl').length, 410);
append('runs.jsonl', { ...run, receipt, review_report: report, focused_types: types });
append('coordination-requests.jsonl', { request_id: 'W5-AO-STATE-QUEUE-REFUSAL-20261025', report, receipt, status: result.status, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_state_queue_refusal_20261025, undefined); links++;
  row.ao_state_queue_refusal_20261025 = { report, receipt, assertion: result.assertion,
    status: result.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO state queue refusal checkpoint:exact Error/undefined prewrite refusal releases queued same-path fresh successor;other-project progress/no-op bytes+mtime2/2 strict0/209,drift0. Public Manager CAS1/1,AO activity2/2,SDK abort2/2/close2/2 independently bounded retained.919 runs/411 queue/73 defects/531 clauses;no production edit;AO31/32 pendingW4;goal ACTIVE;whole_clause_pass=false.\\n\\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));

