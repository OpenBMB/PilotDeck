import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1012); assert.equal(rows('coordination-requests.jsonl').length, 488);
const names = ['sdk-resource-lifecycle-red', 'sdk-resource-lifecycle-fixed', 'sdk-resource-lifecycle-controls',
  'sdk-resource-stop-red', 'sdk-resource-stop-fixed', 'sdk-resource-stop-controls'];
const expected = [[0, 4], [4, 0], [3, 0], [2, 1], [3, 0], [4, 0]];
const runs = names.map((name, index) => {
  const run = json(join(artifacts, name, 'receipt.json')), [pass, fail] = expected[index];
  assert.deepEqual(run.counts, { tests: pass + fail, pass, fail, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, fail ? 1 : 0); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, index >= 4 ? [] : ['packages/sdk/src/client.ts']);
  for (const item of run.preserved) {
    const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms);
  }
  return { ...run, receipt: join(artifacts, name, 'receipt.json') };
});
const manifests = runs.map(run => json(join(run.author, 'candidate-manifest.json')).files);
const deltas = [0, 3].map(index => {
  assert.deepEqual(manifests[index], manifests[index + 1]);
  const delta = manifests[index].filter(file => !readFileSync(join(runs[index].author, file)).equals(readFileSync(join(runs[index + 1].author, file))));
  assert.deepEqual(delta, ['packages/sdk/src/client.ts']);
  assert.deepEqual(manifests[index + 1].filter(file => manifests[index + 2].includes(file)
    && !readFileSync(join(runs[index + 1].author, file)).equals(readFileSync(join(runs[index + 2].author, file)))), []);
  return delta;
});
assert.ok(readFileSync(join(runs[1].author, 'packages/sdk/src/client.ts')).equals(readFileSync(join(runs[3].author, 'packages/sdk/src/client.ts'))));
const lifecycle = runs[1].diagnostics.map(line => JSON.parse(line.slice(line.indexOf('{'))));
assert.equal(lifecycle.length, 4);
for (const item of lifecycle) { assert.equal(item.closes, 1); assert.equal(item.borrowedCloses, 0); assert.equal(item.transportCloses, 1); }
const suffix = runs[4].diagnostics.map(line => JSON.parse(line.slice(line.indexOf('{'))));
assert.equal(suffix.length, 3);
for (const item of suffix) {
  assert.equal(item.starts, 1); assert.equal(item.closes, 1); assert.equal(item.queuedStarts, 0);
  assert.equal(item.requests, 0); assert.equal(item.transportCloses, 1); assert.equal(item.settledBeforeRelease, false);
}
const typeFile = join(root, 'packages/sdk/src/types.ts'), e2eFile = join(root, 'tests/sdk/agents-e2e.spec.ts');
assert.ok(read(typeFile).includes('Closes the SDK-owned control connection. It does not abort Gateway-owned runs.'));
assert.ok(read(e2eFile).includes('await hosted.close();\n    await client.close();'));
const report = 'reviews/w6-sdk-resource-mcp-drain-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_RESOURCE_DRAIN_AND_STOP_REPAIRS', executions: runs,
  production_deltas: deltas, captured_inputs: manifests.map(files => files.length), lifecycle, suffix,
  lifecycle_scope: 'Identical native resource start/ACK close/successor fixtures independently0/4->4/4. Same-client private tail prevents overlap and strict failure rollback completes before successor start;original Error retained. Close seals admission,closes transport once and remains pending through held start/ACK and rollback,even non-strict. Held-start sends0 requests,held-ACK1;owned closes1,borrowed closes0 and answers406. Successful successor remains406 after client.close and is explicitly caller-released. Three selected original admission controls independently3/3;19 Query controls not rerun.',
  suffix_scope: 'Identical stop suffix independently2/3->3/3. Sole one-line request-helper post-connect assertOpen prevents retired request dispatch after held connect resolves. Original red connect-close sends1 despite closed control;fixed sends0 and rolls back owned endpoint1. Unchanged queued-close prevents queued native start;unchanged close-refusal retains exact original Error for initial,repeated,reentrant and later callers while waiting admitted rollback. Four lifecycle linkage controls independently4/4 on suffix candidate;22 other controls not rerun.',
  source_review: 'Resource tail absorbs rejection solely for queue progression,while admitted task retains original failure. Tasks are registered before return and removed on either settlement. close publishes cached completion before transport callback via deferred microtask;finally joins all admitted configurations,so original transport close refusal survives after draining. prepare helper checks activity around native start and unwinds partial acquisitions. Native start/ACK and held-connect guards are separate stages;no remote cancellation inferred.',
  ownership_correction: 'Prior W5 resource-admission review called successful endpoint lifetime an unaccepted residual. Original PilotDeckClient.close documentation owns only the control connection;original resource MCP e2e caller explicitly closes hosted endpoint. This review corrects that residual classification:successful endpoint caller ownership is the established contract,not missing client disposal. The new native tests directly preserve it. No real e2e Gateway test was rerun.',
  ownership_sources: [typeFile + ':1593', e2eFile + ':6609'],
  current_boundary: 'Lifecycle fixed is identical to stop-suffix red client. Final suffix fixed/control captured inputs match current workspace at execution;earlier candidates remain frozen historical evidence. No all-current whole-repository acceptance follows.',
  limits: 'Local native endpoints and injected transport only. Arbitrary callback awaiting its own close/configuration,cross-client sharing,non-strict transport-failure cleanup,physical cleanup refusal,all resource methods after held connect,remote outcomes/compensation and full lifecycle/type authority remain unaccepted. Query/resource successful ownership policies differ intentionally. Author22/22,26/26 and strict0/311 are provenance only. Original reds/fixture failures and223/32/594 retained;Windows USER_EXCLUDED_NOT_TESTED;parent acceptance0.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Independent SDK Resource MCP Drain And Stop Review\n\n' + [result.status,
  result.lifecycle_scope, result.suffix_scope, result.source_review, result.ownership_correction, result.current_boundary, result.limits,
  '1018 runs/489 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;no production/other-owner edit,build/install,cross-chat send or external effects.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const additions = name === 'runs.jsonl' ? runs.map(run => ({ ...run, review_report: report })) : [{
    request_id: 'W5-W6-SDK-RESOURCE-MCP-DRAIN-STOP-INDEPENDENT-20261025', status: result.status, report,
    lifecycle: '0/4->4/4;selected admission3/3', stop_suffix: '2/3->3/3;selected lifecycle4/4',
    successful_endpoint_owner: 'caller', whole_clause_pass: false, cross_chat_message_sent: false }];
  replace(file, last, last + '\n' + additions.map(JSON.stringify).join('\n'));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 resource MCP serial/drain independently0/4->4/4 +admission3/3;stop suffix2/3->3/3 +lifecycle4/4. Final captured inputs current-equal;successful endpoint caller ownership confirmed/corrected from original docs/e2e.1018 runs/489 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1018, coordination: 489, files: result.captured_inputs,
  preserved_entries: runs.reduce((sum, run) => sum + run.preserved.length, 0), whole_clause_pass: false }));
