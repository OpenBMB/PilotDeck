import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-gateway-revision-only-20261025-a';
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-cron-gateway-stale-snapshot-20261025-c';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 996); assert.equal(rows('coordination-requests.jsonl').length, 476);
const run = json(join(artifact, 'receipt.json')), manifest = json(join(artifact, 'candidate.json'));
assert.equal(rows('runs.jsonl').some(row => row.run_id === run.run_id), false);
assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []);
const diagnostics = read(run.artifact).split('\n').filter(line => line.startsWith('# {')).map(line => JSON.parse(line.slice(2)));
const diagnostic = diagnostics.find(value => value.revisionOnly === true);
assert.ok(diagnostic); assert.equal(diagnostic.unchangedSnapshotFenceFieldsExceptRevision, true);
assert.equal(diagnostic.submits, 0); assert.equal(diagnostic.coldRuns, 0); assert.equal(diagnostic.workersExited, 2);
assert.notEqual(...diagnostic.pids);
const previousManifest = json(join(prior, 'candidate.json'));
assert.deepEqual(manifest.files, previousManifest.files);
const differences = manifest.files.filter(file => !readFileSync(join(prior, file)).equals(readFileSync(join(artifact, file))));
assert.deepEqual(differences, ['tests/nonfrontend-conformance/W5-cron-gateway-stale-snapshot-20261025.spec.ts']);
const currentDifferences = manifest.files.filter(file => !readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))));
assert.deepEqual(currentDifferences, []);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(types.diagnostics, 0); assert.equal(types.sources, 1491);
const report = 'reviews/cron-gateway-revision-only-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_REVISION_ONLY_SUCCESSOR_PENDING_INDEPENDENT_REVIEW',
  receipt: join(artifact, 'receipt.json'), execution: run,
  selected_env: { W5_GATEWAY_STALE_REVISION_ONLY: '1' }, diagnostic,
  lineage: { prior, sole_test_delta: differences, production_delta: [], inputs: manifest.files.length,
    current_differences: currentDifferences, repeated_prefix_new_coverage: 0 },
  types, independent_review_predecessor: 'W4/remediation/reviews/W5/cron-gateway-claim-fence-review-0455.md',
  covered: 'Actual independent local Gateway/ProjectAutomationBundle/native Manager processes. Held original scheduled revision0 snapshot;public edit commits message change/revision1 with identical supported schedule,nextRunAt,status,lastRunId. Repeated public expectedRevision0 conflicts. Native execution lock callback enters without a competing owner;stale snapshot refuses with submits0/history0. Both public lists and cold native task retain revision1;both children exit0.',
  scope: 'Discriminates revision from the other fields in matchesScheduledSnapshot. Message also changes but that guard does not compare it. Due schedule stays2099 with injected clock2100;this rules out future-time rescheduling as refusal cause. runTickOnce is public-for-tests;actual native timer/Router/model/channel not executed. Controlled borrowed Gateway provides no turn because refusal precedes submit.',
  limits: 'Closes only R63 revision-discrimination assertion gap as author evidence. R63 independent result remains bounded to older schedule-changing candidate. Same-host upgraded native writers/local in-process facades only;no cross-host,HTTP/WebSocket,mixed old writers,global process capacity,crash or whole-clause acceptance. New optional fixture mode only;all782 production/dependency files match prior selected candidate. Original fixture failures/logs/receipts remain unchanged. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n'
  + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n'
  + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Gateway Revision-Only Snapshot Fence\n\n' + [result.status, result.covered,
  'Selected W5_GATEWAY_STALE_REVISION_ONLY=1;1/1 exit0,drift0. Sole-root strict0/1491. Only test file differs from selected prior stale-c;782 shared inputs equal,current783 inputs equal.',
  result.scope, result.limits,
  '997 runs/477 coordination/73 raw defects/531 subrequirements;no production edit or extra prefix coverage;goal ACTIVE;whole_clause_pass=false.'
].join('\n\n') + '\n');
for (const name of ['runs.jsonl', 'coordination-requests.jsonl']) {
  const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1);
  const value = name === 'runs.jsonl' ? { ...run, review_report: report, selected_env: result.selected_env }
    : { request_id: 'W5-CRON-GATEWAY-REVISION-ONLY-20261025', status: result.status, report,
      receipt: result.receipt, whole_clause_pass: false, cross_chat_message_sent: false };
  replace(file, last, last + '\n' + JSON.stringify(value));
}
let linked = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!['cron/ENTITY/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/LIFE/BEHAVIOR'].includes(row.subrequirement_id)) continue;
  row.cron_gateway_revision_only_20261025 = { report, receipt: result.receipt, status: result.status,
    independent_predecessor_not_promoted: true, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); linked++;
}
assert.equal(linked, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 revision-only public Gateway successor1/1 strict0/1491:same schedule/nextRunAt/status/lastRunId,revision0->1 alone in snapshot guard;stale native execution refuses/submits0/history0,two children exit0.783 inputs current-equal,782 common production/dependencies unchanged;author evidence pending independent review.997 runs/477 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 997, coordination: 477, linked, status: result.status }));
