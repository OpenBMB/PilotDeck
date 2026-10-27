import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 967); assert.equal(rows('coordination-requests.jsonl').length, 454);
const product = 'products/pilotdeck-staffdeck-sop/';
const backend = product + 'SOP_V4_BACKEND.zh-CN.md', decoupled = product + 'SOP_V4_DECOUPLED_ACCEPTANCE.zh-CN.md';
const anchor = (path, text) => {
  const lines = read(join(root, path)).split('\n'), line = lines.findIndex(value => value.includes(text));
  assert.ok(line >= 0, path + ':' + text); return { path, line: line + 1, text: lines[line].trim() };
};
const links = path => [...read(join(root, path)).matchAll(/\]\(([^)]+)\)/g)]
  .map(match => match[1]).filter(value => !value.includes('://')).map(value => {
    assert.ok(existsSync(resolve(root, dirname(path), value.split('#')[0])), value); return value;
  });
const reused = rows('reviews/sop-exact-reuse-1690.jsonl').find(row => row.id === 'W5-1690-sqlite-owner');
assert.ok(reused.assertions.includes('test_unknown_lease_no_replay_cancel_and_scope'));
assert.ok(read(reused.original).includes('test_unknown_lease_no_replay_cancel_and_scope (test_execution_v4.ExecutionTests.test_unknown_lease_no_replay_cancel_and_scope) ... ok'));
const comparison = reused.comparisons.map(item => {
  assert.ok(readFileSync(join(root, item.file)).equals(readFileSync(item.copy)), item.file);
  return { path: item.file, frozen: item.copy, current_equal: true };
});
const runtime = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_v4.py';
const host = 'src/sop/execution/SopExecutionHost.ts', client = 'src/sop/execution/SopExecutionClient.ts';
const tools = 'src/sop/execution/sopExecutionTools.ts', executor = 'src/sop/execution/createSopNodeExecutor.ts';
const api = 'packages/sop-runtime/src/staffdeck_sop_runtime/execution_api_v4.py';
const evidence = [
  { file: backend, status: 'SOURCE_SUPPORTED_WITH_LEASE_RECONCILIATION_SCOPE_GAP',
    anchors: [anchor(backend, 'sop.lifecycle/v4'), anchor(backend, 'result_unknown'),
      anchor('src/pilot/config/parseModulesConfig.ts', 'const allowed = ["enabled", "implementationId", "contract", "transport", "hostAdapter", "endpoint", "manifestPath",'),
      anchor(client, 'const fields: Record<string, string[]>'), anchor(client, 'Math.min(60_000'),
      anchor(tools, 'export const SOP_EXECUTION_TOOLS'), anchor(tools, 'Object.hasOwn(own, "files")'),
      anchor(tools, 'name === "sop_result" && value.limit === undefined'),
      anchor(executor, 'await options.validate?.(call)'), anchor(executor, 'const directory = join(call.scope'),
      anchor('src/cli/createLocalGateway.ts', 'if (Object.hasOwn(input.input, "subjectUserId"))'),
      anchor('packages/sdk/src/client.ts', 'const tail = await request("sop_execution"'),
      anchor(host, 'private readonly heartbeatMs = 10_000'), anchor(host, 'for (let attempt = 0; attempt < 3; attempt++)'),
      anchor(runtime, 'if reconcile and call["lease"]'), anchor(runtime, 'call = self.leased(call_id, data["leaseToken"], reconcile=True)'),
      anchor(runtime, 'if sop_id in path or len(path) >= 8'), anchor(runtime, 'Unique nonempty itemKey and object input required'),
      anchor(api, 'if request.url.path != "/healthz"'), anchor(api, 'if request.headers.get("last-event-id")'),
      anchor('packages/sop-runtime/src/staffdeck_sop_runtime/storage.py', 'self._connection.execute("BEGIN IMMEDIATE")'),
      anchor('packages/sop-runtime/tests/test_execution_v4.py', 'self.finish(call, output={"late": "confirmed"})')],
    supported: [
      'v4 parser selects portable-sop/sop.lifecycle/v4/sop-http-v4 and requires endpoint/credentialEnv; legacy contextMode/definitionsPath/defaultSopId are absent from allowed fields. Managed mode requires prepared Python and numeric loopback endpoint; defaults are concurrency32/startup10000ms.',
      'Six tools and content/data envelope match. Inherited per-item inputs preserve own fields; own.files resets inherited attachment bodies. Tool sop_result without limit queries status/limit1; explicit pages query results. Read queries reject requestId at Client field validation. Wait polls status and caps at60s without cancellation.',
      'Gateway refuses caller subjectUserId, authenticates Bearer through injected authority and supplies the subject. Executor validates before session acquisition, uses isolated call-attempt output paths and only resolves explicit inline attachments inside project. SDK polls sequence cursor and drains an additional event tail after terminal status.',
      'Runtime API protects all routes except health with host token and project run routes use scope. Strict fields, fixed-version definition checks, per-list10000 and per-execution10000 invocation guards, recursive/depth8 definition guards, request payload conflict checks and SQLite BEGIN IMMEDIATE transactions are visible in source. This review does not prove a run-wide total10000 bound across nested expansions.',
      'Host default heartbeat10s has at most one outstanding heartbeat, refusal aborts the leaf, and disposal joins startup/poll/active calls. Up to3 submissions reuse exact result/requestId/lease; this transport reconciliation does not execute business leaf again. Invalid node results submit explicit result_unknown. Runtime claim expires a60s lease without automatic replay; retry forbids non-failed calls.',
    ],
    issues: [{ classification: 'DOCUMENTATION_APPLICABILITY_GAP',
      statement: 'Recovery paragraph says old lease submissions are rejected without stating the original-token reconciliation exception.',
      evidence: 'leased(reconcile=True) accepts the same token while running even after until, and after claim marks SOP_LEASE_EXPIRED/result_unknown. submit always requests reconcile=True. Existing named test explicitly rejects wrong-token then accepts original late confirmed output.',
      impact: 'Operators must distinguish stale/wrong-token rejection from original result receipt reconciliation. This is a documentation mismatch, not evidence of business replay or a newly discovered production defect.',
      production_repair_requested: false }],
    existing_evidence_reused: { report: 'reviews/sop-exact-reuse-1690.jsonl', original_run: reused.source_run,
      original_log: reused.original, selected_assertion: 'test_unknown_lease_no_replay_cancel_and_scope',
      current_frozen_comparisons: comparison, behavioral_rerun: false, new_behavior_coverage_credit: 0 },
    remaining: 'No real provider/channel, current Gateway full closure, TLS/external service, power-loss or physical cancellation claim. Python runtime source is in repository and was inspected; do not label all Python semantics external-blocked. Total nested-run item cap, all authentication/cursor schedules and deployment acceptance remain separate obligations.' },
  { file: decoupled, status: 'HISTORICAL_REPORT_AND_RUNNER_EFFECT_BOUNDARIES',
    anchors: [anchor(decoupled, '2026-10-19'), anchor(decoupled, 'prepare --build --without-web'),
      anchor(decoupled, '2.099'), anchor(decoupled, 'COMPOSE_PROJECT_NAME'),
      anchor('scripts/accept-sop-v4-compose.mjs', "const project = process.env.COMPOSE_PROJECT_NAME ?? 'pd-v4-final'"),
      anchor('scripts/accept-sop-v4-compose.mjs', "await docker(['stop']); await docker(['up', '-d', '--wait']);"),
      anchor('scripts/accept-sop-v4-source.mjs', "await loginRequest('register', credentials)"),
      anchor('scripts/accept-sop-v4-source.mjs', 'const upload = await sdk.uploads.create'),
      anchor('scripts/accept-sop-v4-source.mjs', "await control('stop'); await control('start')"),
      anchor('scripts/accept-sop-v4-approval.mjs', 'for (const child of children.reverse()) await stop(child)')],
    supported: [
      'Report explicitly identifies another workspace/branch/base plus uncommitted changes on2026-10-19. Historical counts, private logs, PIDs and ready services are author claims for that environment, not fresh native evidence or current liveness.',
      'Protocol KM fixture33/33 and actual KM business claims are separated; custom approval is injected programming authority rather than enterprise HTTP. Headless prepare uses --build --without-web and prepared dependencies; startup includes first new databases plus nine restarts, explicitly excludes OS cold-cache/model latency and other-host guarantees.',
      'Document includes authenticated KM database/space initialization and service readiness.10/10 maximum2.099s/median1.099s is a historical stated result, not independently measured here. Underlying private artifacts and credentials were not opened.',
      'Runner source agrees with stated operational effects: Compose project defaults pd-v4-final with env override and executes stop/up--wait; source acceptance can register an owner, upload files, call actual model and stop/start the selected deployment; approval acceptance spawns/restarts/cleans processes. All are source-read only.',
      'Markdown deployment link resolves to SOP_V4_BACKEND, which links DEPLOYMENT. This is an indirect destination, not a broken link. All Markdown local targets in these two reviewed documents exist.',
    ], issues: [],
    remaining: 'No build/install/Compose/service activation/model/account/network effects executed. Historical private reports, liveness, credentials, timing and current revision equivalence are not independently verified. External production/TLS/enterprise approval/distributed host remain unaccepted.' },
];
for (const item of evidence) {
  item.local_links_verified = links(item.file); item.whole_clause_pass = false;
  item.inputs = [...new Set([item.file, ...item.anchors.map(value => value.path)])].map(path => {
    const stat = statSync(join(root, path)); return { path, bytes: stat.size, mtime_ms: stat.mtimeMs };
  });
}
const report = 'reviews/support-v4-backend-decoupled-20261025.md';
const structured = report.replace('.md', '.jsonl');
let patch = '*** Begin Patch\n';
const add = (file, data) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, structured), evidence.map(value => JSON.stringify(value)).join('\n'));
add(join(base, report), '# W5 SOP v4 Backend And Decoupled Document Semantics\n\n' +
  'Two previously unreviewed support documents received bounded claim/source review. Backend configuration, tools, authority injection, explicit attachment input, result pagination, heartbeat/submit ownership and Runtime transactions/guards have concrete source anchors in JSONL. Host result-submit retries retain the original request and lease; they do not replay business effects.\n\n' +
  'Recovery documentation omits the original-token late-result reconciliation exception. Native submit calls leased(reconcile=True), accepting the original token after expiration/result_unknown while rejecting a wrong token. Existing named Python evidence already establishes this behavior; three frozen source/test inputs remain current-equal. It is reused without rerunning or new behavior coverage credit. No production defect or repair is inferred. Run-wide10000 nested item total is not proved by per-list guards.\n\n' +
  'Decoupled acceptance is explicitly historical2026-10-19 in another dirty checkout. Fixture KM, real KM, custom authority, prepared headless startup and OS cold-cache limitations are distinguished. Source-read runner effects agree with stop/restart/account/upload/model operations; no runner was executed. Private artifacts/credentials and current service liveness were not inspected. Local Markdown links resolve; deployment label reaches backend then DEPLOYMENT.\n\n' +
  '967 runs/455 coordination/73 raw defects/531 clauses; no new behavior run. Only W5 report/ledger additions, no product/doc repair or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED; goal ACTIVE; whole_clause_pass=false; local exhaustion not proven.\n');
append('coordination-requests.jsonl', [{ request_id: 'W5-SUPPORT-V4-BACKEND-DECOUPLED-20261025',
  status: 'DOCUMENTATION_SCOPE_GAP_AND_BOUNDED_HISTORICAL_SOURCE_REVIEW', report, structured,
  owner: 'support/SOP documentation owner', issue: evidence[0].issues[0], cross_chat_message_sent: false, whole_clause_pass: false }]);
append('changes.jsonl', [{ id: 'W5-SUPPORT-V4-BACKEND-DECOUPLED-20261025', production: [], new_runs: [],
  w5_runs: 967, queue_rows: 455, whole_clause_pass: false }]);
let updated = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before);
  if (!row.subrequirement_id?.startsWith('support-product/CODE/')) continue;
  row.support_v4_backend_decoupled_20261025 = { report, structured, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); updated++;
}
assert.equal(updated, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 support v4 backend/decoupled two-document source review:original-token late result exception omitted in recovery prose;existing Python named proof reused,current3 inputs equal,no rerun.Historical timing/private deployment claims kept scoped;runner effects read only.967 runs/455 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 967, coordination: 455, documents: 2, existing_behavior_rerun: false, frozen_current_equal: comparison.length, issue: evidence[0].issues[0].classification }));
