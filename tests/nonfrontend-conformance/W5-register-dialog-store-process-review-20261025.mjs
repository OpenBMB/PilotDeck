import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-dialog-store-process-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const receipt = join(root, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 1); assert.equal(run.counts.fail, 0);
assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
assert.equal(run.observed.workersExited, true);
assert.deepEqual(candidate.files.filter(file => !readFileSync(join(root, 'candidate', file)).equals(readFileSync(join(workspace, file)))), []);
const report = 'reviews/w6-dialog-store-process-independent-20261025.md';
const evidence = { status: 'INDEPENDENT_BOUNDED_NATIVE_DIALOG_STORE_TWO_PROCESSES_PASS', receipt, run,
  finding: 'No blocking finding in the exact frozen store-level process-sharing assertion. This is evidence review with no production delta or red/green repair claim.',
  covered: 'Independent frozen exact original test and worker,seven inputs current-equal. Parent seeds original FileGatewayUserDialogStore;two separate Node workers use same private native directory,wx session lock and rename-backed record. Original live owner visible to other worker;two renderer claims produce one winner/one claimed refusal. Foreign lease answer false. Winner original structured answer true;later cancellation with same lease false and record bytes equal. Concurrent take yields exactly one original answer;next takes empty. Both controlled clocks advance1001ms beyond1000ms TTL:live list empty,pending dialog retained,expired owner renew false. Explicit remove visible across workers;both worker exits0 joined. PIDs' + run.observed.pids.join(',') + '.',
  analysis: 'Claim/read-modify-write and answer consumption run under native per-session lock;list reads atomic renamed records without lock. takeLiveAnswer deletes queued answer but retains pending dialog,so this one-consumption result is not permanent request deduplication or terminal removal. Owner TTL only affects live projection/owner renewal,not pending retention. Worker Promise.all starts competing IPC operations but does not instrument exact lock contention order;result establishes the executed two-process schedule,not every interleaving.',
  authority: 'RQ-053 store implementation/process slice only. Existing author27 controls are named provenance,not independent rerun. Original source test with two instances remains same-process evidence;the new worker case is physically separate processes. No current whole Gateway/SDK/pending-to-terminal requirement closure.',
  limits: run.limits,
  production_edits: [], cross_chat_message_sent: false, whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false, goal_status: 'active' };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1109);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 551);
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 Independent Dialog Store Process Review\n\n' + [evidence.finding, evidence.covered, evidence.analysis, evidence.authority, evidence.limits,
  'Author input bytes/mtimes unchanged.1/1 exit0;1110 runs/552 coordination/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.'].join('\n\n') + '\n');
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-DIALOG-STORE-PROCESS-INDEPENDENT-20261025', status: evidence.status, report,
  original_question: 'W6-RQ-053', source_files: 7, current_equal: true, finding: evidence.finding, whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-W6-DIALOG-STORE-PROCESS-INDEPENDENT-20261025', report, production: [], runs: 1110, coordination: 552, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 W6 native dialog store process-sharing independently1/1:two workers one lease/answer consumption,TTL live/pending distinction,workers exit0;7 inputs current-equal,no blocking scope finding.1110 runs/552 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 1110, coordination: 552, source_files: 7 }));
