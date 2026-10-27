import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const prior = 'reviews/automation-exact-remainder-20261025-0346.jsonl';
const rows = read(join(base, prior)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows.length, 38);
const current = read(join(base, 'clauses.jsonl')).trimEnd().split('\n').map(JSON.parse);
const defects = read(join(base, 'defects.jsonl')).trimEnd().split('\n').map(JSON.parse);
for (const id of ['W5-CR-13', 'W5-PL-04']) assert.equal(defects.find(row => row.id === id).status, 'INDEPENDENTLY_VERIFIED_BOUNDED_REPAIR');
const r65 = json(join(base, 'reviews/w4-r65-consumed-20261025.json'));
assert.equal(r65.receipts.length, 4);
const fallback = json(join(base, 'reviews/cron-optional-lock-shutdown-20261025.json'));
assert.equal(fallback.captures[1].run.counts.pass, 1);
const mappings = rows.map(row => {
  for (const requirement of row.exact_requirements) assert.equal(current.find(clause => clause.subrequirement_id === requirement.id).requirement, requirement.requirement);
  const old = JSON.stringify(row.preserved_remaining);
  const affected = /CR13|PL04/.test(old);
  return { parent_id: row.parent_id, exact_requirements: row.exact_requirements, prior_mapping: prior,
    historical_remaining_preserved: row.preserved_remaining,
    successors: affected ? [
      { report: 'reviews/w4-r65-consumed-20261025.md', status: r65.status,
        supersedes: 'Historical CR13 cleanup-red / PL04 acquisition-red pending wording only for unchanged1140 and4290 fixtures plus separate live-owner and lease controls.',
        limits: r65.scope },
      { report: 'reviews/cron-optional-lock-shutdown-20261025.md', status: fallback.status,
        scope: 'Executes omitted optional task-execution-lock shutdown fallback;running session retained,scheduled close drained,exact failure preserved. Author1/1 strict0,not independent full repair acceptance.' },
    ] : [],
    remaining: affected ? 'Physical provider/Gateway release,arbitrary cleanup failures,full assembly/shared PlanTodo authority,AO dead-owner/event-loss/durable entity query/receipt-retention-watermark policies,external profiles and all original requirement-specific residuals remain open. CR13/PL04 historical red wording is superseded only by exact R65 bounded review;no current containing closure promotion.' : row.preserved_remaining,
    behavior_runs_added: 0, whole_clause_pass: false, parent_acceptance: 0, local_exhaustion_proven: false };
});
const affected = mappings.filter(row => row.successors.length).map(row => row.parent_id);
assert.equal(affected.length, 6);
const report = 'reviews/automation-r65-successor-20261025.md';
let patch = '*** Begin Patch\n';
const add = (file, content) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, entry) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(entry)); };
assert.equal(read(join(base, 'runs.jsonl')).trimEnd().split('\n').length, 1093);
assert.equal(read(join(base, 'coordination-requests.jsonl')).trimEnd().split('\n').length, 534);
add(join(base, report.replace('.md', '.jsonl')), mappings.map(JSON.stringify).join('\n'));
add(join(base, report), '# W5 Automation R65 Bounded Successor\n\n38 parents/114 requirement texts still exactly correspond to current531-clause ledger.6 stale noncore CR13 descriptions now point to separately consumed R65 cleanup3/3,live-owner1/1,PL04 admission1/1 and lease1/1 receipts. Original rows/reports/reds remain historical. No new execution credit or combined independent total.\n\nNative exclusive task lock permits failed-terminal running session cleanup while excluding another live owner. New separate no-capability fallback1/1 strict0/1357 retains unproven running session and drains scheduled close;it is author-only characterization. PL04 three-acquisition fencing does not prove unrelated plugin full refresh/style freshness or physical resource disposal.\n\nPhysical release,arbitrary cleanup failure,full pre-factory/shared authority,durable query/event receipt/retention/watermarks,AO dead-owner/event-loss and external profile requirements remain open. Neither this mapping nor component independent repairs accept whole-current assembly or prove local exhaustion. Multiwriter expectedRevision requirement remains settled and original native process evidence retained without rerun.\n\nAffected parents: ' + affected.join(', ') + '.1093 run rows/535 coordination rows/73 raw defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false;parent acceptance0.\n');
append('coordination-requests.jsonl', { request_id: 'W5-AUTOMATION-R65-SUCCESSOR-20261025', report, status: 'EXACT_38_PARENT_R65_SUCCESSOR_CORRESPONDENCE', affected_parents: affected,
  behavior_runs_added: 0, whole_clause_pass: false, cross_chat_message_sent: false });
append('changes.jsonl', { id: 'W5-AUTOMATION-R65-SUCCESSOR-20261025', report, production: [], behavior_runs_added: 0, runs: 1093, coordination: 535, whole_clause_pass: false });
const priorReport = join(base, 'reviews/automation-exact-remainder-20261025-0346.md'), heading = read(priorReport).split('\n')[0];
replace(priorReport, heading, heading + '\n\n2026-10-25 bounded successor: reviews/automation-r65-successor-20261025.md records consumed R65 CR13/PL04 independent repairs and optional-lock fallback. Historical CR13 current-red/PL04 pending wording below is superseded only in that exact scope. Original residuals,whole_clause_pass=false and no local-exhaustion claim remain.');
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 Automation38-parent/114-text mapping retains original residuals;6 stale CR13 texts have exact R65 successor,no new execution or containing closure acceptance.1093 runs/535 queue/73 defects/531 subrequirements;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 3 * 1024 ** 2 }));
console.log(JSON.stringify({ parents: mappings.length, affected, runs: 1093, coordination: 535 }));
