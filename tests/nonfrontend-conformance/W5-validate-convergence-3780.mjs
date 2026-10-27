import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const root = join(cwd, 'docs/plan/nonfrontend-conformance'), base = join(root, 'W5/remediation');
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'), rows = f => read(f).trimEnd().split('\n').map(JSON.parse);
const runs = rows(join(base, 'runs.jsonl')), clauses = rows(join(base, 'clauses.jsonl')), queue = rows(join(base, 'coordination-requests.jsonl'));
assert.equal(runs.length, 644); assert.equal(new Set(runs.map(r => r.run_id)).size, 644);
assert.equal(clauses.length, 531); assert.equal(new Set(clauses.map(r => r.subrequirement_id)).size, 531); assert.ok(clauses.every(r => r.whole_clause_pass !== true));
assert.equal(queue.length, 161);
const newRequests = ['W5-3710-AO-RESIDUAL-LOCK', 'W5-3740-NATIVE-FLUSH-REFUSAL', 'W5-3740-WORKFLOW-MANIFEST-SURFACE', 'W5-3760-W6-ACP-LOAD'];
for (const id of newRequests) assert.equal(queue.filter(r => (r.request_id ?? r.id) === id).length, 1);
const original = rows(join(root, 'W5/runs.jsonl')), file = join(base, 'reviews/remaining-disposition-3720.jsonl');
const index = rows(file); assert.equal(index.length, 177); assert.equal(new Set(index.map(r => r.parent_id)).size, 177);
assert.equal(index.reduce((n, r) => n + r.subrequirements.length, 0), 531);
let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, s) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + s.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
let fixedPaths = 0, prose = 0;
for (const row of index) {
  const before = JSON.stringify(row);
  for (const s of row.subrequirements) for (const e of s.existing_evidence) {
    if (!e.artifact_exists) {
      const r = original.find(r => r.artifact?.split('/').at(-1) === e.artifact); assert.ok(r, e.artifact);
      e.original_relative_artifact = e.artifact; e.artifact = r.artifact; e.original_run_id = r.id;
      assert.ok(existsSync(e.artifact)); e.artifact_exists = true; fixedPaths++;
    }
    const log = read(e.artifact);
    for (const n of e.names) {
      n.exact_text_located = log.includes(n.name);
      if (!n.exact_text_located) {
        assert.ok(e.names.some(x => log.includes(x.name)), e.clause_pointer);
        n.kind = 'ASSERTION_DESCRIPTION_NOT_TAP_NAME';
        n.limit = 'Prose describes an assertion;paired actual named case is located. This prose is not a missing/passing test name.'; prose++;
      } else n.kind = 'LOCATED_LOG_TEXT';
    }
  }
  if (JSON.stringify(row) !== before) replace(file, before, JSON.stringify(row));
}
assert.equal(fixedPaths, 4); assert.equal(prose, 3);
const checks = ['W5-bind-residual-lock-3710.mjs', 'W5-build-remaining-disposition-3720.mjs', 'W5-bind-convergence-3740.mjs',
  'W5-review-acp-load-3750.mjs', 'W5-bind-acp-load-3760.mjs', 'W5-reconcile-automation-core-3770.mjs', 'W5-validate-convergence-3780.mjs'];
for (const f of checks) execFileSync(process.execPath, ['--check', join(cwd, 'tests/nonfrontend-conformance', f)], { encoding: 'utf8' });
const structured = ['ao-residual-lock-3710.jsonl', 'w4-native-boundaries-receipt-3710.jsonl', 'remaining-disposition-summary-3720.json',
  'native-flush-refusal-3740.jsonl', 'workflow-manifest-surface-3740.jsonl', 'w6-acp-load-3760.jsonl', 'automation-core-disposition-3770.jsonl'];
