import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const privateRoot = join(artifacts, 'W5/private-api-content-shape-20261025');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const manifest = json(join(privateRoot, 'candidate.json')), logPath = join(privateRoot, 'test.log'), log = read(logPath);
const counts = {};
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
assert.deepEqual(counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
const children = log.split('\n').filter(line => line.startsWith('# W6_API_CONTENT_CHILD '))
  .map(line => JSON.parse(line.slice('# W6_API_CONTENT_CHILD '.length).replace(/\\\\/g, '\\')));
assert.equal(children.length, 3); assert.ok(children.every(child => child.exit === 0 && child.signal === null));
for (const child of children) {
  const prefix = child.scene === 'top-level-control' ? 'W6_API_INPUT_SHAPE ' : 'W6_API_CONTENT_SHAPE ';
  child.evidence = JSON.parse(child.stdout.trim().slice(prefix.length));
  if (child.scene !== 'top-level-control') {
    assert.equal(child.evidence.calls, 2); assert.equal(child.evidence.validAfterRefusal, 'valid after refusal');
    assert.equal(child.evidence.mappedControl, 'original string\noriginal text\noriginal input_text');
    assert.ok(child.evidence.refusals.every(item => item.status === 400 && item.code === 'invalid_message_content'));
    assert.equal(child.evidence.refusals.length, child.scene === 'object' ? 2 : 4);
  }
}
const redBase = join(artifacts, 'W6/remediation/api-content-shape-red-20261025');
const redLogPath = join(redBase, 'api-content-shape-red-20261025.log'), redLog = read(redLogPath);
assert.match(redLog, /at String/); assert.match(redLog, /at Array\.join/); assert.match(redLog, /# pass 1/); assert.match(redLog, /# fail 2/);
const drift = manifest.files.filter(file => !readFileSync(join(manifest.author, file)).equals(readFileSync(join(manifest.candidate, file))));
const currentDrift = manifest.files.filter(file => !existsSync(join(root, file)) || !readFileSync(join(root, file)).equals(readFileSync(join(manifest.candidate, file))));
assert.deepEqual(drift, []); assert.deepEqual(currentDrift, []);
const delta = manifest.files.filter(file => !readFileSync(join(manifest.author, file)).equals(readFileSync(join(manifest.red, file))));
assert.deepEqual(delta, ['src/adapters/channel/api-server/ApiServerChannel.ts']);
const wire = json(join(artifacts, 'W6/remediation/api-content-shape-controls-20261025/receipt.json'));
const types = json(join(artifacts, 'W6/remediation/api-content-shape-type-closure-20261025/types-receipt.json'));
assert.equal(wire.passed, 8); assert.equal(wire.failed, 0); assert.equal(wire.exit, 0);
assert.deepEqual(types.diagnostics, []);
assert.ok(readFileSync(join(types.candidate, delta[0])).equals(readFileSync(join(manifest.candidate, delta[0]))));
const observed = [logPath, redLogPath, join(manifest.author, 'candidate-manifest.json'), join(manifest.red, 'candidate-manifest.json'),
  ...manifest.files.map(file => join(manifest.author, file)), ...manifest.files.map(file => join(manifest.red, file))]
  .map(file => ({ file, bytes: readFileSync(file), mtime_ms: statSync(file).mtimeMs }));
const disk = statfsSync(privateRoot), free = disk.bavail * disk.bsize; assert.ok(free >= 10 * 1024 ** 3);
const report = 'reviews/w6-api-content-shape-independent-20261025.md';
const receiptPath = join(privateRoot, 'receipt.json');
const run = { run_id: 'W5-W6-API-CONTENT-SHAPE-INDEPENDENT-20261025',
  classification: 'INDEPENDENT_BOUNDED_API_CONTENT_TEXT_PART_REFUSAL_WITH_RECEIPT_LIMIT',
  artifact: logPath, candidate: join(privateRoot, 'candidate.json'), source_files: manifest.files.length,
  counts, children, drift, current_drift: currentDrift, red_green_delta: delta, original_fixture_equal: true,
  command: ['node', '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', 'tests/nonfrontend-conformance/W6-api-content-shape.spec.mjs'],
  cwd: manifest.candidate, exit_code: null, wrapper_exit_code: 1,
  execution_limitation: 'All three native children exit0 and complete TAP3/3 are recorded. Wrapper failed during post-execution JSON decoding before durably saving parent status/times/pre-run mtime baseline. Parent status/times are unavailable,not inferred. Parser corrected from saved log;no behavior rerun.',
  post_execution_preservation: observed.map(({ file, bytes, mtime_ms }) => ({ file, size: bytes.length, mtime_ms })),
  post_execution_free_bytes: free, single_serial_runner: true, tsx_cache_disabled: true,
  author_wire_controls: { receipt: join(artifacts, 'W6/remediation/api-content-shape-controls-20261025/receipt.json'), count: '8/8', independently_rerun: false },
  author_strict_types: { receipt: join(artifacts, 'W6/remediation/api-content-shape-type-closure-20261025/types-receipt.json'), diagnostics: 0, sources: types.sourceFiles, independently_rerun: false },
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
const result = { reviewed_request: 'W6-API-CONTENT-SHAPE-20261025', status: 'INDEPENDENT_BOUNDED_REPAIR_EVIDENCE_WITH_RECEIPT_LIMIT',
  report, receipt: receiptPath, run,
  conclusion: 'No actionable defect found in the selected content/text-part guard delta. Native six malformed samples refuse400 before Gateway;both same children preserve mixed ordered text and later valid request. Same original fixtures preserve String/Array.join crash evidence. Parent process status/timestamps/pre-run mtimes unavailable due W5 parser failure;complete TAP and child status evidence retained.',
  limits: 'Not full media,unknown-part,role/message schema,type authority,released-peer compatibility,Session commit,ACK/watermark or parent acceptance. Legacy scalar conversion and ignored unknown/non-text parts remain unchanged. CH03 earlier independent review does not approve this delta.' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(receiptPath, JSON.stringify(run, null, 2));
add(join(privateRoot, 'post-execution-parser-failure.json'), JSON.stringify({ wrapper_exit_code: 1,
  error: 'SyntaxError decoding doubled TAP-comment backslashes', behavior_rerun: false,
  corrected_from_saved_log: true, unavailable_fields: ['parent behavior status', 'execution timestamps', 'pre-run preservation mtime baseline'] }, null, 2));
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 API Content Shape Independent Review

INDEPENDENT_BOUNDED_REPAIR_EVIDENCE_WITH_RECEIPT_LIMIT. No actionable defect found in the exact ApiServerChannel content/text-part guard delta.802 frozen inputs equal author and current;red/green differs only in that production file. Original3 fixture/worker files are byte-equal. Existing CH03 opinion is not used as approval. Receipt:${receiptPath}.

Native object and text-part children each first accept the ordered mixed string/text/input_text array with exact newlines and response. Two object contents and four malformed declared text values(object,number,boolean,array) then return400 invalid_message_content before any additional Gateway call. Both same children accept the later valid request,each total Gateway calls2. Third original top-level control refuses five nonobject JSON bodies with no call and then accepts one valid request. All three native children exit0;completed TAP3/3,fail/cancel/skip0.

Code review:normalizeContent returns undefined for object content and nonstring nonnull declared text values;caller emits400 and returns before session mapping/activeChats/Gateway dispatch. Valid text ordering,empty/null text omission,legacy scalar conversion and ignored unknown/non-text parts retain their prior behavior. Those retained branches are scope boundaries,not full media/message/role/schema certification.

Original red1/3 remains at ${redLogPath};both TypeError stacks explicitly name String and Array.join. Red behavior was not rerun. Author wire8/8 and separate strict0/${types.sourceFiles} are provenance/regression support only;their API source matches selected candidate. No repeated wire greens or new typecheck claimed.

W5 runner limitation:the behavior finished,but wrapper exited1 while decoding doubled backslashes in Node TAP comments before saving parent status/times/pre-run preservation baseline. Saved raw TAP and native child statuses were decoded afterward;all three complete records verified. Parent test-process status and execution timestamps are unavailable and are not invented. Author/current candidate bytes remain equal;post-execution original mtimes are recorded and stable through registration,but before/after execution mtime preservation is not asserted. Parser corrected for future use;no behavior rerun and no misleading exit0 receipt.

Single serial runner,private home/tmp/output/cache,tsx cache disabled,preflight enforced>=10GiB and post-execution free${free}. No production/author/W6 evidence writes,goal mutation,cross-chat sends,subagents or expansion to other current HTTP/QQ work. Full TYPES/compatibility/ACK/watermark/media/unknown-part and parent/whole-clause acceptance remain open. Original67/1096 and all reds retained. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
assert.equal(rows('runs.jsonl').length, 874); assert.equal(rows('coordination-requests.jsonl').length, 378);
append('runs.jsonl', { ...run, receipt: receiptPath, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-API-CONTENT-SHAPE-INDEPENDENT-20261025',
  reviewed_request: result.reviewed_request, status: result.status, report, receipt: receiptPath,
  counts, parent_exit_code: null, wrapper_exit_code: 1, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 API-content priority review:exact802 frozen inputs/current equal,original six malformed content samples refuse400/no extra Gateway and same children survive;complete TAP3/3,three child exit0. W5 postrun parser failed before parent status/times/pre-run mtimes saved;corrected from raw log,no rerun,receipt limitation explicit. Author wire8/types0 provenance only.875 runs/379 queue/71 raw defects/531 clauses;original67/1096;no production/W6/goal mutation;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
for (const item of observed) { assert.ok(item.bytes.equals(readFileSync(item.file))); assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); }
console.log(JSON.stringify({ status: result.status, counts, parent_exit_code: null, wrapper_exit_code: 1,
  source_files: manifest.files.length, drift, current_drift: currentDrift, original_postexecution_preserved: observed.length }));
