import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 965);
assert.equal(rows('coordination-requests.jsonl').length, 453);
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const runs = ['a', 'b'].map(suffix => {
  const dir = join(artifacts, 'r3300-cron-gateway-process-claim-20261025-' + suffix);
  const receipt = join(dir, 'receipt.json'), run = json(receipt);
  const focusedTypes = json(join(dir, 'focused-types-3810.json'));
  assert.deepEqual(run.drift, []); assert.equal(focusedTypes.diagnostics, 0); assert.equal(focusedTypes.sources, 1491);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  return { ...run, receipt, focused_types: focusedTypes,
    evidence_classification: suffix === 'a' ? 'EXCLUDED_FIXTURE_FAILURE' : 'AUTHOR_EXECUTED_GATEWAY_SCHEDULER_PROCESS_CLAIM' };
});
assert.equal(runs[0].exit_code, 1); assert.equal(runs[0].counts.fail, 1);
assert.equal(runs[1].exit_code, 0); assert.equal(runs[1].counts.pass, 1);
const candidate = json(runs[1].candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(runs[1].cwd, file))), file);
const diagnostic = JSON.parse(read(runs[1].artifact).split('\n').find(line => line.startsWith('# {"pids"')).slice(2));
assert.equal(new Set(diagnostic.pids).size, 2); assert.equal(diagnostic.sameSnapshot, true);
assert.deepEqual(diagnostic.submits, [1, 0]); assert.deepEqual(diagnostic.loserShutdown, { aborts: 0, closes: 0 });
assert.equal(diagnostic.coldRuns, 1); assert.equal(diagnostic.coldOutcome, 'completed'); assert.equal(diagnostic.workersExited, 2);
const report = 'reviews/cron-gateway-process-claim-20261025.md';
const result = {
  status: 'AUTHOR_EXECUTED_GATEWAY_SCHEDULER_PROCESS_CLAIM', runs, diagnostic, frozen_inputs: candidate.files.length,
  requirement: 'Multiple independent Gateway/process writers sharing pilotHome/project are required. expectedRevision must prevent cross-process lost updates. This claim test supplements the separately registered public Gateway CAS evidence; it does not replace it.',
  covered: 'Two OS processes each create an actual local Gateway, ProjectAutomationBundle and native CronManager/Scheduler/Fire over one private home/project. Held native list results give both scheduler ticks the same scheduled revision0 snapshot. Winner takes native execution lock, commits running/run-winner and holds controlled submit. Loser does not enter locked operation; its public cronList sees running/run-winner and empty history. Loser bundle stop and Gateway dispose finish with post-start submit0/abort0/close0, process exits0, and cold native task remains running. Winner then completes; actual execution operation drains before final public list, native once task is absent, exactly one completed run-winner history persists, post-start submit1/abort0/close1 and process exits0.',
  fixture_history: 'a0/1 strict0 is excluded fixture failure: startup cron/unattended-policy-refresh legitimately closes scheduled sessions during prepareTaskSessions. The first fixture incorrectly counted that startup close as loser shutdown. b snapshots startupCloses and reports post-start closes, and additionally waits the original native execution-lock operation to finish before stopping the winner. The earlier sessionClosed promise can already resolve at startup; executionFinished is the final drain gate. No production delta or product red/green claimed.',
  reuse: 'Existing lower-level native same-snapshot Fire claim and R57/R58/R59 storage/live-owner evidence remain distinct. New contribution is complete Gateway/automation/scheduler assembly plus losing Gateway shutdown. Public Gateway expectedRevision CAS frozen selector is recorded in reviews/cron-gateway-cas-trace-selector-handoff-20261025.json; no duplicate run.',
  remaining: 'Tick is explicitly invoked via public-for-tests manager.runTickOnce, not public cronRunNow or physical timer. cronRunNow creates a separate once child for each call; no same-task idempotence claim. Controlled borrowed Gateway submit yields one terminal event; no Router/model/channel delivery or physical provider cancellation. Same-host local filesystem with upgraded native provider only; no power-loss, cross-host/network filesystem, old writer, parent/shared-closure acceptance. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false,
};
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Gateway Scheduler Cross-Process Claim\n\n' + [result.requirement, result.covered,
  'Final b1/1, strict0/1491; ' + candidate.files.length + ' frozen inputs current-equal. PIDs ' + diagnostic.pids.join(',') + '.',
  result.fixture_history, result.reuse, result.remaining,
  '967 runs/454 coordination/73 raw defects/531 clauses; original67/1096 unchanged. Goal ACTIVE; whole_clause_pass=false; local exhaustion not proven.'].join('\n\n') + '\n');
append('runs.jsonl', runs.map(run => ({ ...run, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-CRON-GATEWAY-PROCESS-CLAIM-20261025', status: result.status, report,
  cross_chat_message_sent: false, whole_clause_pass: false }]);
const selectors = ['cron/LIFE/BEHAVIOR', 'cron/ENTITY/BEHAVIOR', 'cron/UNI-03/BEHAVIOR', 'cron/UNI-03/BOUNDARY', 'cron/UNI-07/BEHAVIOR'];
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!selectors.includes(row.subrequirement_id)) continue;
  row.cron_gateway_process_claim_20261025 = { report, receipt: runs[1].receipt, assertions: runs[1].passing,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); links++;
}
assert.equal(links, selectors.length);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Gateway scheduler claim checkpoint:two actual local Gateways/native schedulers consume same revision0 snapshot;one execution,loser stop preserves live winner,one completed cold history,both processes exited.Final b1/1 strict0/1491;initial a startup-close fixture failure preserved.Multiwriter expectedRevision requirement remains explicit and separate CAS evidence reused.967 runs/454 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 967, coordination: 454, frozen_inputs: candidate.files.length, diagnostic }));
