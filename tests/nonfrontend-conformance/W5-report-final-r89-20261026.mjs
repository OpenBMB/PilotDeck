import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const repo = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const art = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = `${art}/W5/remediation/w5-final-r89-independent-20261026-b`;
const final = '1da8cda11b68819599d3a936886d3c6670c1dbbf';
const b = 'efbbc16a89e8538d08b10c474fba1ed7f3cc3757';
const docs = `${repo}/docs/plan/nonfrontend-conformance/W5/remediation`;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const git = args => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 8 * 1024 ** 2 }).trim();
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const receipt = read(`${root}/receipt.json`), old = read(`${docs}/reviews/final-successor-entity-owner-checklist-20261026.json`);
assert.equal(receipt.finalCandidate, final); assert.equal(receipt.allExpectedOutcomes, true);
assert.equal(receipt.results.length, 14); assert.equal(receipt.results.reduce((n, row) => n + row.counts.pass, 0), 21);
const types = JSON.parse(fs.readFileSync(`${root}/types/stdout.log`, 'utf8').trim());
assert.equal(types.diagnostics, 0); assert.equal(receipt.before.verifiedFiles, receipt.after.verifiedFiles);
const matrix = read(`${art}/W6/remediation/b-coverage-matrix-20261026-r2/matrix.json`);
const rows = matrix.rows.map(row => {
  const allocation = old.find(item => item.id === row.id); assert.ok(allocation);
  const source = git(['show', `${final}:${row.path}`]);
  const lines = source.split('\n'), index = lines.findIndex(line => line.includes(row.symbol)); assert.ok(index >= 0, row.id);
  return { ...allocation, candidateCommit: final, originalPort: row.port, originalCommitConfirmation: row.confirmation,
    sourceAnchor: { path: row.path, line: index + 1, symbol: row.symbol, excerpt: lines.slice(Math.max(0, index - 1), index + 5).join('\n') },
    authoritySourceEqualB: git(['rev-parse', `${final}:${row.path}`]) === git(['rev-parse', `${b}:${row.path}`]),
    noSecondImplementationGate: {
      owner: row.owner, port: row.port, confirmation: row.confirmation,
      ruleTransitionPersistenceRetryCleanup: 'Original domain owner remains the review target. Graph membership and observation are not business commit or retry authority.',
      disposition: 'SOURCE_ROUTE_BOUND_HISTORICAL_EFFECT_EVIDENCE_RETAINED_NOT_ALL_DOMAIN_EXECUTED',
      executableRemaining: row.remaining,
      exactFinalBusinessDomainAcceptance: false,
    },
    finalSuccessorStatus: 'BOUNDED_ASSEMBLY_REVIEW_PASSED_DOMAIN_ASSERTIONS_REMAIN_SEPARATE',
    requestedNext: `Original ${allocation.reviewOwner} owner resolves the named remaining assertion using original Port/receipt; no replacement implementation in a consumer.` };
});
assert.equal(rows.length, 35);
rows.find(row => row.id === 'cron-task').noSecondImplementationGate = {
  ...rows.find(row => row.id === 'cron-task').noSecondImplementationGate,
  humanRequirement: 'Multiple independent Gateway/process writers sharing pilotHome/project; expectedRevision fences across processes.',
  implementationRoute: 'CronRuntime.updateTaskInternal -> CronTaskStore.updateTask -> mutateTaskFile -> withCronStoreLock -> withStoreWriteLock BEGIN IMMEDIATE; compare current revision inside locked read-modify-write callback.',
  historicalIndependentReceipts: `${docs}/reviews/w4-cron-writer-reviews-consumed-20261025.json`,
  publicProcessEvidence: `${docs}/reviews/cron-public-process-evidence-scope-20261025.md`,
  limits: 'R57/R58/R59 upgraded same-host/local-FS scope reused. Public two-Gateway CAS is author evidence. No 3550 rerun, single-writer waiver or current full-tree acceptance.',
};
const gates = matrix.gates.map((gate, index) => ({ ...gate,
  exactFinalCandidate: final,
  independentFinalAssemblyDisposition: [0, 2].includes(index) ? 'PASS_BOUNDED_ENUMERATED_LOCAL_ASSEMBLY' : 'ORIGINAL_SCOPE_RETAINED_NO_NEW_EFFECT_ACCEPTANCE',
  finalReceipt: [0, 2].includes(index) ? `${root}/receipt.json` : null,
  noSecondImplementation: 'Original owners retain rules, state transitions, persistence, retry and cleanup; adapters, ownership edges and read projections do not replace those owners.',
  remaining: index === 0 ? 'Finite actual Gateway/project/world/tool/session/storage/shared and per-session native MCP inventory passes; all domain/optional resources and physical effects not certified.'
    : index === 2 ? 'Exact storage/Handle/Session/MCP producer identity and mutation/cycle/lifecycle controls pass; PlanTodo/Goal business commits retain their separate exact historical/source dispositions.' : gate.remaining,
}));
save(`${docs}/reviews/final-r89-entity-authority-matrix-20261026.json`, { candidateCommit: final, rows, gates,
  noSecondImplementationRequired: true, originalEntityRows: 35, originalAssemblyGates: 8,
  globalCounts: '67/1096 unchanged', parentAcceptance: 0, wholeClausePass: false, fullGraphAccepted: false });
