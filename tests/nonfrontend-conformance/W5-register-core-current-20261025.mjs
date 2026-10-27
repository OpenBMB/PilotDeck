import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = path => readFileSync(path, 'utf8');
const rows = path => read(path).trimEnd().split('\n').map(JSON.parse);
const clauses = rows(join(base, 'clauses.jsonl'));
const byId = new Map(clauses.map(row => [row.subrequirement_id, row]));
const old = JSON.parse(read(join(base, 'reviews/automation-core-successor-20261024.json')));
const defects = new Map(rows(join(base, 'defects.jsonl')).map(row => [row.id, row]));
const repairs = ['cron-capacity-repair-20261025', 'command-owner-repair-20261025',
  'stable-owner-repair-20261024', 'ao-plan-service-repair-20261024'];
const repairReports = repairs.map(name => ({ path: 'reviews/' + name + '.json', data: JSON.parse(read(join(base, 'reviews/' + name + '.json'))) }));
const repaired = ['W5-CR-19', 'W5-CR-20', 'W5-CR-21', 'W5-CR-22', 'W5-CR-23', 'W5-CR-24',
  'W5-AO-25', 'W5-AO-26', 'W5-AO-27', 'W5-AO-28', 'W5-AO-29'];
for (const id of repaired) assert.ok(defects.has(id), id);
assert.equal(defects.get('W5-CR-13').status, 'CURRENT_AUTHOR_COUNTEREXAMPLE_REOPENED_CLEANUP_BRANCH');
const report = 'reviews/automation-core-current-20261025.md';
const structured = 'reviews/automation-core-current-20261025.json';
const core = old.core.map(row => {
  for (const requirement of row.exact_requirements) assert.equal(byId.get(requirement.id)?.requirement, requirement.requirement);
  const cron = row.parent_id.startsWith('cron/');
  const evidence = cron ? ['reviews/cron-capacity-repair-20261025.md', 'reviews/command-owner-repair-20261025.md',
    'reviews/stable-owner-repair-20261024.md', 'reviews/cron-global-partial-query-20261025.md', 'reviews/cron-stop-failure-current-20261025.md']
    : ['reviews/command-owner-repair-20261025.md', 'reviews/ao-plan-service-repair-20261024.md',
      'reviews/stable-owner-repair-20261024.md', 'reviews/ao-migration-input-20261025.md', 'reviews/ao-public-partial-event-20261025.md'];
  for (const file of evidence) assert.ok(existsSync(join(base, file)), file);
  return { parent_id: row.parent_id, exact_requirements: row.exact_requirements,
    prior_mapping: 'reviews/automation-core-successor-20261024.json#' + row.parent_id,
    historical_group_ids_preserved: row.historical_group_ids_preserved,
    successor_evidence: evidence,
    recent_repairs: repaired.filter(id => id.startsWith(cron ? 'W5-CR-' : 'W5-AO-')).map(id => ({ id,
      status: 'AUTHOR_FIXED_PENDING_W4_EXACT_REVIEW', whole_dependency_closure_accepted: false })),
    current_counterexamples: cron ? [{ id: 'W5-CR-13', status: 'CURRENT_AUTHOR_COUNTEREXAMPLE_REOPENED_CLEANUP_BRANCH',
      report: 'reviews/cron-stop-failure-current-20261025.md' }]
      : [{ id: 'W5-AO-30', status: 'CONTRACT_PENDING', report: 'reviews/ao-plan-settlement-20261024.md' }],
    remaining_owner_contracts: row.remaining_owner_contracts,
    scope: cron ? 'Same-host native writer R57/R58/R59 bounded delivery retained. Query-input/partial refusal and command/capacity repair receipts are separate. CR13 current cleanup red is not historical R30 green.'
      : 'Same-process AO queue repair and valid-status migration owner R59 are distinct from cross-process ownership. Public partial native event receipt/read gap is now directly observed. Statusless legacy compatibility remains owner decision.',
    historical_other_original_residuals_preserved: true, whole_clause_pass: false };
});
assert.equal(core.length, 12);
assert.equal(core.flatMap(row => row.exact_requirements).length, 36);
const data = { status: 'CURRENT_12_PARENT_36_TEXT_RECONCILIATION_NOT_COMPLETION', core,
  repair_reports: repairReports.map(row => row.path), production_writes: 0, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(path, before, after) { patch += '*** Update File: ' + path + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
function add(file, value) { const path = join(base, file); assert.equal(existsSync(path), false); patch += '*** Add File: ' + path + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(structured, JSON.stringify(data, null, 2));
add(report, `# Automation Core Current Disposition

12 core parents/36 exact requirement texts reconciled with current clause ledger. This complements26 noncore parents/78 texts in automation-boundaries-successor-20261025. It updates status references,adds no behavior run and does not accept any whole clause or declare local exhaustion.

CR19–24 andAO25–29 are11 recent author-fixed repairs awaiting exact W4 review;their old first reds and repair before-controls remain. Source/current CR13 cleanup0/2 is reopened separately;historical d3/3 and R30 bounded acceptance remain historical. R57/R58/R59 native writer delivery is already independently bounded,not generically pending. User explicitly requires cross-process expectedRevision protection;no single-writer assumption is substituted.

New global partial query2/2 rejects second-project task/history Error/undefined without partial success or third-project reads. AO migration input2/2 corrects the old statusless fixture attribution without deciding statusless compatibility or claiming startup migration. Public partial event final-d1/1 demonstrates successful public apply,acknowledged completion bytes unreadable after damaged prefix,and live memory/process_local confirmed without native event gap. TUI/DESK source reuse remains exact selected-region evidence,not new execution or full-file acceptance.

Original remaining owner/environment obligations retained per parent:durable shared automation sources/retention/watermarks,native event acknowledgement/gap policy,AO dead-owner recovery,physical provider/OS resource profiles,full pre-factory assembly graph and optional native task-lock declaration. AO30 missing-linked-plan acknowledgement remains contract pending. Same-host Cron CAS does not prove cross-host/networkFS,old-writer,power-loss or all multi-file atomicity. All older original residuals retained independently;the small current-counterexample field is not a replacement defect inventory.

853 runs/356 coordination rows/71 raw defect rows/531 clauses;original67 findings/1096 accounting unchanged. No production,W6,cross-chat writes,subagents or external action. Windows USER_EXCLUDED_NOT_TESTED. Goal ACTIVE;whole_clause_pass=false.
`);
const clausePath = join(base, 'clauses.jsonl');
for (const line of read(clausePath).trimEnd().split('\n')) {
  const row = JSON.parse(line), parent = row.subrequirement_id.split('/').slice(0, 2).join('/');
  let changed = false;
  if (core.some(item => item.parent_id === parent)) {
    row.automation_core_current_20261025 = { report, exact_mapping: structured + '#' + parent, whole_clause_pass: false };
    changed = true;
  }
  if (row.subrequirement_id === 'always-on/PERSIST/BEHAVIOR') {
    row.migration_input_discriminator_20261025 = { report: 'reviews/ao-migration-input-20261025.md',
      receipt: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-migration-input-20261025/receipt.json', whole_clause_pass: false };
    row.public_native_event_gap_20261025 = { report: 'reviews/ao-public-partial-event-20261025.md',
      receipt: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-public-partial-event-20261025-d/receipt.json', whole_clause_pass: false };
  }
  if (row.subrequirement_id === 'always-on/ENTITY/BEHAVIOR') {
    row.public_native_event_gap_20261025 = { report: 'reviews/ao-public-partial-event-20261025.md',
      receipt: '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/ao-public-partial-event-20261025-d/receipt.json', whole_clause_pass: false };
  }
  if (changed) replace(clausePath, line, JSON.stringify(row));
}
const queue = join(base, 'coordination-requests.jsonl'), last = read(queue).trimEnd().split('\n').at(-1);
assert.equal(rows(queue).length, 355);
replace(queue, last, last + '\n' + JSON.stringify({ request_id: 'W5-AUTOMATION-CORE-CURRENT-20261025', report,
  status: data.status, whole_clause_pass: false }));
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  replace(path, first, '2026-10-25 core disposition checkpoint:12 parents/36 exact texts reconciled after26 noncore/78;11 recent author repairs pending exact W4,CR13 current0/2 reopened,historical d/R30 retained,R57/R58/R59 bounded writer delivery preserved. AO migration2/2 and public partial event1/1 final-d registered;TUI original3 reused with whole-source delta separate.853 runs/356 queue/71 raw defects/531 clauses;original67/1096;no new behavior/production/W6/cross-chat writes in reconciliation;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 ** 2 }));
