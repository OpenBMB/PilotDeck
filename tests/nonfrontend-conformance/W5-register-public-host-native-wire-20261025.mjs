import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const privateRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-public-host-native-wire-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/agent/modules/protocol.ts', 'src/composition/HttpModuleClient.ts', 'src/telemetry/collector.ts']);
for (const file of candidate.files) assert.ok(readFileSync(join(candidate.author, file)).equals(readFileSync(join(candidate.candidate, file))), file);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
const report = 'reviews/w6-public-host-native-wire-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_PUBLIC_HOST_NATIVE_VALIDATION_AND_WIRE', reviewed_request: 'W6-PUBLIC-HOST-NATIVE-WIRE-20261025',
  receipt, run, assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Original3 independently3/3. Native createNativeHostCapabilityProvider plus actual private HTTP transport delegates three invalid speed values through model_prepare/model_stream to original canonical validator code/message,model calls0. Valid prepare selects exact model/provider request without invocation;stream invokes controlled model once with exact original user text,AbortSignal and three original events,NDJSON and provider/model headers. Separate raw task_events NDJSON and SSE tests preserve string plus Uint8Array bytes,declared content-type charset,ETag/requestId,filtered private header,and exact principal/input with one call each.',
  remaining: 'Finite canonical validation delegation and framing only. Controlled model runtime and task_events provider,not real model effects or durable task facts,cursor/replay. Original validator is local authority,not independent released schema or complete canonical input/event coverage. No full operation/error/version matrix,generated schema/validator/handler/SDK consistency,domain authorization,Module-v2/ACP or all5 TYPES acceptance. Dependencies shared/unfrozen. Current unrelated protocol/HttpModuleClient/collector deltas excluded;no full-current imported graph acceptance.',
  source_match: { inputs: 768, current_delta: run.current_drift, selected_equal: ['src/composition/nativeHostCapabilityProvider.ts',
    'src/composition/publicHostHttpTransport.ts', 'src/composition/publicHostWire.ts', 'src/model/request/validateModelRequest.ts',
    'src/model/config/parseModelConfig.ts', 'tests/nonfrontend-conformance/W6-public-host-native-wire.spec.mjs'] },
  whole_clause_pass: false, parent_acceptance: 0 };
for (const file of result.source_match.selected_equal) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(candidate.candidate, file))), file);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Public Host Native Wire Independent Review

INDEPENDENT_BOUNDED_PUBLIC_HOST_NATIVE_VALIDATION_AND_WIRE. Original3/3 independently green,exit0,fail/cancel/skip0;768 frozen inputs drift0,author sources/receipts/logs bytes+mtime unchanged. Private serial runner,tsx cache disabled,>=10GiB. Receipt:${receipt}.

${result.covered}

Selected native provider/HTTP transport/wire and canonical validator/config inputs equal current. All three current differences are protocol.ts,HttpModuleClient.ts,collector.ts;the controlled bodies do not invoke their changed response/call/feature-attribution branches. No current full-graph claim.

${result.remaining}

Exactly three named assertions,not six invalid samples plus frame assertions counted separately. Prior stable-wire selected4/4 remains separate;no repeat. No production/W6/cross-chat/external writes,subagents,install or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 892); assert.equal(rows('coordination-requests.jsonl').length, 390);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-PUBLIC-HOST-NATIVE-WIRE-INDEPENDENT-20261025', reviewed_request: result.reviewed_request,
  report, receipt, status: result.status, counts: run.counts, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 public-host native-wire checkpoint:original canonical delegate1/framing2 independently3/3,768 frozen inputs drift0/author unchanged;selected current equal,protocol/HTTP/collector deltas excluded,all TYPES open.893 runs/391 queue/71 raw defects/531 clauses;original67/1096;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
