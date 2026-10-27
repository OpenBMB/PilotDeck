import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const reviews = [
  { name: 'http-expired-rejection', status: 'INDEPENDENTLY_VERIFIED_BOUNDED_ONE_LINE_DEADLINE_REPAIR', files: 768,
    covered: 'Exact red-green selected-input comparison changes only HttpModuleClient.ts,adding timedOut ||= Date.now() >= deadline in requestJson catch;removing that exact one line restores red source. Original new8 fixture bytes unchanged. Independently8/8:four mocked-expired rejecting fetch cases produce MODULE_TIMEOUT before real timer callback;discovery never POSTs/no outcome,dispatched write POST carries result_unknown,readOnly has no outcome. Four unexpired controls retain transport mapping and original coded readOnly Error identity. One GET and at most one POST,no replay;captured signals remain unaborted.',
    limit: 'No actionable blocking finding in this one-line delta and finite8 scenarios. Original author red4/8/fixed8/8 retained;46 author controls and strict0 are provenance only,not rerun. Mocked wall clock/injected fetch do not prove timer precision,synchronous blocking duration,monotonic clock behavior,cancellation precedence under arbitrary races,hostile fetch/parser early settlement,physical remote rollback or full lifecycle/schema/type authority. Author Markdown says773 frozen files;fixed/red manifest actually list768,and independent receipt records768. This evidence count discrepancy does not alter8 assertions.' },
  { name: 'module-reviewed-joint', status: 'INDEPENDENTLY_VERIFIED_FINITE_REVIEWED_OWNER_JOINT_EIGHT', files: 5,
    covered: 'Exact five-input joint candidate independently8/8. W1 schema bytes equal W8 independently reviewed candidate;W4 protocol.ts and RuntimeObservation dependency bytes equal W3 reviewed candidate;component receipts retain schema8/8 and runtime8/8 plus12/12 separate. Four JSON values structurally equal original historical mismatch samples;old matrix false/true,false/true,true/false,true/false retained. New joint result is false/false for each,with exact runtime error codes INVALID_RESPONSE,INVALID_RESPONSE,INVALID_EXECUTE_FIELD,INVALID_CORRELATION. Four paired valid controls accept true/true. Explicit retained r3 AJV/tsx dependency paths+versions match author.',
    limit: 'No actionable blocking finding for these exact eight inputs/results. This independently reviews the finite joint combination,not all schema/runtime parity,optional metadata,other methods,generated TS/validator/handler/SDK authority,version compatibility or full declaration closure. Type-only imports erased and no full typecheck. Date-time format registration does not expand deadline semantic proof;numeric invalid/string valid samples only. Original samples and mismatch logs preserved;component greens are provenance,not rerun. No whole protocol or parent acceptance.' },
].map(item => {
  const receipt = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-${item.name}-independent-20261025/receipt.json`;
  const run = json(receipt);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 8, pass: 8, fail: 0, cancelled: 0, skipped: 0 });
  assert.equal(run.source_files, item.files); assert.equal(run.observations.length, 8);
  for (const key of ['drift', 'current_drift', 'author_changed']) assert.deepEqual(run[key], []);
  return { ...item, receipt, run, report: `reviews/w6-${item.name}-independent-20261025.md`,
    whole_clause_pass: false, parent_acceptance: 0 };
});
assert.equal(rows('runs.jsonl').length, 936); assert.equal(rows('coordination-requests.jsonl').length, 426);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
for (const result of reviews) {
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === result.run.run_id).length, 0);
  add(join(base, result.report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, result.report), `# W5 ${result.name} Independent Review\n\n${result.status}.\n\n${result.covered}\n\n${result.limit}\n\nReceipt:${result.receipt}. Original source/test/manifests/receipts/logs bytes+mtime preserved;captured/current drift0. Two reviews are separate8/8 opinions,not a combined protocol score.\n\nCoordinator03:25 requested exact bounded reviews. No production/W6/other-owner edit,subagent,cross-chat send,build/install or remote effect.938 runs/428 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
}
append('runs.jsonl', reviews.map(result => ({ ...result.run, receipt: result.receipt, review_report: result.report })));
append('coordination-requests.jsonl', reviews.map(result => ({ request_id: result.run.run_id, report: result.report,
  receipt: result.receipt, status: result.status, whole_clause_pass: false, cross_chat_message_sent: false })));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Coordinator03:25 exact W6 reviews complete separately:HTTP one-line expired-rejection8/8(768 manifest inputs,46 controls provenance only);reviewed W1/W4 joint finite4 original+4 valid8/8(5 inputs).No blocking finding in limited scopes,no full protocol acceptance.938 runs/428 queue/73 defects/531 clauses;AO31/32 W4 bounded consumed;no production edit;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
