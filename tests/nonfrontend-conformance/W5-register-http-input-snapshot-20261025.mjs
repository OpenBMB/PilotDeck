import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const privateRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-http-input-snapshot-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/agent/modules/protocol.ts', 'src/composition/HttpModuleClient.ts']);
assert.deepEqual(run.red_green_delta, ['src/composition/HttpModuleClient.ts']);
for (const file of candidate.files) assert.ok(readFileSync(join(candidate.author, file)).equals(readFileSync(join(candidate.candidate, file))), file);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
const report = 'reviews/w6-http-input-snapshot-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_HTTP_ADMITTED_INPUT_SNAPSHOT', reviewed_request: 'W6-HTTP-INPUT-SNAPSHOT-20261025',
  explicit_delegation: 'Coordinator01:55:read-only frozen candidate review of original3 assertions/minimal delta;do not repeat27 controls or accept full protocol. HttpModuleClient sole W6 owner confirmed.',
  receipt, run, assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Original3 independently3/3. Two native loopback HTTP tests hold cold discovery,mutate caller request/run/operation IDs,nested payload,readOnly and replacement aborted signal. Exactly one manifest GET and one POST retain original wire IDs/body;replaced signal cannot cancel original dispatch. One controlled-fetch test holds response after POST,mutates caller requestId,and original response correlation remains accepted. Original caller objects remain mutable. Red0/3 and same fixtures retained;only source delta serializes body and captures local options before discovery await,uses captured abortSignal,and compares response.requestId with captured request.requestId.',
  assessment: 'Minimal delta directly addresses all three original failures. Success-path readOnly samples do not separately prove failure-outcome classification;source captures readOnly before await and existing cancellation/error controls are author provenance only. JSON serialization before discovery also changes unserializable-input failure timing;this report does not claim a new executed serialization-error case.',
  remaining: 'Frozen candidate only,not latest full worktree. Current HttpModuleClient later copies binding/methods at construction;current shared protocol validator adds optional final/payload checks. Both later deltas excluded. Original four schema discrepancies are preserved as historical frozen characterization:final/payload schema-refused/shared-validator-accepted,and deadline/correlation schema-accepted/shared-validator-refused. Current validator edits mean the old table cannot be asserted as all-current;no current parity or W3 repair review. Binding/cache ownership,all schema validation,remote effects,task/business commit,full cancellation/lifecycle,retry/duplicate-effect guarantee,all5 TYPES and8 prerequisite handoffs remain open.',
  controls: { author_controls: 27, independently_rerun: false, author_strict: '0/1335;773 frozen type inputs;not independently rerun', new_assertions: 3 },
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 HTTP Input Snapshot Independent Review

INDEPENDENT_BOUNDED_HTTP_ADMITTED_INPUT_SNAPSHOT. Delegated frozen candidate original3/3 independently green,exit0,fail/cancel/skip0;768 frozen inputs drift0,red and author sources/receipts/logs bytes+mtime unchanged. Private serial runner,tsx cache disabled,>=10GiB. Receipt:${receipt}.

${result.covered}

${result.assessment}

${result.remaining}

27 old controls were not rerun or recounted;author strict0/1335 and control27/27 retained as provenance only. Older HTTP candidates stay historical. No full protocol or source-current closure acceptance. No production/W6/cross-chat/external writes,subagents,install or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 891); assert.equal(rows('coordination-requests.jsonl').length, 389);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-HTTP-INPUT-SNAPSHOT-INDEPENDENT-20261025', reviewed_request: result.reviewed_request,
  report, receipt, status: result.status, counts: run.counts, author_controls_not_rerun: 27, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 delegated HTTP snapshot checkpoint:frozen original3 independently3/3,768 inputs drift0,red/author unchanged,only HttpModuleClient red-green delta.27 controls not rerun;later binding/shared-validator edits excluded,historical schema mismatch retained.892 runs/390 queue/71 raw defects/531 clauses;original67/1096;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
