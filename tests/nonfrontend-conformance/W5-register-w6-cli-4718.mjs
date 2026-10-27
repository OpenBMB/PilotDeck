import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 728); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 226);
const behaviors = [
  { id: 'cli-native-turn-delivery-912', author: 'cli-native-turn-delivery-909', count: 2, title: 'W6 native turn delivery909', scope: '912 independently replays both 909 schedules. Native host result acknowledgement precedes settle; confirmed delivery drains to one terminal, while rejected delivery yields one result_unknown with Registry still running and no public success terminal. Host success remains exactly once.', remaining: 'Controlled local loop and native storage only; lifecycle interception observes ordering but is not an owner receipt. Tool operation commit/unknown, sidecar final combination, crash recovery and real provider completion remain separate. 907/908 setup failures are retained and excluded.' },
  { id: 'cli-native-tool-barriers-917', author: 'cli-native-tool-barriers-914', count: 2, title: 'W6 native tool barriers914', scope: '917 independently replays both 914 schedules using real local write_file and default stdio sidecar with controlled model. Tool receipt preserves original toolCallId/toolName/operation and file effect; host commit/settle and Registry final delivery remain separately gated. Rejected delivery leaves Registry running/no public success while tool and host success occur once.', remaining: 'Controlled model, local filesystem and stdio child only; no external provider/business send, crash recovery or all-tool completion claim. Tool commit, host commit/settle and Registry delivery remain distinct owners.' },
];
const mappings = [
  { id: 'cli-reconciliation-918', title: 'W6 CLI reconciliation918', file: 'docs/plan/nonfrontend-conformance/W6/remediation/cli-reconciliation-918.json', report: 'docs/plan/nonfrontend-conformance/W6/remediation/cli-reconciliation-918.md', links: 12, facets: [137, 457], scope: 'Reconciles 12 links from existing 914/904/909 and prior receipts across 223 parents/594 facets; no behavior run or production edit.', remaining: 'Mapping only: 137 linked/457 unmapped; no parent or whole-facet acceptance. Existing source owners, W1/W4 barriers and environment suffixes remain authoritative.' },
  { id: 'cli-channel-920', title: 'W6 CLI channel mapping920', file: 'docs/plan/nonfrontend-conformance/W6/remediation/cli-channel-920.json', report: 'docs/plan/nonfrontend-conformance/W6/remediation/cli-channel-920.md', links: 13, facets: [144, 450], scope: 'Reconciles 13 links from existing cli-controls189/server-close136 selected assertions and source correspondence; no behavior run or production edit.', remaining: 'Mapping only: 144 linked/450 unmapped; selected sources and fake adapter receipts do not prove real provider delivery, interactive drain or full channel closure.' },
];
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
for (const spec of behaviors) {
  const root = join(w6, spec.id), receipt = JSON.parse(read(join(w6, spec.id + '.json'))), log = read(join(w6, spec.id + '.log')), candidate = JSON.parse(read(join(root, 'candidate.json')));
  assert.equal(receipt.exit, 0); assert.ok(log.includes(`# tests ${spec.count}`)); assert.ok(log.includes(`# pass ${spec.count}`)); assert.ok(log.includes('# fail 0')); assert.equal(candidate.comparisons.filter(x => !x.current_equal).length, 0);
  const report = `reviews/w6-${spec.id}-4718.md`, structured = `reviews/w6-${spec.id}-4718.json`;
  const evidence = { id: `W5-W6-${spec.id}-4718`, status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', source_wave: 'W6', author_snapshot: spec.author, independent_run: receipt, candidate: receipt.candidateFiles, assertion_count: spec.count, scope: spec.scope, current_candidate_inputs_equal: true, w6_groups_added: 1, remaining: spec.remaining, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  add(join(base, structured), JSON.stringify(evidence, null, 2)); add(join(base, report), `# ${evidence.id}\n\n${evidence.scope}\n\nIndependent ${spec.count}/${spec.count}, exit0/fail0, current candidate inputs equal.\n\n${evidence.remaining}\n\nBounded W6 acceptance only; no whole-clause completion claim.\n`);
  append(join(base, 'runs.jsonl'), { run_id: `W6-${spec.id}-4718`, author: 'W5 nonauthor W6 reviewer', source: evidence.candidate, cwd: evidence.independent_run.cwd, candidate: evidence.candidate, artifact: join(w6, spec.id + '.log'), exit_code: 0, counts: { tests: spec.count, pass: spec.count, fail: 0 }, drift: [], review_report: report, classification: evidence.status, whole_clause_pass: false });
  append(join(base, 'coordination-requests.jsonl'), { request_id: evidence.id, owner: 'Coordinator/W6', status: evidence.status, report, request: `${spec.count}/${spec.count} exact independent assertions; ${evidence.remaining}`, cross_chat_message_sent: false, whole_clause_pass: false });
  append(join(base, 'changes.jsonl'), { id: evidence.id, production: [], new_runs: [evidence.run_id], bounded_w6_groups_added: 1, whole_clause_pass: false });
}
for (const spec of mappings) {
  const evidence = JSON.parse(read(join(cwd, spec.file))); assert.equal(evidence.author_state, 'EVIDENCE_READY'); assert.equal(evidence.new_behavior_runs, 0); assert.equal(evidence.new_production_edits, 0);
  assert.ok(read(join(cwd, spec.report)).includes('No whole-facet') || read(join(cwd, spec.report)).includes('mapping counts')); const report = `reviews/w6-${spec.id}-4718.md`, structured = `reviews/w6-${spec.id}-4718.json`;
  const out = { id: `W5-W6-${spec.id}-4718`, status: 'ACCEPTED_MAPPING_BOUNDED', source_wave: 'W6', author_source: spec.file, author_report: spec.report, new_links: spec.links, new_behavior_runs: 0, new_production_edits: 0, scope: spec.scope, facets: spec.facets, remaining: spec.remaining, whole_clause_pass: false };
  add(join(base, structured), JSON.stringify(out, null, 2)); add(join(base, report), `# ${out.id}\n\n${out.scope}\n\nAuthor JSON verified as EVIDENCE_READY with zero behavior runs and zero production edits. Existing assertions/source correspondence were reused; no mapping behavior was rerun.\n\n${out.remaining}\n\nMapping evidence only; no whole-clause completion claim.\n`);
  append(join(base, 'coordination-requests.jsonl'), { request_id: out.id, owner: 'Coordinator/W6', status: out.status, report, request: `${spec.links} existing-evidence links reconciled with zero behavior reruns; ${out.remaining}`, cross_chat_message_sent: false, whole_clause_pass: false });
  append(join(base, 'changes.jsonl'), { id: out.id, production: [], new_runs: [], mapping_links: spec.links, bounded_w6_groups_added: 0, whole_clause_pass: false });
}
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4718:W6 independent native-turn9122/2 and native-tool9172/2 pass; tool commit, host commit/settle and Registry delivery kept distinct, rejected Registry remains running/unknown. CLI918/920 mappings reused existing assertions with zero behavior reruns.730 runs/388 names/84 W6 groups/230 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 730, names: 388, queue: 230, w6_groups: 84, goal: 'ACTIVE' }));
