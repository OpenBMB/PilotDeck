import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-preferred-lease-consumer-20261025-a';
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
assert.equal(rows('runs.jsonl').length, 946); assert.equal(rows('coordination-requests.jsonl').length, 434);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
const report = 'reviews/ao-preferred-lease-consumer-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_RUNTIME_PREFERRED_LEASE_INTERNAL_CHANNEL_CONSUMER', receipt, run, types,
  covered: 'Two parsed preferences through public createAlwaysOnRuntime/bind/start and original Scheduler/Fire with native stores. Own idle first/preferred leases plus foreign busy lease. Existing preferred-local and absent missing-local both admit one discovery with original generated parent/child/session/project,internal always-on/discovery channel and unattended mode. onTurnEvent forwards terminal only on that internal channel;all leases unchanged,one close,one native no_plan history/count1,lock gone after stop.2/2 strict0/1369.',
  remaining: '0705 already proves pure gate preferred/fallback selection and is reused,not rerun. Actual consumer observes no preferred user-session/channel delivery:Scheduler ignores evaluation.lease and Fire uses internal channel. No requirement invented that internal channel is wrong. Manual writes to Runtime registry,structural access to original Scheduler tick,and controlled Gateway terminal;no production heartbeat writer,real channel delivery,full Gateway timer flow or provider effect. Owner must supply channel wiring/delivery policy and exact peer environment. No new canonical defect or production edit.',
  whole_clause_pass: false, parent_acceptance: 0 };
