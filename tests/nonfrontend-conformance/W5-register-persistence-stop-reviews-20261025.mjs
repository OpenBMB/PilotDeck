import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const reviews = [
  { name: 'telemetry-persist-retry', controls: 7, current: ['src/telemetry/sender.ts'],
    covered: 'Two unchanged original regression entries independently2/2. Actual parent-path blocking file causes two logged persistence failures;shutdown fulfills each time but failed cache clears. Explicit repaired-path retry writes original event/attempts1 without reopening admission or a second fetch;fresh sender restores1. Empty-queue removal refusal against a directory likewise permits explicit retry. Concurrent callers share each attempt;successful completion stays cached.',
    limit: 'Frozen predecessor sender only;current sender additionally has atomic replacement. Injected fetch throws locally,one call total in first test and zero second,no HTTP. First shutdown remains best-effort fulfillment,outer Gateway cached disposal does not supply retry. No real disk-full,crash,fsync,multiwriter or full recovery contract acceptance.' },
  { name: 'telemetry-atomic-persist', controls: 12, current: [],
    covered: 'Two unchanged original regression entries independently2/2. Injected ENOSPC writes actual19-byte temporary prefix before throwing;injected EACCES blocks native rename. Both keep exact original queue bytes,remove temporary file,and explicit retry writes original/new envelopes with attempts2/0. Fresh sender restores2;fetch calls0. Concurrent shutdown attempts share promises;successful completion retained.',
    limit: 'All six frozen inputs equal current at execution. Controlled filesystem fault injection,not actual full disk or deployed permission profile. Red second assertion demonstrates absent rename path rather than native rename failure;red finally repairs runtime file,so raw failed log preserves corruption observation. No fsync,directory sync,power loss,OS crash,cleanup refusal/orphan recovery,multiwriter or full required recovery acceptance.' },
  { name: 'sdk-stop-transport-failure', controls: 41, current: ['packages/sdk/src/client.ts'],
    covered: 'Two byte-identical original regression entries independently2/2. Synchronous selected transport.close refusal during pre-submit abort does not let abort settle before held owned MCP cleanup;abort rejects exact original failure after second-before-first endpoint drain. Captured deadline callback schedules owned cleanup before close,logs refusal without escaping,and returns primary timeout while cleanup remains held. Public asyncDispose joins cleanup and separately reports one original failure in AggregateError. Borrowed listener406,late submits0.',
    limit: 'Timeout test manually invokes the captured scheduled callback before selected12345ms deadline;no timer timing claim. Injected transport.close always throws;later disposal retries separately,so this does not prove one close across distinct APIs or physical transport release. All15 frozen inputs retained;current client has later initialization-catch change publishing deferred closePromise before abort,not part of this review. Previous reverse rollback/abort/close reviews are historical after client deltas. No normal multi-endpoint disposal ordering,remote effect,generated-source authority,installed package or full lifecycle/MAN acceptance.' },
].map(item => {
  const receipt = join(artifacts, 'private-' + item.name + '-20261025/receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.equal(run.signal, null);
  assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []); assert.deepEqual(run.current_drift, item.current);
  assert.deepEqual(run.red_green_delta, [item.name.startsWith('sdk') ? 'packages/sdk/src/client.ts' : 'src/telemetry/sender.ts']);
  assert.equal(run.author_controls_provenance_only, item.controls);
  return { ...item, receipt, run, report: 'reviews/w6-' + item.name + '-independent-20261025.md',
    status: run.classification, whole_clause_pass: false, parent_acceptance: 0 };
});
assert.equal(rows('runs.jsonl').length, 919); assert.equal(rows('coordination-requests.jsonl').length, 412);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
for (const result of reviews) {
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === result.run.run_id).length, 0);
  add(join(base, result.report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, result.report), `# W5 ${result.name} Independent Review\n\n${result.covered}\n\n${result.limit}\n\nReceipt:${result.receipt}. Only sender.ts/client.ts changes red-to-green;original two test entries unchanged. Frozen closure drift0;author/red inputs and author logs/receipts bytes+mtime unchanged. Author${result.controls} controls and strict checks are provenance only,no repeat. Shared node_modules is borrowed read-only.\n\nNo production/W6 edits,subagents,cross-chat sends,build/install or remote provider effects. Windows USER_EXCLUDED_NOT_TESTED;original67/1096 unchanged;whole_clause_pass=false;goal ACTIVE.\n`);
}
append('runs.jsonl', reviews.map(result => ({ ...result.run, receipt: result.receipt, review_report: result.report })));
append('coordination-requests.jsonl', reviews.map(result => ({ request_id: result.run.run_id, report: result.report, receipt: result.receipt, status: result.status, whole_clause_pass: false })));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 independent persistence/stop checkpoint:telemetry explicit persistence retry2/2,atomic queue replacement2/2,and SDK stop transport refusal2/2,original tests unchanged;manual deadline callback boundary retained;current sender atomic equal/current client later initialization delta excluded.922 runs/415 queue/73 defects/531 clauses;AO31/32 dispatchedW4,no repeat;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