for (const f of structured) { const p = join(base, 'reviews', f); if (f.endsWith('.jsonl')) rows(p); else JSON.parse(read(p)); }
const summaryFile = join(base, 'reviews/remaining-disposition-summary-3720.json');
const beforeSummary = read(summaryFile).trimEnd(), summary = JSON.parse(beforeSummary);
for (const g of summary.groups) {
  if (g.id === 'AUTOMATION-FLUSH-ONLY') g.followup_3740 = { status: 'AUTHOR_EXECUTED_PENDING_INDEPENDENT_REVIEW', report: 'W5/remediation/reviews/native-flush-refusal-3740.md', run_id: 'W5-3300-native-flush-refusal-3730-a', types: '0/1380' };
  if (g.id === 'WORKFLOW-MANIFEST-SURFACE') g.followup_3740 = { status: 'SOURCE_CONFIRMED_DECLARATION_GAP_PENDING_OWNER', report: 'W5/remediation/reviews/workflow-manifest-surface-3740.md', omitted_public_methods: ['pause', 'resume'] };
}
summary.priority_core_3770 = { parents: 12, exact_subrequirements: 36, report: 'W5/remediation/reviews/automation-core-disposition-3770.md' };
summary.next_priority = ['Continue exact requirement matching for remaining165 assigned parents', 'Support active-config/loaded-markdown semantic reconciliation without E04/E05 recount', 'Reuse new stable independent deliveries only after exact source/evidence review'];
replace(summaryFile, beforeSummary, JSON.stringify(summary, null, 2));
const originalIdFile = join(base, 'reviews/ao-residual-lock-3710.jsonl'), originalIdBefore = read(originalIdFile).trimEnd();
const originalIdRow = JSON.parse(originalIdBefore); assert.equal(originalIdRow.original_run, 'W5-0503-automation-crash-recovery-b');
// This run ID is already correct; preserve it while validating the original linkage.
assert.ok(runs.some(r => r.run_id === originalIdRow.original_run));
const refs = index.flatMap(r => r.subrequirements.flatMap(s => s.existing_evidence));
assert.ok(refs.every(r => r.artifact_exists && existsSync(r.artifact)));
const validation = { id: 'W5-3780-CONVERGENCE-VALIDATION', w5_runs: 644, unique_run_ids: 644, clauses: 531,
  queue_rows: 161, unique_queue_ids: new Set(queue.map(r => r.request_id ?? r.id)).size,
  historical_repeated_request_rows: 5, new_request_ids_unique: newRequests, indexed_parents: 177, indexed_subrequirements: 531,
  evidence_reference_entries: refs.length, relative_artifacts_resolved: fixedPaths, missing_artifacts: 0,
  assertion_descriptions_distinguished_from_names: prose, syntax_checks: checks, new_json_parse_checks: structured,
  automation_core_parents: 12, automation_core_subrequirements: 36, remaining_parents_not_exhausted: 165,
  independent_w6_bounded_groups: 63, selected_w5_names: 342, provider_sends: 10, production_edits: [],
  windows: 'USER_EXCLUDED_NOT_TESTED', goal_complete: false, whole_clause_pass: false };
add(join(base, 'reviews/convergence-validation-3780.json'), JSON.stringify(validation, null, 2));
add(join(base, 'reviews/convergence-validation-3780.md'), `# W5 Convergence Validation3780

644 run rows/644 unique IDs;531 clause rows/531 unique subrequirement IDs,no whole_clause_pass=true(legacy support rows omit the field).161 coordination rows/156 distinct canonical IDs:five historical repeated status records retained;four new request IDs occur once each.177 assigned parents/531 exact texts remain in3720. All2199 indexed artifact references resolve after four old SOP relative names were linked through the original authoritative run ledger. Three prose assertion descriptions are explicitly distinguished from paired located TAP names,no failed test is hidden. Initial validation stopped before writes because it required an explicit false on legacy support rows;corrected to reject any true without changing those historical rows.

Seven new W5 registration/review scripts pass syntax checks;seven new structured report files parse.3730 sole-root typecheck0/1380 and behavior1/1 are terminal.3750 independent frozen735 load review7/7 is terminal.3700 original fixture red and corrected evidence remain separate. No broad suite,provider resend,production edit,other-owner write or whole dependency closure acceptance.

3770 reconciles12 priority automation parents/36 exact subrequirements;remaining165 assigned parents are not exhausted. Next local convergence is support config/loaded-markdown semantics and exact requirement matching using existing evidence,while writer topology,durable query/event-loss semantics,recovery policy,physical release,peer/environment and independent review duties remain explicit. W6 frozen735 two repaired groups are bounded,not current EOF/ACP acceptance. W5 names342/W6 groups63/provider10. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
const changes = join(base, 'changes.jsonl'), last = read(changes).trimEnd().split('\n').at(-1);
replace(changes, last, last + '\n' + JSON.stringify({ id: 'W5-3780-REQUIREMENT-CONVERGENCE', production: [], new_runs: [],
  reports: ['reviews/remaining-disposition-3720.md', 'reviews/automation-core-disposition-3770.md', 'reviews/convergence-validation-3780.md'],
  w5_runs: 644, clauses: 531, queue_rows: 161, selected_w5_green_names: 342, bounded_w6_groups: 63, whole_clause_pass: false }));
const update = 'Checkpoint3780:3720 full177-parent/531-text index references resolved(2199 entries,no missing artifacts);3770 exactly reconciles12 Cron/AO core parents/36 texts,current23 source anchors. Remaining165 parents not exhausted.3730 flush-only1/1/types0/1380;frozen735 independent7/7/two bounded groups;644 unique runs/531 clauses/161 queue rows,342 W5 names/63 W6 groups/provider10. New files syntax/JSON checks pass. No production/shared build/real sends;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify(validation));
