import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 959); assert.equal(rows('coordination-requests.jsonl').length, 448);
const groups = [
  { name: 'cron-gateway-process-cas-20261025', suffixes: ['a'], selected: 'a',
    covered: 'Two independent createLocalGateway processes on one private home/project each await ready and start actual ProjectAutomationBundle/CronManager. Public cronList reads revision0. Winner public cronUpdate holds original native write under root SQLite lock;loser public cronUpdate cannot finish and third lock cannot steal live owner. Release yields winner updated=true and loser explicit conflict. Both public lists and cold native store retain winner/revision1;history empty,submits0,one runtime per process. Both bundles/local Gateways dispose and worker exits0 are joined.1/1 strict0/1491.',
    remaining: 'Same-host local filesystem upgraded writers,one project,one update each,future task. Local in-process public Gateway facade,not HTTP/WebSocket transport or actual model/channel task execution. Native write held through test wrapper;not syscall/crash/power-loss test. R57/R58/R59 and Manager process case reused separately,original3550 preserved. No whole current behavior/physical provider acceptance or independent review.',
    clauses: ['cron/CALL/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/PERSIST/BEHAVIOR', 'cron/UNI-03/BEHAVIOR'] },
  { name: 'cron-trace-enabled-query-20261025', suffixes: ['a', 'b'], selected: 'b',
    covered: 'Actual public Gateway with PILOTDECK_STORAGE_ROOT enabled and shared original RuntimeEntityStore performs native future-task create/update. Two original cron.task facts remain live;default filtered query exposes runtime-live/runtime-trace and requires source selection. Explicit trace source returns durable/unavailable with runtime_entity_history_unavailable and runtime_entity_producer_coverage_unavailable. Cold Gateway public cronList retains after/revision1 while both entity sources return no records/unavailable. Task bytes/mtime unchanged by queries,cold composition and list;history empty,submits0. b1/1 strict0/1491.',
    remaining: 'a0/1 and one type diagnostic are excluded fixture failure:required CronUpdateInput.schedule omitted. a frozen test/log/receipt retained. b supplies supported schedule. No actual model turn,trace delivery/cursor eviction test or invented durable replay requirement. Domain native task authority and optional observational trace are distinct. AO producer gap remains source-mapped,not newly behavior-tested. No canonical defect/production repair.',
    source_mapping: 'Current TraceStore does implement per-producer internal cursor bounds/count/first/last and detects trace_entity_cursor_history_lost;do not interpret3580 retention/watermark gap as absence of all cursor watermarks. Those bounds concern retained observation envelopes,not business commit receipts or complete domain history. EntitySourcePage has durability/completeness/reasons/nextCursor,no aggregate domain commit watermark. createEntityQuery selects one source. Default CLI pilotdeck.ts gives automation entityStore only;ProjectAutomationBundle forwards it to managers;Cron Runtime/Fire and DiscoveryFire construct separate observations on that sink. createStoredRuntimeObservation trace fanout is for Gateway turn observation. Default resolver registers session transcript,live store,optional trace and model stats;SessionEntitySource types omit native Cron/AO types. No native task/run/state/plan/cycle/event adapter in this resolver. Source correspondence only for AO.',
    clauses: ['cron/ENTITY/BEHAVIOR', 'cron/UNI-02/BEHAVIOR', 'cron/UNI-06/BEHAVIOR'] },
];
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
const runs = [];
for (const group of groups) {
  group.report = 'reviews/' + group.name + '.md'; group.whole_clause_pass = false;
  group.runs = group.suffixes.map(suffix => {
    const folder = join(artifacts, 'r3300-' + group.name + '-' + suffix), receipt = join(folder, 'receipt.json');
    const run = json(receipt), focused_types = json(join(folder, 'focused-types-3810.json'));
    const selected = suffix === group.selected;
    assert.equal(run.exit_code, selected ? 0 : 1); assert.deepEqual(run.drift, []);
    assert.equal(focused_types.diagnostics, selected ? 0 : 1);
    assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
    const registered = { ...run, receipt, focused_types, review_report: group.report,
      evidence_classification: selected ? 'AUTHOR_EXECUTED_BOUNDED' : 'EXCLUDED_FIXTURE_FAILURE_RETAINED' };
    runs.push(registered); return registered;
  });
  add(join(base, group.report.replace('.md', '.json')), JSON.stringify(group, null, 2));
  add(join(base, group.report), `# W5 ${group.name}\n\n${group.covered}\n\n${group.remaining}\n\n${group.source_mapping ?? 'User multiwriter requirement explicit;expectedRevision fences independent process writers. No repeat topology question.'}\n\n${group.runs.map(run => 'Receipt:' + run.receipt).join('\n\n')}\n\n962 runs/450 coordination/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;no production/W6 edit or cross-chat send;goal ACTIVE;whole_clause_pass=false.\n`);
}
append('runs.jsonl', runs);
append('coordination-requests.jsonl', groups.map(group => ({ request_id: 'W5-' + group.name.toUpperCase(), report: group.report,
  status: 'AUTHOR_EXECUTED_BOUNDED_OWNER_REVIEW_PENDING', receipts: group.runs.map(run => run.receipt),
  whole_clause_pass: false, cross_chat_message_sent: false })));
const links = new Map();
for (const group of groups) for (const id of group.clauses) links.set(id, group);
let matched = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before), group = links.get(row.subrequirement_id); if (!group) continue;
  matched++; assert.equal(row.gateway_cas_trace_20261025, undefined);
  row.gateway_cas_trace_20261025 = { report: group.report, original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(matched, 7);
add(join(base, 'reviews/local-checkpoint-20261025-0515.md'), '# W5 Local Checkpoint 959\n\nW5-check-checkpoint-20261025-0515.mjs passed at959 runs/448 coordination/73 raw defects/531 clauses. Two run IDs each once,3/3 and1/1 native Skills assertions,2 strict roots diagnostics0/251,2 scripts syntax,26 frozen file comparisons,11 support source size/mtime entries,25 exact source anchors and7 existing local link files. AO31/AO32 fixed/red preservation passed. No behavior rerun,whole-clause acceptance or local exhaustion conclusion. Later Gateway/trace records advance counts separately.\n');
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 two independent local Gateway public Cron CAS1/1 strict0/1491,winner revision1/loser conflict/two worker exits0;enabled trace query b1/1 strict0/1491,cold native task retained but durable entity history unavailable.a unsupported missing-schedule fixture0/1/type1 retained.962 runs/450 queue/73 defects/531 clauses;no production edit;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