const sourceAudit = [
  ['src/cli/ProjectSessionFactory.ts', 'getModuleAssemblySnapshots', 'Retains original storage/Handle snapshots; getter retires association only after original disposed state, never releases a resource. Original prepare/resume/create/rollback and SOP selected router remain business/lifecycle paths.'],
  ['src/cli/ProjectSessionRuntimeBundle.ts', 'getModuleAssemblySnapshot', 'Combines original composition/MCP/storage bindings. PlanTodo and Goal are still created through SessionPlanTodoBundle and SessionGoalBundle with selected transcript/projection; original resource lease owns rollback.'],
  ['src/cli/SessionMcpRuntimeBundle.ts', 'getModuleAssemblySnapshot', 'Retains original runtime and bridge executable definitions. Existing registry/lease startup, capacity, rollback and stop remain selected authority; getter only reads associations.'],
  ['src/agent/session/AgentSessionRuntimeBundle.ts', 'getModuleAssemblySnapshot', 'Retains selected storage assembly; retirement follows original disposer/rollback success, failure leaves original snapshots retained.'],
  ['src/cli/ProjectRuntimeRegistry.ts', 'getModuleAssemblySnapshot', 'Combines original active/retained project and session associations. Parent relation uses original resources bundle record; no copied domain store/state machine.'],
  ['src/cli/ProjectRuntimeResourcesBundle.ts', 'getModuleAssemblySnapshot', 'Selects original supplied producer records and dynamic shared generations; host records cover missing producer metadata, not a second provider/disposer.'],
  ['src/session/storage/ProjectSessionStorage.ts', 'getModuleAssemblySnapshot', 'Publishes original projectionRegistry/persistenceBinding object records; original persistence/event/writer/checkpoint operations retain authority.'],
  ['src/mcp/runtime/McpRuntime.ts', 'retainToolDefinitions', 'Retains native clients and actual executable bridge objects. Existing callTool/client route owns execution; stop waits original clients and clears metadata only after success.'],
  ['src/mcp/runtime/ProjectMcpRuntimeProvider.ts', 'retainToolDefinitions', 'Publishes actual shared entries and selected runtime before startup; original start/lease/stop path controls effect and failure. No new tool execution or alternate retry implementation.'],
  ['src/agent/scope/AgentHandle.ts', 'Object.freeze([Object.freeze', 'Only final generation-qualified record freeze differs from G; original admission/drain/cached disposal remains unchanged.'],
  ['src/agent/session/AgentSession.ts', 'Object.freeze([Object.freeze', 'Only final generation-qualified record freeze differs from G; original command, inbox and runtime business methods remain unchanged.'],
].map(([file, symbol, conclusion]) => {
  const source = git(['show', `${final}:${file}`]);
  const index = source.split('\n').findIndex(line => line.includes(symbol)); assert.ok(index >= 0, file);
  return { file, line: index + 1, symbol, conclusion, evidenceKind: 'FOCUSED_SOURCE_REVIEW_NOT_FULL_DOMAIN_BEHAVIOR_ACCEPTANCE' };
});
const authorRoot = `${art}/W6/remediation/w6-final-session-r89-20261026-a`;
const author = read(`${authorRoot}/receipt.json`);
const auditAuthor = author.results.map(job => {
  const output = fs.readFileSync(`${authorRoot}/${job.id}/stdout.log`, 'utf8'); assert.equal(job.exit, 0);
  return { id: job.id, exit: job.exit, pass: Number(output.match(/^# pass (\d+)$/m)?.[1] ?? 0),
    fail: Number(output.match(/^# fail (\d+)$/m)?.[1] ?? 0), file: `${authorRoot}/${job.id}/stdout.log` };
});
const authorityScenes = fs.readdirSync(`${root}/independent-native-port-authority/scenes`).map(name =>
  read(`${root}/independent-native-port-authority/scenes/${name}/observations.json`));
assert.equal(authorityScenes.length, 2);
for (const scene of authorityScenes) {
  assert.equal(scene.reachedRecords, scene.totalRecords); assert.equal(scene.after.runtimeCalls, 1); assert.equal(scene.after.clientCalls, 1);
}
save(`${root}/review-audit.json`, { candidateCommit: final, sourceAudit, authorEvidenceOnly: auditAuthor, authorityScenes,
  independentBehaviorPass: 21, independentTypes: types, immutableInputs: receipt.after,
  originalJ13RedPreserved: true, descriptorIsMetadata: true, finalFullGraphAcceptance: false });
const coordination = { request_id: 'W5-FINAL-R89-SYSTEM-INDEPENDENT-REVIEW-20261026',
  status: 'PASS_BOUNDED_LOCAL_ASSEMBLY_NO_NEW_ACTIONABLE_FINDING', candidate_commit: final,
  review_commit: receipt.candidate.commit, archive_id: receipt.candidate.id, verified_inputs: receipt.after.verifiedFiles,
  behavior_pass: 21, behavior_fail: 0, types, report: 'reviews/final-r89-system-independent-20261026.md',
  raw_receipt: `${root}/receipt.json`, authority_matrix: 'reviews/final-r89-entity-authority-matrix-20261026.json',
  original_j_13_red_preserved: true, descriptor_is_not_executable_definition: true,
  no_second_implementation: 'Focused source audit of 11 changed production paths plus independent original runtime/client once-only delegation and no-effect graph-read controls; 35 full-domain business gates not blanket accepted.',
  cron_multiwriter_cross_process_expectedRevision_required: true,
  setup_only_failure_retained: `${art}/W5/remediation/w5-final-r89-independent-20261026-a/receipt.json`,
  production_edits: false, provider_requests: 0, cross_chat_message_sent: false, goal_mutated: false,
  global_counts: '67/1096 unchanged', parent_acceptance: 0, whole_clause_pass: false, full_graph_accepted: false,
  windows: 'USER_EXCLUDED_NOT_TESTED',
  remaining: 'Exact-final provider/Linux/installed evidence and original 35 entity/8 gate remaining assertions stay with original owners; no full-system acceptance.' };
save(`${docs}/final-r89-independent-local-coordination-20261026.json`, coordination);
const log = `${docs}/coordination-requests.jsonl`;
if (!fs.readFileSync(log, 'utf8').includes(coordination.request_id)) fs.appendFileSync(log, JSON.stringify(coordination) + '\n');
console.log(JSON.stringify({ status: coordination.status, candidate: final, independentBehaviorPass: 21,
  types, entities: rows.length, gates: gates.length, sourceAudit: sourceAudit.length, authorityScenes: authorityScenes.length }));
