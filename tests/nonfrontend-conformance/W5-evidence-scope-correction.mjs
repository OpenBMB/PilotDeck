import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync, copyFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const report = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifactRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/remediation';
const startedAt = new Date().toISOString();
const parse = path => readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const jsonl = (path, rows) => writeFileSync(path, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
const clausesPath = join(report, 'clauses.jsonl');
const clauses = parse(clausesPath);
const gaps = {
  MAN: ['Selected module/implementation identity and scope.', 'Provides/requires methods, versions, capabilities and dependency rejection.', 'Acquisition rollback and selected assembly lifecycle.'],
  CALL: ['Full command/query/observation/event inventory and input/output contracts.', 'Ordering, short circuit, cancellation and original errors beyond the one forwarding warning.', 'Idempotency/retry ownership across all control operations.'],
  LIFE: ['Startup missing dependency, disconnect, unload and generation replacement.', 'Stop admission and drain of all scheduler/watcher/control resources.', 'Unknown-state recovery beyond the one active abort case.'],
  ENTITY: ['Entity type, ID, owner and scope inventory.', 'Revision/operation/cause and shared producer-to-sink-to-query correspondence.', 'Authorization, pagination, retention and completeness.'],
  PERSIST: ['Event/schema migration and source watermarks.', 'Recovery and prohibition on replaying external effects.', 'All persistence writer boundaries beyond a single settled turn.'],
  TYPES: ['Independent domain/Module v2/Gateway/ACP type origins.', 'Compatibility mappings and malformed/unknown error variants.'],
  PROJECTION: ['Projection provenance and source watermarks.', 'Invalidation, query completeness and prohibition on reverse commit.'],
  CONF: ['Selected production implementation/profile and real dependency composition.', 'Clause-specific production behavior beyond injected local fixtures.'],
  RUNTIME: ['Context/transcript/request source correspondence.', 'Unique owner, commit receipts and completion barriers across the full run.'],
  EXT: ['Backend extension/input/state/session/resource duties for each actual entry.', 'Replacement/unload and external-effect boundaries beyond one local case.'],
  CODE: ['Applicable Google TypeScript and supplementary Clean Code rules on each source path.', 'Language-specific configuration, async lifecycle and ownership review beyond behavioral test results.'],
  'UNI-01': ['Mechanism ownership across runtime, store, Gateway and transport.'],
  'UNI-02': ['Shared tracking producer/sink/query and cold completeness.'],
  'UNI-03': ['Single writer/commit ownership across all mutation paths.', 'Cross-process/recovery behavior beyond the single recorded transition.'],
  'UNI-04': ['Selected assembly, instance identity/scope and dependency ownership.'],
  'UNI-05': ['Original identities, revision and causal relations for all phases.'],
  'UNI-06': ['Query provenance, compatibility, invalidation and completeness.'],
  'UNI-07': ['Justified project-local state and lifecycle across stop/restart/replacement.'],
  'UNI-08': ['Executable per-requirement proof for every remaining scenario; a domain aggregate does not close the clause.'],
};
const cronArtifact = join(artifactRoot, 'W5-domains-after-fixture-fix.log');
const named = {
  'cron/CALL/BEHAVIOR': { test: 'CronFire completes when live event forwarding fails', source: 'tests/cron/cron-editing.spec.ts:378', assertion: 'A throwing forwarding subscriber emits exactly cron turn event delivery failed and does not prevent terminal settlement.' },
  'cron/LIFE/BEHAVIOR': { test: 'CronFire never executes an edited snapshot and claims a current snapshot only once', source: 'tests/cron/cron-editing.spec.ts:303', assertion: 'A stale edited snapshot does not dispatch, the current snapshot is claimed once, and the task returns to scheduled only after confirmed turn_completed.' },
  'always-on/CALL/BEHAVIOR': { test: 'runtime abort validates an active Always-On session and delegates only through the narrow turn facade', source: 'tests/always-on/always-on-control-port.spec.ts:199', assertion: 'The admitted active session abort delegates run-abort.execute once; after run settlement the same session is refused as session_not_active.' },
};
for (const row of clauses) {
  const [module, clause] = row.clause_id.split('/');
  if (!['cron', 'always-on'].includes(module)) continue;
  const selected = named[row.subrequirement_id];
  row.verified_evidence = {
    review_id: 'W5-E05-correction', coverage_status: selected ? 'PARTIAL_SUBBEHAVIOR_ONLY' : 'NOT_COVERED_BY_NAMED_ASSERTIONS',
    run_id: 'W5-domains-after-contract-fixes', artifact: cronArtifact,
    assertions: selected ? [selected.assertion] : [], covered_subbehaviors: selected ? [selected.assertion] : [],
    named_test: selected?.test, source_anchor: selected?.source,
    log_anchor: selected ? `# Subtest: ${selected.test}` : undefined,
    uncovered_requirements: gaps[clause],
    row_specific_requirement: row.subrequirement_id.endsWith('/BEHAVIOR') ? row.original_assertion : row.requirement,
    remaining_owner: 'W5 evidence author; W4 independent clause reviewer. W1 assembly and W3/W6 cross-domain requirements retain their original owners.',
    whole_clause_pass: false,
    bounded_result: selected ? 'Only the stated subbehavior is supported by this named test. All listed remaining requirements stay open.'
      : 'These CronFire/abort assertions supply no direct proof for this row. Existing separate evidence is retained; all listed gaps remain open.',
  };
  row.whole_clause_pass = false;
  row.result = row.result.split(' Direct coverage is limited to ')[0]
    .replace(/ Corrected current-candidate rerun passes the original 91-test W5 domains command; the prior (?:red|cancellation) artifact remains historical evidence\./g, '');
  row.result += selected ? ' The named E05 assertion covers only the stated subbehavior; uncovered_requirements remains open.'
    : ' No direct E05 CronFire/abort coverage is claimed for this row; separate historical evidence and uncovered requirements remain explicit.';
}
assert.equal(clauses.length, 531);
assert.equal(new Set(clauses.map(row => row.subrequirement_id)).size, 531);
assert.equal(new Set(clauses.map(row => row.clause_id)).size, 177);
jsonl(clausesPath, clauses);

const w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const misplaced = [
  'w5-review-sdk-lsp-20261023', 'w5-review-sdk-lsp-20261023-sources.json',
  'w5-review-sdk-lsp-20261023-status.txt', 'w5-review-sdk-lsp-20261023-diff.patch',
  'W5-W6-review-sdk128-lsp127-20261023.json', 'W5-W6-review-sdk128-lsp127-20261023.log',
  'sdk-projection-package-0PwRVg',
];
const attribution = { author: 'W5', author_thread: '01a1629c-e667-7273-9f3e-4d2e85be309b',
  reason: 'Historical W5 review output was incorrectly placed under the W6 artifact root; location does not imply W6 authorship.',
  preservation: 'Do not delete, move or overwrite existing artifacts. This W5-owned attribution record is the correction.',
  future_root: artifactRoot, w6_artifact_root_may_point_to_w5: true,
  artifacts: misplaced.map(name => ({ path: join(w6, name), exists: existsSync(join(w6, name)), author: 'W5' })),
  historical_runner_ledger_entry: 'W6/remediation/runs.jsonl id=W5-W6-review-sdk128-lsp127-20261023 was appended by the W5 runner; attribution corrected here without modifying W6 files.',
};
json(join(report, 'reviews/W6/artifact-attribution.json'), attribution);
const preserved = join(artifactRoot, 'W5-preserved-original-evidence-20261023');
assert.ok(!existsSync(preserved), 'Refuse to replace preserved evidence');
mkdirSync(preserved);
const originals = [
  '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/transport-rollback-boundaries.log',
  '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/negative-boundaries.log',
  join(artifactRoot, 'W5-domains-current.log'),
];
const originalCopies = originals.map((path, index) => {
  const target = join(preserved, `${index + 1}-${path.split('/').at(-1)}`);
  const before = statSync(path);
  copyFileSync(path, target);
  const after = statSync(path);
  assert.ok(readFileSync(path).equals(readFileSync(target)));
  assert.equal(before.mtimeMs, after.mtimeMs);
  return { path, copy: target, byte_equal: true, original_mtime: after.mtime.toISOString(), original_size: after.size, author: path.includes('/W6/') ? 'W6' : 'W5' };
});
json(join(preserved, 'receipt.json'), { author: 'W5', copies: originalCopies, action: 'Read originals and create W5 copies only; no digest calculation.' });

const runsPath = join(report, 'runs.jsonl');
const runs = parse(runsPath);
for (const row of runs) {
  if (row.run_id === 'W5-W6-review-gw03-cli01' || row.run_id === 'W5-E04-E05-boundary-correction') {
    row.timestamp_correction = 'Earlier start/finish strings were not captured by a runner and must not be treated as precise receipts; artifact filesystem times below are observational only.';
    delete row.started_at;
    delete row.finished_at;
    const metadata = statSync(row.artifact);
    row.artifact_birthtime = metadata.birthtime.toISOString();
    row.artifact_mtime = metadata.mtime.toISOString();
  }
}
const selectedRows = clauses.filter(row => ['cron', 'always-on'].includes(row.clause_id.split('/')[0]));
const mapping = parse(join(report, 'reviews/W6/support-product-executable-map.jsonl'));
assert.equal(selectedRows.length, 114);
assert.equal(selectedRows.filter(row => row.verified_evidence.covered_subbehaviors.length).length, 3);
assert.ok(selectedRows.every(row => row.verified_evidence.uncovered_requirements.length && row.whole_clause_pass === false));
assert.equal(mapping.filter(row => row.applicability_review).length, 109);
const receipt = { run_id: 'W5-evidence-boundary-final-correction-20261023', author: 'W5', started_at: startedAt,
  finished_at: new Date().toISOString(), cwd, command: [process.execPath, 'tests/nonfrontend-conformance/W5-evidence-scope-correction.mjs'], exit_code: 0,
  classification: 'LOCAL_EVIDENCE_BOUNDARY_VALIDATION', assertions: { clause_rows: 531, unique_clauses: 177,
    domain_rows: 114, directly_covered_behavior_rows: Object.keys(named), uncovered_requirements_preserved: true,
    na_non_executable_static_reviews: 109, syntax_errors: mapping.filter(row => row.applicability_review?.syntax === 'PARSE_ERROR').length,
    applicability_semantics_remain_open: true }, artifact: join(preserved, 'boundary-validation.json') };
json(receipt.artifact, receipt);
assert.ok(!runs.some(row => row.run_id === receipt.run_id));
runs.push(receipt);
jsonl(runsPath, runs);
console.log(JSON.stringify(receipt));
