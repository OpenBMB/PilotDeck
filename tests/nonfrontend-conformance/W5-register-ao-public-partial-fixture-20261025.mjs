import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const base = join(workspace, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-public-partial-workspace-20261025-a';
const read = file => readFileSync(file, 'utf8');
const receipt = join(root, 'receipt.json');
const run = JSON.parse(read(receipt));
assert.equal(run.exit_code, 1);
assert.deepEqual(run.counts, { tests: 1, pass: 0, fail: 1, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []);
assert.ok(read(run.artifact).includes("+ 'result_unknown'"));
assert.ok(read(run.artifact).includes("- 'workspace_prepare_failed'"));
const id = 'W5-AO-PUBLIC-PARTIAL-FIXTURE-FAILURE-20261025';
const report = 'reviews/ao-public-partial-fixture-failure-20261025.md';
const evidence = {
  id, status: 'RETAINED_FIXTURE_EXPECTATION_FAILURE_NO_PRODUCT_FINDING', receipt,
  original_run: run,
  finding: 'The selected Gateway async generator throws EIO while directly awaiting the workspace tool. Native drainTurn reports turn-disconnected/result_unknown; the fixture expected workspace_prepare_failed at line83. This failed terminal-shape expectation does not establish a product defect.',
  not_reached: 'Assertions after line83, including cold explicit fresh rerun, history, residual preservation and final clean destination, were not reached and receive no coverage credit.',
  cleanup: 'Source finally releases the copy gate, joins the observed rerun and stop, restores cp/spawn, stops managers and removes the two owned target directories. The runner terminated exit1; this document does not independently rerun cleanup assertions.',
  disposition: 'Keep original 0/1 receipt and frozen candidate. No expectation edit, rerun or repair under current documentary-only LOCAL03 instruction. Distinct from previously passing same-run tool retry characterization.',
  new_execution: false, production_edits: [], whole_clause_pass: false,
  parent_acceptance: 0, goal_mutation: false, cross_chat_message_sent: false,
};
let patch = '*** Begin Patch\n';
const add = (file, value) => {
  assert.equal(existsSync(file), false);
  patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
};
const append = (name, value, count) => {
  const file = join(base, name + '.jsonl'), lines = read(file).trimEnd().split('\n');
  assert.equal(lines.length, count);
  assert.equal(lines.some(line => line.includes(id)), false);
  const last = lines.at(-1);
  patch += '*** Update File: ' + file + '\n@@\n-' + last + '\n+' + last + '\n+' + JSON.stringify(value) + '\n';
};
add(join(base, report.replace('.md', '.json')), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Public Partial Workspace Fixture Failure\n\n' + [
  evidence.finding, evidence.not_reached, evidence.cleanup, evidence.disposition,
  'Historical run retention only:0/1 exit1,drift0.1111 runs/553 coordination/73 raw defects/531 subrequirements/219 changes. No build/test started;parent_acceptance=0;whole_clause_pass=false.'
].join('\n\n') + '\n');
append('runs', { ...run, receipt, review_report: report, classification: evidence.status }, 1110);
append('coordination-requests', { request_id: id, status: evidence.status, report, whole_clause_pass: false, cross_chat_message_sent: false }, 552);
append('changes', { id, report, production: [], runs: 1111, coordination: 553, whole_clause_pass: false }, 218);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  patch += '*** Update File: ' + file + '\n@@\n-' + first + '\n+2026-10-25 Retained prior AO public partial fixture0/1:uncaught generator EIO gives result_unknown,fixture expected workspace_prepare_failed;cold fresh-rerun branch not reached,no product defect established.1111 runs/553 queue/73 defects/531 subrequirements;goal unchanged;whole_clause_pass=false.\n+\n+' + first + '\n';
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