const core = json(join(base, 'reviews/automation-core-current-20261025.json')).core;
const noncore = rows('reviews/automation-boundaries-successor-20261025.jsonl');
const clauses = rows('clauses.jsonl'), defects = rows('defects.jsonl');
assert.equal(core.length, 12); assert.equal(noncore.length, 26);
const additions = [
  { parents: ['cron/CALL', 'cron/ENTITY', 'cron/TYPES', 'cron/CONF'], reports: ['cron-persisted-mode-consumer-20261025', 'cron-unknown-state-marker-20261025', 'cron-unknown-schedule-cache-20261025'] },
  { parents: ['cron/PERSIST', 'cron/ENTITY', 'cron/PROJECTION', 'cron/UNI-02', 'cron/UNI-06'], reports: ['cron-partial-history-query-20261025'] },
  { parents: ['cron/LIFE', 'cron/UNI-03', 'cron/UNI-05', 'cron/UNI-07'], reports: ['cron-manager-process-cas-20261025', 'cron-writer-current-requirement-20261025'] },
  { parents: ['always-on/CALL', 'always-on/LIFE', 'always-on/CONF', 'always-on/UNI-07'], reports: ['ao-clock-project-gates-20261025', 'ao-postevaluation-cycle-window-20261025', 'ao-runtime-late-busy-20261025'] },
  { parents: ['always-on/CALL', 'always-on/CONF', 'always-on/UNI-04'], reports: ['ao-activity-binding-20261025', 'ao-preferred-lease-consumer-20261025'] },
  { parents: ['always-on/PERSIST', 'always-on/LIFE', 'always-on/UNI-03'], reports: ['w4-ao31-ao32-consumed-20261025', 'ao-noop-clear-disk-20261025', 'ao-state-partial-public-start-20261025'] },
];
const audit = [...core, ...noncore].map(item => {
  assert.equal(item.exact_requirements.length, 3);
  for (const exact of item.exact_requirements) {
    const current = clauses.find(row => row.subrequirement_id === exact.id); assert.ok(current, exact.id);
    assert.equal(current.requirement, exact.requirement, exact.id);
  }
  const supplemental_reports = additions.filter(addition => addition.parents.includes(item.parent_id))
    .flatMap(addition => addition.reports.map(name => 'reviews/' + name + '.md'));
  const current_recent_repairs = (item.recent_repairs ?? []).map(repair => {
    const defect = defects.find(row => row.id === repair.id); assert.ok(defect, repair.id);
    return { id: repair.id, current_status: defect.status, historical_mapping_status: repair.status };
  });
  return { parent_id: item.parent_id, exact_requirements: item.exact_requirements,
    original_mapping: item.prior_mapping ?? item.original_mapping,
    prior_evidence: item.successor_evidence ?? item.evidence, supplemental_reports,
    current_recent_repairs, preserved_remaining: item.remaining ?? item.remaining_owner_contracts,
    historical_other_original_residuals_preserved: true, whole_clause_pass: false,
    disposition: 'EXACT_REQUIREMENT_TEXT_MATCH_AND_BOUNDED_EVIDENCE_RECONCILIATION_NOT_PARENT_ACCEPTANCE' };
});
assert.equal(new Set(audit.map(row => row.parent_id)).size, 38);
assert.equal(audit.reduce((sum, row) => sum + row.exact_requirements.length, 0), 114);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Preferred Lease Runtime Consumer\n\n${result.covered}\n\n${result.remaining}\n\nReceipt:${receipt}.\n\n947 runs/435 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;whole_clause_pass=false;goal ACTIVE.\n`);
for (const row of audit) for (const name of [...row.prior_evidence, ...row.supplemental_reports])
  assert.ok(name === report || existsSync(join(base, name)), name);
add(join(base, 'reviews/automation-exact-remainder-20261025-0346.jsonl'), audit.map(row => JSON.stringify(row)).join('\n'));
add(join(base, 'reviews/automation-exact-remainder-20261025-0346.md'), `# W5 Automation Exact Remainder Successor\n\n38 Cron/Always-On parents and114 exact requirement texts match current531-clause ledger.12 core plus26 noncore mappings are reconciled with current defect statuses and named supplemental evidence. This is text/evidence correspondence,not new behavior execution,whole-parent acceptance or all177-parent local exhaustion. Historical remaining text and original67/1096 stay intact.\n\nMultiwriter requirement is settled. R57/R58/R59 and public started Manager CAS retain one-host upgraded-writer winner/conflict evidence;no topology question remains. Unknown status/outcome/schedule/cache/mode and informational marker branches have individual native/public evidence;future compatibility policy remains owner work.\n\nAO31/AO32 R61 acceptance is bounded. Actual Runtime/Fire now confirms late busy after locked cycle lookup can still submit;owner must define admission linearization and allowed state writers. Direct outside-lock native budget mutation is a separate controlled case,not normal second-Scheduler proof. Preferred lease gate selection already exists;new consumer2/2 shows internal discovery submit/event route and no preferred external delivery. Channel heartbeat/delivery assembly remains open.\n\nCron acknowledged history after damaged prefix and AO acknowledged partial events are already reproduced at public query/control boundaries. They require durable receipt/framing/recovery/gap decisions;repeating their characterizations cannot supply those contracts. Dead-owner AO lock refusal and dispose_failed physical-release distinctions already have independent bounded evidence. Durable domain query sources,retention/watermarks,full pre-factory graph/shared PlanTodo authority,AO30 ack/pointer/archive/queue policies,CR13 current cleanup red and PL04 original acquisition red still require owner work or separately authorized repair. Provider2540/2570 independent review remains separate;W5 cannot self-sign. Constrained Linux exact executable/rootfs/config and real peers remain environment dependencies;Windows USER_EXCLUDED_NOT_TESTED.\n\nSDK normal multi-endpoint disposal3/3 and native Gateway active-tool reload1/1 are separate independent frozen reviews. The latter has5 current dependency deltas excluded;neither accepts full SDK/Gateway closure. No production/other-owner edit,subagent,cross-chat send,provider resend,build/install or external effect.947 runs/435 queue/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false. Other139 assigned parents are outside this38-parent successor and remain subject to exact audit.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-PREFERRED-LEASE-CONSUMER-AND-EXACT-AUDIT-20261025', report, receipt,
  status: result.status, exact_audit: 'reviews/automation-exact-remainder-20261025-0346.jsonl', audited_parents: 38,
  audited_exact_texts: 114, local_exhaustion_proven: false, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!['always-on/CALL/BEHAVIOR', 'always-on/CONF/BEHAVIOR', 'always-on/UNI-04/BOUNDARY'].includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_preferred_lease_consumer_20261025, undefined); links++;
  row.ao_preferred_lease_consumer_20261025 = { report, receipt, status: result.status, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO preferred lease actual Runtime consumer2/2 strict0:internal discovery submit/event channel,no external delivery;38 automation parents/114 exact texts reconciled,current R60/R61 dispositions retained.947 runs/435 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
