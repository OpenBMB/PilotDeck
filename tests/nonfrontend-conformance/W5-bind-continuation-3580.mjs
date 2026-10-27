import assert from 'node:assert/strict';
import { copyFileSync, existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = f => readFileSync(f, 'utf8'); let patch = '*** Begin Patch\n';
function replace(f, a, b) { assert.ok(read(f).includes(a)); patch += '*** Update File: ' + f + '\n@@\n' + a.split('\n').map(l => '-' + l).join('\n') + '\n' + b.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(f, value) { assert.ok(!existsSync(f)); patch += '*** Add File: ' + f + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(f, rows) { const last = read(f).trimEnd().split('\n').at(-1); replace(f, last, last + '\n' + rows.map(JSON.stringify).join('\n')); }
const existing = read(join(base, 'runs.jsonl')).trimEnd().split('\n').map(JSON.parse); assert.equal(existing.length, 630);
const entries = [];
for (const [folder, expected, disposition, report] of [
  ['r3560-native-generation-717-a', 1, 'ACCEPTED_BOUNDED_W6_CONSUMER_SUPPLEMENT', 'reviews/w6-native-generation-3580.md'],
  ['r3560-acp-current-704-a', 5, 'ACCEPTED_BOUNDED_W6_ACP_CURRENT_ENTRY', 'reviews/w6-acp-current-3580.md'],
  ['r3300-cron-query-authorization-3570-a', 1, 'AUTHOR_EXECUTED_PENDING_NONAUTHOR_REVIEW', 'reviews/cron-query-authorization-3580.md'],
]) {
  const root = join(artifacts, folder), receipt = join(root, 'receipt.json'), before = read(receipt).trimEnd(), r = JSON.parse(before), c = JSON.parse(read(r.candidate));
  assert.ok(!existing.some(x => x.run_id === r.run_id)); assert.equal(r.exit_code, 0);
  assert.deepEqual(r.counts, { tests: expected, pass: expected, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(r.drift, []);
  for (const p of r.passing) assert.ok(read(r.artifact).split('\n').includes(p));
  for (const f of c.files) assert.ok(readFileSync(join(root, f)).equals(readFileSync(join(c.source, f))), f);
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  const currentDrift = c.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(root, f)).equals(readFileSync(join(cwd, f))));
  r.receipt = receipt; r.review_report = report; r.independent_disposition = disposition;
  replace(receipt, before, JSON.stringify(r, null, 2));
  entries.push({ ...r, captured_files: c.files.length, current_drift: currentDrift });
}
const w6runs = read(join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
const red = w6runs.find(r => r.id === 'protocol11'); assert.equal(red.exit, 1);
const redCopy = join(artifacts, 'r3560-acp-current-704-a/preserved-protocol11.log'); assert.ok(!existsSync(redCopy)); copyFileSync(red.log, redCopy);
const oldTest = join(red.cwd, 'tests/adapters/acp/E-phase4-gateway-adapter.spec.ts');
assert.ok(readFileSync(oldTest).equals(readFileSync(join(entries[1].cwd, 'tests/adapters/acp/E-phase4-gateway-adapter.spec.ts'))));
const original = { run: red.id, exit_code: red.exit, log: red.log, copy: redCopy, mtime_ms: statSync(red.log).mtimeMs, original_test_byte_equal: true };
append(join(base, 'runs.jsonl'), entries);
add(join(base, 'reviews/w6-native-generation-3580.jsonl'), JSON.stringify({ evidence: entries[0], dispatch: 'Coordinator20:46 native717/719', new_repair_groups: 0,
  bounded_w6_groups: 61, w5_provider_independent_acceptance: false, whole_clause_pass: false }));
add(join(base, entries[0].review_report), `# W5 Independent Native Generation3580

Frozen W6 automation-native-generation-717 independently1/1 exit0,fail/cancel/skip0,source drift0. Coordinator20:46 explicitly assigns719's supplement. Exact sparse files,own home/tmp/output,TSX cache disabled and pre-run>=10GiB;author receipt/log/manifest bytes+mtime preserved. No rerun of71366 or previously accepted seven cases. Supplement to the existing standalone consumer group61;no duplicate repair count.

Actual bundle and native fallback factory retain the original admitted cycleStore.getRecord promise. While that read is held,reload remains pending and old control refuses new apply. Release returns original cycle_not_found;published replacement differs from original,every retired native handle stays sealed,the replacement performs exactly one new native read and remains usable. Abort remains not_configured;final stop seals replacement. Selected missing-cycle acquisition boundary only,no model/turn/session close invoked.

This resolves3530/3550's missing distinct-generation identity assertion at this exact scope. Original3320 submit/close/events,713 cleanup false rejection and3500 physical descriptor outcomes remain separate. W5 authored native provider3490 is not independently accepted by this W6 consumer review;W4 review still pending. Whole current closure/physical cleanup/full Gateway shutdown/all clauses false. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(base, 'reviews/w6-acp-current-3580.jsonl'), JSON.stringify({ evidence: entries[1], original, dispatch: 'Coordinator20:46 ACP704 five original names',
  new_repair_groups: 0, bounded_w6_groups: 61, whole_clause_pass: false }));
add(join(base, entries[1].review_report), `# W5 Independent ACP Current Entry3580

Exact frozen acp-current-704 independently5/5 exit0,fail/cancel/skip0,source drift0. Five unchanged original test names are recorded verbatim in the receipt/TAP. Original test is byte-equal repair11;protocol11 whole exit1 and raw log preserved separately with current bytes/mtime. No mixed-suite acceptance or duplicate repair-group increment. Coordinator20:46 dispatch,one serial sparse runner,pre-run>=10GiB,private environment and readonly borrowed dependencies.

Four injected-Gateway assertions prove initialization/scope/whole-input validation before submit,request mutation cannot redirect prepared identity,update barrier retains busy admission while independent session remains usable,and send failure retains cause/cleanup without resubmit/resend. Fifth uses actual InProcessGateway,SessionRouter and AgentHandle with controlled AgentSession:both normal and success-then-throw variants hold original session finally;prompt remains pending until release,late failure rejects result_unknown,one submit and no active turn remain.

No actual editor/model/tool/permission business execution or physical process cleanup is inferred. The fixture's intentionally narrow capability warnings remain raw. Old stdio/projector passes702 and current704 are distinct. Author704 source is frozen;current worktree drift is listed in JSONL and not silently accepted. External package bytes,dynamic imports/assets,full native ACP load and entire original W3 obligations remain outside this result. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(base, 'reviews/cron-query-authorization-3580.jsonl'), JSON.stringify({ evidence: entries[2], focused_type_diagnostics: 0, focused_type_sources: 1355,
  new_w5_names: 1, selected_w5_green_names: 336, whole_clause_pass: false }));
add(join(base, entries[2].review_report), `# W5 Native Cron Query Authorization3580

3570 exact1/1 exit0,fail/cancel/skip0,drift0;strict sole-root noEmit0 diagnostics/1355 sources. Adds one W5 selected name335 to336;provider sends10 and bounded W6 repair groups61 unchanged. W4 independent review pending. Native future task create/update emits two original revision records,no scheduler or turn runs.

Instrumented host authorizer/resolver and original sink.source.read demonstrate actual order authorize,resolve,read for first and successful continuation pages. Original authorization rejection is preserved by identity and never resolves/reads source. Same opaque cursor with a changed host actor rejects ENTITY_CURSOR_UNAVAILABLE after authorization and before resolution/read. Restoring original host scope reads revision1 with no extra cursor,memory/process_local and memory_history_process_local. Input/scope frozen;native task bytes/mtime and sink records unchanged;submit/abort/close counters0.

3380's source-inspected authorization ordering is now directly executed for this native Cron query chain. This uses production createEntityQuery with controlled host authorization,not default actor policy,wire transport or real actor authentication.2890 already supplies Gateway foreign project/session and cold checks;3440 supplies loopback text WebSocket cursor chain. No duplicate rerun. Durable domain sources,retention SLA and cross-source watermarks remain unsupported/unproved. Whole clause false;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
add(join(entries[2].cwd, 'typecheck-3580.json'), JSON.stringify({ diagnostics: 0, sources: 1355, session: '16248 terminal exit0', profile: 'workspace strict noEmit sole root3570' }, null, 2));
const contract = { request_id: 'W5-3580-CRON-WRITER-CONTRACT', responds_to: 'W5-3550-CRON-PROCESS-WRITERS;Coordinator20:46',
  status: 'PROTOCOL_DECISION_PENDING_NO_SINGLE_WRITER_GUARANTEE_ESTABLISHED', report: 'reviews/cron-writer-contract-3580.md',
  guaranteed: ['same-process taskFileMutationTails path serialization1350'], contradicted: ['cross-process expectedRevision CAS3550'],
  single_writer_enforced: false, explicit_multiwriter_contract_found: false, product_support_decision: 'pending',
  question: 'Must native Cron support concurrent processes sharing identical pilotHome/project storage,or must the original owner enforce one writer for that storage scope before activation?',
  cross_chat_message_sent: false, production_repair: false, whole_clause_pass: false };
add(join(base, 'reviews/cron-writer-contract-3580.jsonl'), JSON.stringify(contract));
add(join(base, contract.report), `# W5 Cron Writer Contract3580

Decision remains pending. Current evidence establishes same-process path serialization,contradicts cross-process expectedRevision CAS,and does not establish an enforced single-writer deployment guarantee.3550's two actual processes both return updated=true/revision1 after reading revision0;later released native write overwrites the earlier complete record. This report does not declare single-process exclusion or close any persistence clause. No new run or distributed-lock implementation.

Authority:src/cron/protocol/types.ts CronUpdateInput requires expectedRevision and result exposes conflict,but names no process/storage topology. CronControlPort excludes store/lifecycle ownership. Architecture module-entity-contract.zh.md:681 requires declared serial/isolation behavior and rejection of revision/identity conflicts as a target acceptance scenario;it neither mandates a particular distributed lock nor excludes multiwriter. Module responsibility and migration docs assign Cron its own lifecycle/state,without a concrete multiwriter guarantee.

Implementation:Runtime.updateTask checks revision inside store.updateTask callback. CronTaskStore's module-level taskFileMutationTails Map serializes only that JavaScript module/process. Unique temp+rename publishes each complete candidate;there is no filesystem compare-and-swap between native read and replace.1350 proves same-process conflict;3550 supplies the missing independent-process counterexample. Storage path depends on pilotHome/project identity,not port or process.

Actual startup source:pilotdeck.ts constructs one bundle per CLI invocation,awaits bootstrap.startAutomation before startPilotDeckServer/listen. Thus eventual same-port bind failure is not a preactivation storage lock;--port/env can also differ. CronManager.start awaits migrateLegacy then starts project runtimes. CronStoreMigration acquires .store-migration.lock only for migration and releases in finally before manager activation;ordinary writes never acquire it. Native storage provider creates stores without a lifetime writer lease. Web supervisor's children Map/gatewayStarting guards one supervisor instance only,not other supervisors/direct CLI or programmatic native consumers. No process was launched to infer arbitrary production topology;these are inspected call-path facts.

Minimum product decision:must two independent hosts/processes sharing the same native Cron storage be supported? If yes,the original owner must define an atomic cross-process conflict/claim protocol and failure/recovery semantics. If no,the original owner must define and enforce a storage-scoped writer lease before activation across supported entry points,plus explicit refusal/read-only behavior for a second writer. Neither branch is implemented/accepted by this report. The required user/owner choice is support topology,not lock-library selection. Until answered and implemented,protocol/persistence acceptance stays open;3550 is retained without an unconditional new defect label. Windows USER_EXCLUDED_NOT_TESTED.
`);
add(join(base, 'reviews/automation-query-source-map-3580.md'), `# W5 Automation Query Source Reconciliation3580

No behavior rerun. Existing1510 demonstrates cold native Cron list history remains available while a fresh shared sink has no replayed Cron/AO records.2890 independently bounded Gateway queries preserve native producer identities and foreign scope/cold unavailable.3380/R45 proves anchored Cron pagination and explicit eviction gaps;3440 proves public GatewayWsClient request over text WebSocket,not native GatewayServer HTTP upgrade.3570 now directly executes page authorization ordering. These sources are complementary,not a synthetic aggregate suite.

Current createLocalGateway.ts:1280 installs createEntityQuery;resolver registers native session transcript,live RuntimeEntityStore,optional runtime trace and model stats. SessionEntitySource's supported types omit cron.task,cron.run and always-on.phase;query filters by entityType. Native CronTaskStore/run files and AO state/plan/cycle/event files remain domain authority;control list/history and live observation are separate APIs. No durable Cron/AO entity source is registered by that default composition. Their durable bytes cannot establish durable shared-query completeness. A fresh query instance's cursor key changes;3440 confirms old cursor refusal.

RuntimeEntityStore uses bounded record capacity and sequence ranges;3380 executes capacity4 eviction and memory_cursor_history_lost/buffer_overflow. EntitySourcePage declares durability/completeness/reasons/cursor,without retention policy or multi-source watermarks. createEntityQuery chooses one source and carries its completeness/reasons;it does not merge source histories into a complete watermark. Contract262 current cursor-absent prose is stale relative to3380/3440;its target completeness requirements remain pending. W5 does not rewrite another owner's architecture contract or invent missing API fields.

Remaining local minimum:original native producer with selected downstream observer refusal,verify durable command receipt stays authoritative and live query reports downstream_failed without retry. This has no named W5 assertion in the inspected shared-sink1510/Gateway2890/pagination3380/3440 coverage. Durable source/retention/watermark implementation is a concrete cross-owner contract gap,not something another green live query can close. Existing0705/1420 terminal partial-state evidence and2270 cold explicit retry remain reused;no rerun. Whole clause false;Windows USER_EXCLUDED_NOT_TESTED.
`);
const queue = entries.map((e, i) => ({ request_id: ['W5-3580-W6-NATIVE-GENERATION', 'W5-3580-W6-ACP-CURRENT', 'W5-3580-CRON-QUERY-AUTHORIZATION'][i],
  status: e.independent_disposition, report: e.review_report, receipt: e.receipt, source_request: i < 2 ? 'Coordinator20:46' : 'W5 minimum missing assertion',
  w5_provider_independent_acceptance: false, whole_clause_pass: false, cross_chat_message_sent: false }));
append(join(base, 'coordination-requests.jsonl'), [...queue, contract]);
append(join(base, 'changes.jsonl'), [{ id: 'W5-3580-CONTINUATION', production: [], runs: entries.map(r => r.run_id), selected_w5_green_names: 336,
  bounded_w6_groups: 61, new_w6_groups: 0, new_product_findings: 0, whole_clause_pass: false }]);
const clauses = join(base, 'clauses.jsonl'); let links = 0;
for (const before of read(clauses).trimEnd().split('\n')) { const row = JSON.parse(before);
  if (['always-on/LIFE/BEHAVIOR', 'always-on/UNI-04/BEHAVIOR', 'always-on/UNI-08/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.native_generation_3580 = { evidence: entries[0], provider_acceptance: 'W4 pending', original_remaining_preserved: row.remaining }; links++;
  } else if (row.subrequirement_id === 'cron/UNI-06/BEHAVIOR') {
    row.query_authorization_3580 = { evidence: entries[2], original_remaining_preserved: row.remaining }; links++;
  } else if (['cron/PERSIST/BEHAVIOR', 'cron/UNI-07/BEHAVIOR'].includes(row.subrequirement_id)) {
    row.writer_contract_3580 = contract; links++;
  } else continue;
  replace(clauses, before, JSON.stringify(row));
} assert.equal(links, 6);
const update = 'Checkpoint3580:independent frozen717 native-generation1/1 and704 five unchanged ACP names5/5,distinct frozen runs,no prior66 rerun,no W6 group increment(61).3570 native Cron page authorization1/1,strict types0/1355;W5 names335 to336/provider10 unchanged. Writer contract audit finds no enforced storage-scoped single-writer guarantee and no explicit multiwriter support contract;3550 cross-process CAS counterexample stays protocol pending,not excluded.630 to633 unique runs/531 clauses/146 to150 queue rows. W4 provider/3490 review pending;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md', 'reviews/remaining-handoff-3360.md']) { const f = join(base, name), h = read(f).split('\n')[0]; replace(f, h, h + '\n\n' + update); }
const handoff = join(base, 'reviews/remaining-handoff-3360.md');
const marker = '## Finished Since3280';
replace(handoff, marker, `## Current Operational State3580

This section supersedes stale pending/no-production wording in historical sections below;all original reds/history retained. No production change is authorized in this continuation. Coordinator20:16's exactly scoped Cron metadata/order and native fallback provider repairs were completed3490 and remain W4 independent-review pending. W6 consumer713 accepted bounded3550,distinct native-generation717 supplement accepted3580. ACP704 five original names accepted3580;old whole11 red retained. No cross-chat sends or goal mutation.

W4 R45 acceptance covers only3300 discovery/state,3380 live pagination and3420 known-gap manifest characterization;those three are no longer pending. It excludes3490 repairs,3440 wire,3500 physical-close characterization and2540/2570 actual providers. Metadata gap3420 is preserved even though later3490 author repair adds six declarations;completeness acceptance stays pending.

Next local evidence:downstream observation refusal for native Cron/AO producer with durable receipt/no retry and explicit query gap. Query source mapping is reviews/automation-query-source-map-3580.md;do not repeat3380/3440/3570. Cross-process writer decision is reviews/cron-writer-contract-3580.md:neither single-writer exclusion nor distributed CAS acceptance is established. Existing migration lock and per-supervisor child map do not enforce a native storage lifetime writer lease. Ask only the concrete support-topology choice when needed;do not implement distributed locks under this evidence scope.

Other actual blockers remain constrained Linux executable/rootfs/config from original owner,physical provider-specific release after refusal,durable domain entity query/retention/watermarks and separately assigned owner repairs. Windows USER_EXCLUDED_NOT_TESTED. Single runner,sparse candidates,>=10GiB before execution/artifact creation;no provider resend,QQ/HTTP work,E04/E05 accounting or E01-E03/8/91 rerun. Goal ACTIVE with executable work remaining.

## Historical Checkpoints Below

${marker}`);
assert.ok(readFileSync(red.log).equals(readFileSync(redCopy))); assert.equal(statSync(red.log).mtimeMs, original.mtime_ms);
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }));
console.log(JSON.stringify({ runs: entries.length, links, queue: queue.length + 1, names: 336, groups: 61 }));
