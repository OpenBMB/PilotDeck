import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 657);
const supportNames = ['r3300-support-command-3790-repaired', 'r3300-support-hook-3930-a'];
const supportRuns = supportNames.map(name => { const root = join(artifacts, name), r = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, 1); assert.deepEqual(r.drift, []);
  return { ...r, receipt: join(root, 'receipt.json'), review_report: 'reviews/support-and-w6-3950.md', independent_disposition: 'AUTHOR_FIXED_PENDING_W4' }; });
const types = JSON.parse(read(join(artifacts, 'r3300-support-command-3790-repaired/focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
const hookFile = 'tests/nonfrontend-conformance/W5-support-hook-3930.spec.ts';
const emit = s => ts.transpileModule(s, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
assert.equal(emit(read(join(cwd, hookFile))), emit(read(join(artifacts, 'r3300-support-hook-3930-a', hookFile))));
const plugin = 'products/_example/plugins/example-compliance/plugin.json', hooks = 'products/_example/plugins/example-compliance/hooks/hooks.json';
assert.deepEqual(JSON.parse(read(join(cwd, plugin))).commands, ['commands']);
const command = JSON.parse(read(join(cwd, hooks))).PreToolUse[0].hooks[0].command;
assert.ok(command.includes('event.toolName')); assert.ok(!command.includes('$TOOL_NAME'));
const old3790 = join(artifacts, 'r3300-support-command-3790-a');
assert.equal(read(join(cwd, 'tests/nonfrontend-conformance/W5-support-command-3790.spec.ts')), read(join(old3790, 'tests/nonfrontend-conformance/W5-support-command-3790.spec.ts')));
const oldCommand = JSON.parse(read(join(old3790, 'receipt.json'))); assert.equal(oldCommand.exit_code, 1);
const specs = {
  'gateway-projection-756': { request: 'W6-GATEWAY-PROJECTION-REVIEW-758', count: 2,
    status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_PROJECTION_EVIDENCE',
    covered: 'Actual Gateway/coordinator/Router/Handle with controlled Session:failed/explicit abort/mock deadline retain maintenance until cleanup;one manual and zero normal submit;timer retired. Original failed/aborted/success terminal waits iterator finally;exact terminal identity/error and recorder classification.',
    remaining: 'Recorder is callback,not persisted workspace snapshot;no physical model compaction,Context/Transcript transaction,provider cleanup or whole runtime closure. No production repair/group increment.' },
  'a2a-server-append-762': { request: 'W6-A2A-APPEND-SHUTDOWN-REVIEW-764', count: 1,
    status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_NATIVE_APPEND_SHUTDOWN',
    covered: 'Actual loopback A2AServer/native ProjectSessionStorage facts;held original artifact append and close independently retain cached shutdown. Success records artifact+canceled terminal;precommit rejection persists result_unknown/no artifact. One prepare/submit/abort/close/artifact attempt,no replay,same-process native reread equal.',
    remaining: 'Append refusal is precommit,not ACK loss. No independent-process/crash recovery,cross-client writers,repeated CancelTask lost response or physical remote business effects. Native facts W1/execution W4 remain original owners.' },
  'telemetry-queue-765': { request: 'W6-QUEUE-LIFECYCLE-REVIEW-767', count: 3,
    status: 'ACCEPTED_EXACT_FROZEN_CHARACTERIZATION_CAPACITY_POLICY_PENDING',
    covered: 'Saved valid overflow retained beyond maxQueueSize,new admission gated;injected local response flush delivers exact original events. Held success/failure flush with enable toggles/shutdown shares completion,seals admission,persists original attempt counts/no resend.',
    remaining: 'maxQueueSize hard total including restored/inflight is undecided. Current queue.length gate excludes spliced inflight batch and restore does not truncate. No drop policy chosen;no production receiver,crash/persistence-failure visibility or multi-event retry-order acceptance. QQ216 not rerun or current QQ accepted.' },
};
const reviews = Object.entries(specs).map(([name, spec]) => {
  const root = join(artifacts, 'r3940-' + name + '-a'), r = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, spec.count); assert.deepEqual(r.drift, []); assert.deepEqual(r.current_drift, []);
  for (const p of r.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
  return { id: 'W5-3950-' + name, source_request: spec.request, status: spec.status, covered: spec.covered, remaining: spec.remaining,
    run: { ...r, receipt: join(root, 'receipt.json'), independent_disposition: spec.status, review_report: 'reviews/support-and-w6-3950.md' },
    author_types: 'Preserved provenance only;no W5 frozen typecheck', whole_clause_pass: false, production_repair_group_increment: 0 };
});
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0, path + ':' + text); return { path, line: line + 1, text }; }
const profileRows = [
  { path: 'products/pilotdeck-staffdeck-sop/profiles/formal-host.yaml', field: 'modules.knowledge.defaultBaseId', classification: 'SUPPORTED_RAW_WEB_PROFILE_SETTING_NOT_STALE_EXAMPLE',
    actual_consumer: anchor('ui/server/routes/modules.js', 'input.baseId = binding.defaultBaseId.trim();'),
    config_source: anchor('ui/server/routes/modules.js', 'try { return parseYaml(readFileSync(path,'),
    parsed_runtime_limit: 'Native parseModulesConfig allowlists defaultBaseId but generic external binding drops it. Raw Web reader still carries it to baseId/knowledgeBaseIds;not evidence the raw Web feature is broken.',
    plan: 'W5 profile retains value. W6 Web owner documents raw-profile setting;W1 module-config/Knowledge contract owner decides whether runtime generic binding needs same default. If required,add validated type/parse/consumer forwarding and exact contract test;do not silently delete default scope.' },
  { path: 'products/pilotdeck-staffdeck-sop/profiles/replacement-knowledge.yaml', field: 'modules.knowledge.resultLimit', classification: 'SUPPORTED_RAW_WEB_PROFILE_SETTING_NOT_STALE_EXAMPLE',
    actual_consumer: anchor('ui/server/routes/modules.js', 'input.limit = binding.resultLimit;'),
    config_source: anchor('ui/server/routes/modules.js', 'const readConfig = loadConfig ?? readModuleConfig;'),
    parsed_runtime_limit: 'Generic native binding omits allowed resultLimit;raw Web route applies it when request limit absent. Historical frontend evidence claims replacement process resultLimit3,but no UI/service rerun here.',
    plan: 'W5 retains requested limit3. W6 raw Web consumer owns exact default/override behavior;W1 module config with Knowledge owner decides whether parsed runtime needs semantic parity or explicit separate surface. Do not erase configured limit as stale.' },
  { path: 'products/pilotdeck-staffdeck-sop/profiles/native-five-staffdeck.yaml', field: 'modules.sop.management', classification: 'SUPPORTED_RAW_WEB_MANAGEMENT_CONFIG_WITH_NATIVE_PARSE_DIAGNOSTIC_MISMATCH',
    actual_consumer: anchor('ui/server/routes/modules.js', 'const management = config?.modules?.sop?.management;'),
    config_source: anchor('ui/server/routes/modules.js', 'route.get(\'/sop/management\''),
    parsed_runtime_limit: 'Native SOP parse warns unknown management and drops it;raw Web management route reads configured endpoint/env/methods and separately verifies owner. PortableSopRuntimeClient catalog is a different API,not this admin surface.',
    plan: 'W5 retains management semantics and methods. W6 Web/StaffDeck management owner plus W1 config/SOP domain owner decide explicit Web-only schema acceptance or validated shared field. Preserve credential/actor binding. No management request or backend graph/version change authorized here.' },
];
const phasePlans = [
  { choice: 'A_ADVISORY_PHASE_OBSERVATION', business_effect: 'Keep Gateway business outcome and no automatic resubmit after missing phase append.',
    implementation: 'Explicitly label AlwaysOnPhaseEvent/port advisory;keep original append refusal in owner coverage state and propagate source incomplete/reason through shared query. Retain attempted event identity and original Error/undefined;drain awaits settlement but is not commit receipt.',
    persistence: 'If durable history is promised,use existing owner storage plus revision/watermark/failed-event receipt and source adapter. State must survive the promised recovery scope;process-local diagnostic only cannot certify cold coverage.',
    verification: 'Reuse3620 held Error/undefined:business success stable,one effect/no replay. Add query incomplete reason before/after failure and cold coverage only for declared durability. Native malformed line skip must surface gap.',
    impact: 'Preserves current business availability;requires explicit observability-loss status. Does not convert durable commit failures into harmless logs.' },
  { choice: 'B_REQUIRED_DURABLE_PHASE_FACT', business_effect: 'Declare exactly which phase facts are commit barriers;await original append before dependent publication/effect where required.',
    implementation: 'Port append returns original commit receipt/eventId+revision or refusal;after already-started effect failure reports partial/unknown with original receipt and never retries effect. Drain still joins admitted work;no success inferred from close/flush.',
    persistence: 'Order facts through one declared writer with version/watermark;query uses native durable source and reports missing/unconfirmed facts. Recovery reconciles original identities rather than resend.',
    verification: 'Reuse3620 held append:required pre-effect barrier must prevent premature effect;refusal preserves original Error/undefined/partial receipt and no resend. Separately test post-effect append failure/unknown and durable query gap.',
    impact: 'Changes public latency/failure/availability semantics and requires coordinator/domain contract decision before implementation;cannot be imposed as a local test convenience.' },
];
const phase = { id: 'W5-3950-PHASE-SEMANTICS-OPTIONS', status: 'PENDING_PROTOCOL_DECISION_NO_POLICY_CHANGE',
  authority: 'docs/architecture/module-entity-contract.zh.md communication semantics180-193;3830 exact authority review retained',
  anchors: [anchor('src/always-on/runtime/DiscoveryFire.ts', '.then(() => this.deps.eventStore.appendEvent(event))'), anchor('src/always-on/runtime/DiscoveryFire.ts', 'async drainEvents(): Promise<void>'), anchor('src/always-on/storage/AlwaysOnEventStore.ts', '// skip malformed lines')],
  options: phasePlans, owners: 'W5 AO domain/storage;W1/shared entity-query type/source owner;coordinator contract choice. No forced commit or expanded swallow implemented.', whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function replace(file, a, b) { assert.ok(read(file).includes(a)); patch += '*** Update File: ' + file + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/support-and-w6-3950.jsonl'), reviews.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/profile-owner-semantics-3950.jsonl'), profileRows.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/phase-semantics-options-3950.json'), JSON.stringify(phase, null, 2));
add(join(base, 'reviews/support-and-w6-3950.md'), `# W5 Support Repair And Frozen Reviews3950

Coordinator22:16 authorized example-compliance configuration repair only. plugin.json commands now points to commands directory,using existing loader contract;unchanged3790 original0/1 now1/1. Hook matcher is canonical wildcard and command reads native JSON stdin toolName,not nonexistent TOOL_NAME environment. Node appends audit line using ISO timestamp. Optional PILOTDECK_AUDIT_LOG_PATH keeps default /tmp/pilotdeck-audit.log while enabling isolated local validation.3930 actual native CommandHookExecutor/shell succeeds1/1 with no TOOL_NAME env and one audit line only in W5 owned root. No real tool/channel/provider dispatch. Initial strict env inference diagnostic retained;ProcessEnv annotation emits identical JS,final strict0/1335. Only two authorized example configs changed;loader untouched. W4 local review pending.

Profile followup corrects the scope of3850:defaultBaseId/resultLimit and SOP management are actual raw Web profile settings,not proven stale examples. modules.js readModuleConfig parses original YAML directly;Knowledge route applies default base/limit and SOP route reads management with identity checks. Native parseModulesConfig separately drops allowed Knowledge fields and warns/drops management. This is a surface/parity/diagnostic decision,not proof raw Web functionality is broken. Three profiles remain unchanged. Exact consumers,owners and minimum options are in profile-owner-semantics-3950.jsonl;no semantic fields silently deleted or requests sent.

Independent exact frozen reviews:7562/2,7621/1,7653/3;all original sparse inputs equal author and current,drift[].25 original author receipt/log/manifest/type/fixture-red preservation entries rechecked bytes+mtime. Author type receipts are provenance only,no W5 frozen typecheck.756 accepts only actual Gateway/Router/Handle projection and controlled recorder semantics,not durable native snapshots/Context/model.762 accepts native same-process A2A fact/shutdown gates,not postcommit ACK loss/crash/cross-client writers.765 accepts saved overflow and held-flush lifecycle characterization;queue max including restored/inflight remains policy pending,no truncation/drop rule invented. No new production repair group or QQ acceptance/count.

3620 has two concrete reviewable policy options in phase-semantics-options-3950.json:advisory preserves business outcomes but propagates durable/source coverage gaps;required fact establishes declared barriers and original receipts/partial unknown without replay. Each lists behavior impact,storage/source obligations and smallest missing verification. No forced commit or expanded swallowing. Writer topology user decision remains pending.

657+two support+three frozen=662 unique W5 runs,531 clauses,176 queue rows. Selected W5 green names348+2=350;63 repaired W6 groups/provider10 unchanged.57 detailed parents/120 remaining;goal ACTIVE. All runners terminal,no cross-chat send.
`);
append(join(base, 'runs.jsonl'), [...supportRuns, ...reviews.map(r => r.run)]);
const queue = [
  { request_id: 'W5-3950-SUPPORT-AUTHORIZED-REPAIR', target_owner: 'W4', status: 'AUTHOR_FIXED_PENDING_W4', production: [plugin, hooks], report: 'reviews/support-and-w6-3950.md', original_red: join(old3790, 'receipt.json'), focused_types: types },
  ...reviews.map(r => ({ request_id: r.id, source_request: r.source_request, status: r.status, report: 'reviews/support-and-w6-3950.md', remaining: r.remaining })),
  { request_id: 'W5-3950-PROFILE-SEMANTIC-OWNERS', status: 'SOURCE_CONFIRMED_RAW_WEB_VS_PARSED_RUNTIME_SURFACES_PENDING_ALIGNMENT', report: 'reviews/profile-owner-semantics-3950.jsonl', action: 'Retain all three example semantic fields;W6 Web + W1 config/domain resolve shared schema or explicit Web-only contract' },
  { request_id: phase.id, status: phase.status, report: 'reviews/phase-semantics-options-3950.json', action: 'Coordinator/domain/shared query owner choose declared phase semantics before implementation' },
].map(r => ({ ...r, cross_chat_message_sent: false, whole_clause_pass: false }));
append(join(base, 'coordination-requests.jsonl'), queue);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3950-SUPPORT-AND-W6', production: [plugin, hooks], new_runs: [...supportRuns, ...reviews.map(r => r.run)].map(r => r.run_id),
  w5_runs: 662, selected_w5_green_names: 350, bounded_w6_repaired_groups: 63, provider_sends: 10, queue_rows: 176, report: 'reviews/support-and-w6-3950.md', whole_clause_pass: false }]);
const update = 'Checkpoint3950:authorized example command-dir/JSON-stdin hook repair each1/1,strict0/1335,W4 queued;three profile fields confirmed raw-Web supported,retained with exact consumer/owner plans. Frozen7562/2,7621/1,7653/3 independently accepted exact scopes,25 preservation entries checked;queue total-bound policy undecided,no repair-group increase.3620 two concrete options documented,no policy edit.662 unique runs/531 clauses/176 queue,350 W5 names/63 repairedW6 groups/provider10;57 detailed/120 remain,goal ACTIVE.';
for (const [name, header] of [['status.md', '# W5 Remediation Status'], ['handoff.md', '# W5 Remediation Handoff']]) replace(join(base, name), header, header + '\n\n' + update);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 662, queue: 176, support: 2, frozen: reviews.map(r => [r.id, r.run.counts.pass]), profiles_preserved: 3 }));
