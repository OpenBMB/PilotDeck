import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 989); assert.equal(rows('coordination-requests.jsonl').length, 468);
const names = ['activation-red', 'activation-fixed', 'project-lifecycle', 'sdk-drain-integration'];
const runs = names.map(name => {
  const receipt = join(artifacts, name, 'receipt.json'), run = json(receipt);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(run.exit_code, name === 'activation-red' ? 1 : 0);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  for (const item of run.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); }
  return { ...run, receipt };
});
const manifest = id => json(join(authorBase, id + '-20261025/PilotDeck/candidate-manifest.json'));
const changed = (a, b) => {
  const left = manifest(a), right = manifest(b); assert.deepEqual(left.files, right.files);
  return left.files.filter(file => !readFileSync(join(left.candidate, file)).equals(readFileSync(join(right.candidate, file))));
};
const activationDelta = changed('extension-project-activation-red', 'extension-project-activation-fixed');
assert.deepEqual(activationDelta, ['src/cli/createLocalGateway.ts']);
const fixtureDelta = changed('retired-runtime-failure-controls', 'retired-runtime-failure-fixture3-controls');
assert.deepEqual(fixtureDelta, ['tests/cli/model-provider-runtime-lifecycle.spec.ts']);
const groups = [
  { key: 'extension-project-activation', names: ['activation-red', 'activation-fixed'],
    covered: 'Exact historical identical four-case fixture independently red3/4->fixed4/4. Sole createLocalGateway delta returns published original project/generationId after project-bound resolve. Ordinary selected/global remain deferred without building;held old public model lease remains retired/1 until release and drains once;stage failure keeps original Error with no published success. No model execution.',
    limits: '871 inputs each;both differ from current at5 named inputs. Historical activation-result repair only. Its invalidation-before-stage policy is superseded by separately reviewed extension-stage-retention;old stage-failure retired state is not current transactional retention acceptance. Original6 controls/type receipt not rerun;no session-router/plugin numeric generation/full EXT acceptance.' },
  { key: 'project-lifecycle-fixture', names: ['project-lifecycle'],
    covered: 'Exact final fixture3 mixed lifecycle/config/activation candidate independently36/36. Compared original30/36 candidate:only lifecycle test changes;all production inputs equal. Native complete execution-world bundle replaces dispose-only fakes and disposes before test callback;both background abort-entry signals are awaited before releasing held drains;ambiguous server_error remains RESULT_UNKNOWN while explicit404 drives shouldSkip;repeated cleanup refusal remains rejection. This is corrected fixture evidence,not a new production red-green.',
    limits: '900 frozen files;5 current differences explicitly listed in receipt. Six previously failing control names now pass without changing original production candidate. Historical activation tests overlap prior review and receive zero new semantic coverage. Not independent full-suite/type authority,forced physical release,remote provider or current whole closure acceptance.' },
  { key: 'sdk-mcp-drain-integration', names: ['sdk-drain-integration'],
    covered: 'Exact native HTTP integration2/2. Query-owned MCP handler remains held after listener disappears;Query repeated asyncDispose stays pending until handler settlement,then closes transport once. Synchronous AbortSignal callback reentrant close gets exact original close Promise,start waits with no endpoint,and replacement tools/call runs only after old handler settles. Both final listeners are unreachable;original component repair already reviewed.',
    limits: '16 frozen files current-equal;no production delta. Injected Query Gateway transport and controlled loopback handler gates only. No self-awaiting handler policy,hostile termination,remote effect,all callback interleavings or whole SDK lifecycle acceptance.' },
];
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
const queue = [];
for (const group of groups) {
  const report = 'reviews/w6-' + group.key + '-independent-20261025.md', executions = runs.filter(run => group.names.includes(run.name));
  const result = { ...group, status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_EVIDENCE', executions,
    production_delta: group.key === 'extension-project-activation' ? activationDelta : [],
    fixture_delta: group.key === 'project-lifecycle-fixture' ? fixtureDelta : [], whole_clause_pass: false, parent_acceptance: 0 };
  add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, report), '# W5 Independent ' + group.key + '\n\n' + [result.status, group.covered, group.limits,
    'Exact frozen source/test/author receipts/logs preserved size+mtime;W5 copies only. No production/W6 edit,external provider/channel/account effect,build/install,subagent or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED.',
    '993 runs/471 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;parent_acceptance0;local exhaustion not proven.'].join('\n\n') + '\n');
  executions.forEach(run => { run.review_report = report; });
  queue.push({ request_id: 'W5-W6-' + group.key.toUpperCase() + '-INDEPENDENT-20261025', status: result.status,
    report, receipts: executions.map(run => run.receipt), cross_chat_message_sent: false, whole_clause_pass: false });
}
append('runs.jsonl', runs); append('coordination-requests.jsonl', queue);
const audit = { supersedes_queue_snapshot: 'reviews/w6-dispatched-queue-audit-20261025-0510.json',
  completed_tail: groups.map(group => group.key), residual_from_that_snapshot: [],
  specified_batch_receipted: ['selected-root-dependencies', 'extension-stage-retention', 'session-selected-native-dispatch',
    'session-selected-native-turn', 'session-selected-cold-resume', 'extension-project-native-turn', 'session-selected-commit-barriers',
    ...groups.map(group => group.key)], broader_historical_queue_exhaustion_proven: false,
  cold_resume_scope: 'Graceful closed-history cross-Node with controlled parent peers;not crash/remote durable idempotency',
  repeated_stage_prefixes_new_coverage: 0, runs: 993, coordination: 471, defects: 73, clauses: 531,
  goal_status: 'active', whole_clause_pass: false, parent_acceptance: 0 };
add(join(base, 'reviews/w6-dispatched-queue-closure-20261025-0520.json'), JSON.stringify(audit, null, 2));
add(join(base, 'reviews/w6-dispatched-queue-closure-20261025-0520.md'), '# W5 Dispatched Queue Closure\n\nPrior0510 snapshot listed three standalone residuals. All now have exact bounded independent receipts:historical activation3/4->4/4,fixture-only lifecycle36/36,SDK native handler integration2/2. Residual from that snapshot0. Two production repairs root/retention and five associated native suffix reports were registered first. Broader historical W6 queue exhaustion is not asserted.\n\nProduction shared prefixes remain deduplicated;normal closed-history cross-Node resume with controlled parent peers is not crash or remote durable idempotency. Original reds,fixture failures and W5 reviewer env mistakes preserved. Current totals993 run rows/471 coordination/73 raw defects/531 clauses;no parent/whole acceptance;goal ACTIVE.\n');
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 dispatched queue tail closed:historical activation3/4->4/4,fixture-only lifecycle36/36,SDK native drain integration2/2 independently.0510 named residuals0;broader historical exhaustion not claimed.See w6-dispatched-queue-closure-20261025-0520.993 runs/471 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
console.log(JSON.stringify(audit));
