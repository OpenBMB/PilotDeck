import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 1003); assert.equal(rows('coordination-requests.jsonl').length, 483);
const names = ['sdk-snapshot-red', 'sdk-snapshot-fixed', 'sdk-snapshot-controls'];
const runs = names.map(name => ({ ...json(join(artifacts, name, 'receipt.json')), receipt: join(artifacts, name, 'receipt.json') }));
for (const [index, run] of runs.entries()) {
  assert.deepEqual(run.counts, { tests: index === 2 ? 4 : 2, pass: index === 0 ? 0 : index === 1 ? 2 : 4,
    fail: index === 0 ? 2 : 0, cancelled: 0, skipped: 0 });
  assert.equal(run.exit_code, index ? 0 : 1); assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.deepEqual(run.current_drift, ['packages/sdk/src/client.ts']);
  for (const item of run.preserved) {
    const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms);
  }
}
const manifests = runs.map(run => json(join(run.author, 'candidate-manifest.json')).files);
assert.deepEqual(manifests[0], manifests[1]);
const delta = manifests[1].filter(file => !readFileSync(join(runs[0].author, file)).equals(readFileSync(join(runs[1].author, file))));
assert.deepEqual(delta, ['packages/sdk/src/client.ts']);
const predecessor = json(join(artifacts, 'sdk-serial-fixed/receipt.json')).author;
assert.ok(readFileSync(join(predecessor, 'packages/sdk/src/client.ts')).equals(readFileSync(join(runs[0].author, 'packages/sdk/src/client.ts'))));
const commonDrift = manifests[1].filter(file => manifests[2].includes(file) && !readFileSync(join(runs[1].author, file)).equals(readFileSync(join(runs[2].author, file))));
assert.deepEqual(commonDrift, []);
const diagnostics = runs[1].diagnostics.map(line => JSON.parse(line.slice(line.indexOf('{'))));
assert.deepEqual(diagnostics.map(item => item.phase), ['queued', 'starting']);
for (const item of diagnostics) {
  assert.equal(item.ownedStarts, 1); assert.equal(item.replacementStarts, 0); assert.equal(item.ownedCloses, 1); assert.equal(item.transportCloses, 1);
  for (const key of ['inputSnapshotsRetained', 'originalHostedIdentityRetained', 'callerMutationsPreserved', 'nativeListenerReleased']) assert.equal(item[key], true);
}
const report = 'reviews/w6-sdk-mcp-configuration-snapshot-independent-20261025.md';
const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_REPAIR', executions: runs, delta, diagnostics,
  predecessor_client_equal: true, captured_inputs: manifests.map(files => files.length), common_controls_drift: commonDrift,
  finding: 'Identical native Query fixtures independently0/2->2/2. Mutations while queued behind prior ACK or during owned start cannot alter admitted stdio command/args/env/cwd/timeout/deferred tool description or HTTP/SSE URL/headers,names and hosted identity. Original endpoint starts1,replacement0;caller mutations remain intact. Native original endpoint answers406 then refuses after dispose;owned close1/transport close1. Selected serial-start/ACK and cold/queued-close linkage independently4/4 on snapshot candidate;13 other controls not rerun.',
  source_review: 'Synchronous validation and descriptor snapshot precede queue/initialization waits. Hosted objects retain exact owner identity;ordinary descriptor data is structuredCloned. Sole production delta client.ts and identical red/green fixtures. Snapshot-red client equals independently reviewed serial-fixed client. Common fixed/control candidate inputs are equal.',
  current_boundary: 'Current client.ts has subsequently extracted snapshotMcpServers and extended resource-client setServers admission/scope/strict snapshots. That later surface was not executed or accepted by this Query-only review. Current full closure differs and remains separate.',
  limits: 'Controlled plain-data fixtures and injected Gateway transport only;no real stdio/HTTP server launch except hosted native listener. Hosted internal mutable state,getters/proxies,all schemas,resource-client ownership,cross-Query,remote application/crash/full lifecycle remain unaccepted. Author17/17 and strict0/311 are provenance only. Input counts include unexecuted older fixtures. Original reds retained;no new canonical defect or parent acceptance;Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Independent SDK MCP Query Input Snapshot Review\n\n' + [result.status, result.finding, result.source_review,
  result.current_boundary, result.limits,
  '1006 runs/484 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false. No production/other-owner edit,build/install,cross-chat send or external provider effects.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const additions = name === 'runs.jsonl' ? runs.map(run => ({ ...run, review_report: report })) : [{
    request_id: 'W5-W6-SDK-MCP-CONFIGURATION-SNAPSHOT-INDEPENDENT-20261025', status: result.status, report,
    original: '0/2', repaired: '2/2', selected_linkage: '4/4', other_controls_rerun: 0,
    current_client_differs: true, whole_clause_pass: false, cross_chat_message_sent: false }];
  replace(file, last, last + '\n' + additions.map(JSON.stringify).join('\n'));
}
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 Query MCP input snapshot independently0/2->2/2;selected serial/cold/queued-close linkage4/4,13 other controls not rerun. Current resource-client extension remains separate.1006 runs/484 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1006, coordination: 484, source_files: result.captured_inputs,
  preserved_entries: runs.reduce((sum, run) => sum + run.preserved.length, 0), other_controls_rerun: 0 }));
