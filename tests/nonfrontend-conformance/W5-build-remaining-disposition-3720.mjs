import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const root = join(cwd, 'docs/plan/nonfrontend-conformance'), base = join(root, 'W5/remediation');
const space = statfsSync(cwd); assert.ok(space.bavail * space.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'), jsonl = f => read(f).trimEnd().split('\n').map(JSON.parse);
const scope = JSON.parse(read(join(root, 'remediation/W5-scope.json'))), clauses = jsonl(join(base, 'clauses.jsonl'));
const matrix = jsonl(join(root, 'acceptance-matrix.jsonl')), defects = jsonl(join(root, 'consolidated/defects.jsonl'));
assert.equal(matrix.length, 1096); assert.equal(defects.length, 67); assert.equal(scope.clause_ids.length, 177); assert.equal(clauses.length, 531);
assert.equal(defects.filter(r => r.origin_wave === 'W5').length, 5);
const runs = jsonl(join(base, 'runs.jsonl')); assert.equal(runs.length, 642); assert.equal(new Set(runs.map(r => r.run_id)).size, 642);
const groups = [
  { id: 'LOCAL-CLAUSE-RECONCILIATION', category: 'LOCAL_ACTION', action: 'Read the exact three requirements against located named assertions and latest source reviews; distinguish each still-missing field/branch from superseded historical remaining text. This index is not a whole-clause proof or a claim that local work is exhausted.' },
  { id: 'AUTOMATION-FLUSH-ONLY', category: 'LOCAL_ACTION', action: 'R47 independently identified that3590 makes emit and flush fail together. Check existing native producer evidence,then minimally discriminate successful downstream emit followed by held/refused flush,query completeness and immutable domain receipts.', evidence: ['W4/remediation/reviews/W5/native-boundaries-review-2116.md', 'W5/remediation/reviews/native-observer-refusal-3610.md'] },
  { id: 'DURABLE-AUTOMATION-QUERY', category: 'PROTOCOL_AND_OWNER_PREREQUISITE', action: 'Native Cron/AO stores are not default durable entity-query sources. Domain/query owners must declare source coverage,retention and cross-source watermarks;live cursor evidence3380/3440/3570 already exists and must not be labelled absent.', evidence: ['W5/remediation/reviews/automation-query-source-map-3580.md'] },
  { id: 'NATIVE-EVENT-LOSS', category: 'PROTOCOL_AND_OWNER_PREREQUISITE', action: '3620/R47 proves apply_started loss despite drain settlement. Decide required commit fact versus advisory observation and bind refused append to declared receipt/gap semantics. Green characterization does not close persistence.', evidence: ['W4/remediation/reviews/W5/native-boundaries-review-2116.md', 'W5/remediation/reviews/fallback-event-refusal-3630.md'] },
  { id: 'CRON-WRITER-TOPOLOGY', category: 'PROTOCOL_PENDING', action: '3550 real independent processes both commit revision0 to1 with overwrite;1350 same-process path queue is bounded. User topology decision remains pending. Do not assume single writer,exclude this obligation or implement locks.', evidence: ['W5/remediation/reviews/cron-writer-contract-3580.md'] },
  { id: 'AO-DEAD-OWNER-LOCK', category: 'PROTOCOL_PENDING', action: '3700 proves startup succeeds and repeated native ticks remain lock_busy for the original dead-owner residual lock. Owner must define recovery policy;no automatic cleanup/replay acceptance. Independent characterization review requested3710.', evidence: ['W5/remediation/reviews/ao-residual-lock-3710.md'] },
  { id: 'PHYSICAL-RELEASE', category: 'OWNER_PREREQUISITE', action: '3500/3680/R46/R47 distinguish dispose_failed fencing and domain deletion from actual descriptor release. Provider-specific failure and caller diagnostics need owner disposition;settled drain is not release success.', evidence: ['W4/remediation/reviews/W5/native-boundaries-review-2116.md', 'W5/remediation/reviews/cron-delete-close-3690.md'] },
  { id: 'FULL-ASSEMBLY-GRAPH', category: 'CROSS_OWNER_PREREQUISITE', action: 'Reuse1830/1930/3270/3420 and bounded six-Cron-method repair3490/R46. Full graph/capability validation before factories remains W1 authority;do not generalize domain structural records.', evidence: ['W5/remediation/reviews/task-goal-manifest-1830.md', 'W5/remediation/reviews/plan-workflow-manifest-1930.md', 'W5/remediation/reviews/automation-manifest-source-3270.md'] },
  { id: 'PLAN-TODO-SHARED-CONTRACT', category: 'CROSS_OWNER_PREREQUISITE', action: 'MC02 type authority in tool/protocol/types and actual sidecar ACK-loss/teardown belong to shared W3/W4 owners. Native receipt/refresh and PT01 bounded repair evidence do not prove that shared contract.', evidence: ['W5/remediation/reviews/plan-workflow-source-1950.md'] },
  { id: 'WORKFLOW-MANIFEST-SURFACE', category: 'LOCAL_SOURCE_RECONCILIATION_THEN_OWNER', action: '1930 proves four declared methods,not complete pause/resume surface. Compare exact current public and declared controls before requesting metadata disposition;do not invent direct Module/Gateway/ACP methods.', evidence: ['W5/remediation/reviews/plan-workflow-manifest-1930.md'] },
  { id: 'LINUX-CONSTRAINED-TASK', category: 'ENVIRONMENT_PREREQUISITE', action: 'Request W5-2510-LINUX-TASK-SANDBOX-PROFILE requires exact approved executable/rootfs/config/delegated cgroup. Prior Linux native2450/2480/2620 and provider2540/2570 are executed evidence,not generic permission blockers. No install/shared change.' },
  { id: 'TASK-PROVIDER-DUAL-FAILURE', category: 'CROSS_OWNER_PREREQUISITE', action: '2650 original provider dual-failure awaits W3 repair/W2 independent disposition.2720 W4 consumer acceptance is separate;no provider resend.' },
  { id: 'EXTERNAL-PROFILES', category: 'ENVIRONMENT_OR_PEER_EVIDENCE', action: 'Real channels/accounts/installed remote helper correctness require their exact environment and peer owner. No real channel send. Native/local wire evidence does not certify external delivery.' },
  { id: 'PROVIDER-INDEPENDENT-REVIEW', category: 'INDEPENDENT_REVIEW_PENDING', action: 'Reuse frozen2540 Cron and2570 AO provider author candidates for separate independent review;do not self-sign or resend.' },
  { id: 'SUPPORT-SEMANTICS', category: 'LOCAL_SEMANTIC_RECONCILIATION', action: 'Reuse W4 R14/review0433 bounded E04/E05 documentation correction without recounting162/53/109.28 active configs and2 loaded markdown retain semantic duties;execution-N/A does not waive them.', evidence: ['W4/remediation/reviews/W5/review-0433.md'] },
  { id: 'TASK-A2A-APPLICABILITY', category: 'LOCAL_SCOPE_RECONCILIATION', action: 'BackgroundTaskPort executes shell processes rather than agent message delivery. State that precise scope and preserve Gateway/subagent A2A peer duties;neither blanket A2A PASS nor blanket N/A follows.' },
  { id: 'WINDOWS', category: 'USER_EXCLUDED_NOT_TESTED', action: 'Windows is excluded by user and untested;never PASS or N/A.' },
  { id: 'FRONTEND', category: 'USER_EXCLUDED', action: 'Frontend branches are outside this nonfrontend continuation;no frontend acceptance.' },
];
for (const g of groups) for (const p of g.evidence ?? []) assert.ok(existsSync(join(root, p)), p);
function residuals(module, clause) {
  const ids = ['LOCAL-CLAUSE-RECONCILIATION', 'WINDOWS', 'FRONTEND'];
  if (['MAN', 'UNI-04'].includes(clause)) ids.push('FULL-ASSEMBLY-GRAPH');
  if (['ENTITY', 'PROJECTION', 'UNI-02', 'UNI-06', 'UNI-08'].includes(clause) && ['cron', 'always-on'].includes(module)) ids.push('DURABLE-AUTOMATION-QUERY');
  if (['LIFE', 'UNI-07', 'UNI-08', 'CODE'].includes(clause) && ['cron', 'always-on', 'task', 'plugins'].includes(module)) ids.push('PHYSICAL-RELEASE');
  if (module === 'cron' && ['ENTITY', 'PERSIST', 'UNI-03', 'UNI-07'].includes(clause)) ids.push('CRON-WRITER-TOPOLOGY');
  if (module === 'always-on' && ['LIFE', 'PERSIST', 'UNI-07'].includes(clause)) ids.push('AO-DEAD-OWNER-LOCK');
  if (module === 'always-on' && ['PERSIST', 'PROJECTION', 'UNI-03', 'UNI-06'].includes(clause)) ids.push('NATIVE-EVENT-LOSS');
  if (['cron', 'always-on'].includes(module) && ['PROJECTION', 'UNI-06', 'UNI-08'].includes(clause)) ids.push('AUTOMATION-FLUSH-ONLY');
  if (module === 'task' && ['CALL', 'LIFE', 'CONF', 'RUNTIME', 'UNI-07'].includes(clause)) ids.push('LINUX-CONSTRAINED-TASK', 'TASK-PROVIDER-DUAL-FAILURE');
  if (module === 'task' && clause === 'A2A') ids.push('TASK-A2A-APPLICABILITY');
  if (module === 'plan-todo' && ['TYPES', 'CALL', 'LIFE', 'RUNTIME', 'UNI-04'].includes(clause)) ids.push('PLAN-TODO-SHARED-CONTRACT');
  if (module === 'workflow' && ['MAN', 'CALL', 'TYPES', 'UNI-04'].includes(clause)) ids.push('WORKFLOW-MANIFEST-SURFACE');
  if (['EXT', 'TYPES', 'A2A'].includes(clause)) ids.push('EXTERNAL-PROFILES');
  if (['cron', 'always-on'].includes(module) && clause === 'EXT') ids.push('PROVIDER-INDEPENDENT-REVIEW');
  if (module === 'support-product') ids.push('SUPPORT-SEMANTICS');
  return [...new Set(ids)];
}
function evidenceIndex(row) {
  const found = new Map();
  function walk(v, pointer) {
    if (!v || typeof v !== 'object') return;
    if (!Array.isArray(v) && (v.run_id || v.assertions || v.test_name || v.named_test) && (v.artifact || v.log)) {
      const artifact = v.artifact ?? v.log;
      const names = [...new Set([...(Array.isArray(v.assertions) ? v.assertions : []), v.test_name, v.named_test].filter(x => typeof x === 'string'))];
      const present = typeof artifact === 'string' && existsSync(artifact);
      const log = present ? read(artifact) : '';
      const entry = { clause_pointer: pointer, run_id: v.run_id, artifact, artifact_exists: present,
        names: names.map(name => ({ name, exact_text_located: log.includes(name) })), covered: v.covered ?? v.assertion_scope,
        remaining: v.remaining, limit: v.claim_limit ?? v.source_limit ?? v.profile,
        interpretation: 'Located evidence reference only;not a new run,current closure check or full requirement acceptance.' };
      found.set(JSON.stringify([entry.run_id, artifact, names]), entry);
    }
    for (const [key, value] of Object.entries(v)) walk(value, pointer + '/' + key);
  }
  walk(row, row.subrequirement_id); return [...found.values()];
}
const dispositions = scope.clause_ids.map(id => {
  const parts = clauses.filter(c => c.clause_id === id); assert.equal(parts.length, 3, id);
  const global = matrix.find(r => r.id === id); assert.ok(global, id);
  const [module, clause] = id.split('/');
  return { id: 'W5-3720-' + id, parent_id: id, global_status_preserved: global.status, required_inventory: global.required_inventory,
    subrequirements: parts.map(r => ({ id: r.subrequirement_id, requirement: r.requirement, original_classification: r.classification,
      source_mapping: r.source_mapping, existing_evidence: evidenceIndex(r), historical_remaining_preserved: r.remaining,
      full_requirement_matching: 'PENDING_EXACT_RECONCILIATION', whole_clause_pass: false })),
    residual_group_ids: residuals(module, clause), disposition: 'BOUNDED_EVIDENCE_INDEX_AND_EXPLICIT_RESIDUALS_NOT_ACCEPTANCE',
    original_reds_preserved: true, current_whole_dependency_closure_accepted: false, whole_clause_pass: false };
});
assert.equal(dispositions.reduce((n, r) => n + r.subrequirements.length, 0), 531);
const ownFindings = defects.filter(r => r.origin_wave === 'W5').map(r => ({ id: r.id, original_status_preserved: r.status,
  bounded_disposition: ['W5-AO-01', 'W5-PL-01'].includes(r.id) ? 'Original bounded repair plus corrective R01/R02 independent evidence retained;not full domain closure' : 'Initial W4 independent ACCEPT_BOUNDED_FIX;not full domain closure',
  source: ['W4/remediation/reviews/W5/review.md', 'W4/remediation/reviews/W5/corrective-0233.md', 'W4/remediation/reviews/W5/review-0433.md'] }));
const summary = { id: 'W5-3720-REMAINING-DISPOSITION', global_original_parents: matrix.length, global_original_findings: defects.length,
  w5_assigned_parents: dispositions.length, w5_subrequirements: 531, w5_original_findings: ownFindings, other_original_findings: 62,
  scope_limit: 'W5 cannot accept other62 findings or all1096 parents.Original global statuses remain unchanged.No E04/E05 accounting rerun.',
  groups, local_exhaustion_proven: false, next_priority: ['Reconcile exact full requirement against existing names/source first', 'AUTOMATION-FLUSH-ONLY', 'WORKFLOW-MANIFEST-SURFACE', 'SUPPORT-SEMANTICS'],
  goal_complete: false, whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
add(join(base, 'reviews/remaining-disposition-3720.jsonl'), dispositions.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/remaining-disposition-summary-3720.json'), JSON.stringify(summary, null, 2));
add(join(base, 'reviews/remaining-disposition-3720.md'), `# W5 Remaining Disposition3720

Original global authority remains1096 parents/67 findings. W5 assigned177 parents(176 domain plus support-product/CODE),531 exact subrequirements,5 original findings. The other62 original findings are outside W5 closure authority. This report adds no parent PASS and does not rewrite original reds/global statuses or recalculate E04/E05 accounting.

remaining-disposition-3720.jsonl contains one explicit row per assigned parent and all three exact requirement texts,source mappings,located existing evidence names/logs with limits,original remaining prose and concrete residual-group IDs. Presence/text location is an evidence index,not proof that an assertion satisfies the entire requirement. Every parent still requires exact matching before full acceptance;local exhaustion is not established. The summary JSON defines each residual group's next action and peer/environment boundary.

Current evidence supersedes specific stale wording:live cursor/anchored pages exist(3380/3440/3570);six Cron declaration additions and stop-drain repairs have R46 bounded acceptance;3570/3590/3600/3620/3680 have R47 independent evidence. Original five findings retain their initial bounded repairs/corrective reviews,so old OPEN/PENDING fields are historical,not rerun requests. Neither repaired assertions nor R47 characterizations establish full module closure.

Priority local work is evidence matching,then R47's explicit flush-only discriminator if no prior native producer assertion exists. Workflow's four-method structural declaration needs exact public-surface reconciliation. Support config/loaded-markdown semantics retain duties despite execution exclusions;reuse existing R14 accounting receipts. Do not create new scenarios solely to increase green totals.

Concrete external dependencies remain Cron writer topology;declared durable Cron/AO query source/retention/watermarks;native event-loss receipt/gap semantics;AO dead-owner-lock recovery policy;failed physical release diagnostics;full pre-factory graph authority;PlanTodo shared type/sidecar boundaries;constrained Linux executable/rootfs/config;task provider dual-failure repair;separate frozen provider review;real channel/helper peers. These are scoped to the exact parents in the JSONL,not one universal blocker. Windows USER_EXCLUDED_NOT_TESTED,frontend excluded. Goal ACTIVE.
`);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ parents: dispositions.length, subrequirements: 531, groups: groups.length, named_evidence_references: dispositions.flatMap(r => r.subrequirements.flatMap(s => s.existing_evidence)).length, local_exhaustion_proven: false }));
