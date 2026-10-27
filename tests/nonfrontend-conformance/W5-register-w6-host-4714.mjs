import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 725); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 223);
const specs = [
  { id: 'gateway-wecom-897', author: 'gateway-wecom-895', count: 5, groups: 1, title: 'W6 WeCom895', scope: '897 independently replays WeCom895: four immediate/timer batch mapper/command rejection recovery assertions plus late replaced-socket close protection.', remaining: 'Private controlled WeCom fixtures only; no real account/platform send, media, physical socket close, business drain or post-await identity guarantee. Original894 four red assertions remain historical.' },
  { id: 'sdk-run-history-903', author: 'sdk-run-history-901', count: 7, groups: 1, title: 'W6 Gateway history901', scope: '903 independently replays unchanged E-phase1-run-history 7/7: missing first/middle/tail/all gaps, independent observers/cursors, concurrent watermark append and authenticated local WebSocket SDK project output.', remaining: 'Query/pagination/watermark and SDK projection evidence only. Live snapshot/event join, post-read invalidation and W1/W4 operation commit/settle/delivery barrier remain separate; candidate-only SDK protocol generation succeeded.' },
  { id: 'cli-host-barriers-906', author: 'cli-host-barriers-904', count: 3, groups: 1, title: 'W6 native host904', scope: '906 independently replays the three selected native reload metadata/close-before-restore controls: metadata committed during old-owner drain, old writer closed before replacement, and failed replacement rollback before explicit retry.', remaining: 'Native local filesystem/storage with injected hooks only. Metadata acknowledgement is a narrow observation/control drain and is not business tool commit, settle, delivery acknowledgement or full drain proof; no crash, multi-process or external provider claim.' },
];
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
for (const spec of specs) {
  const root = join(w6, spec.id), receipt = JSON.parse(read(join(w6, spec.id + '.json'))), log = read(join(w6, spec.id + '.log')), candidate = JSON.parse(read(join(root, 'candidate.json')));
  assert.equal(receipt.exit, 0); assert.ok(log.includes(`# tests ${spec.count}`)); assert.ok(log.includes(`# pass ${spec.count}`)); assert.ok(log.includes('# fail 0')); assert.equal(candidate.comparisons.filter(x => !x.current_equal).length, 0);
  if (spec.id === 'sdk-run-history-903') assert.equal(receipt.sdkProtocolBuild?.exit, 0);
  const report = `reviews/w6-${spec.id}-4714.md`, structured = `reviews/w6-${spec.id}-4714.json`;
  const evidence = { id: `W5-W6-${spec.id}-4714`, status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', source_wave: 'W6', author_snapshot: spec.author, independent_run: receipt, candidate: receipt.candidateFiles, assertion_count: spec.count, scope: spec.scope, current_candidate_inputs_equal: true, w6_groups_added: spec.groups, remaining: spec.remaining, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  add(join(base, structured), JSON.stringify(evidence, null, 2));
  add(join(base, report), `# ${evidence.id}\n\n${evidence.scope}\n\nIndependent ${spec.count}/${spec.count}, exit0/fail0, current candidate inputs equal.\n\n${evidence.remaining}\n\nBounded W6 acceptance only; no whole-clause completion claim.\n`);
  append(join(base, 'runs.jsonl'), { run_id: `W6-${spec.id}-4714`, author: 'W5 nonauthor W6 reviewer', source: evidence.candidate, cwd: evidence.independent_run.cwd, candidate: evidence.candidate, artifact: join(w6, spec.id + '.log'), exit_code: 0, counts: { tests: spec.count, pass: spec.count, fail: 0 }, drift: [], review_report: report, classification: evidence.status, whole_clause_pass: false });
  append(join(base, 'coordination-requests.jsonl'), { request_id: evidence.id, owner: 'Coordinator/W6', status: evidence.status, report, request: `${spec.count}/${spec.count} exact independent assertions; ${evidence.remaining}`, cross_chat_message_sent: false, whole_clause_pass: false });
  append(join(base, 'changes.jsonl'), { id: evidence.id, production: [], new_runs: [evidence.run_id], bounded_w6_groups_added: spec.groups, whole_clause_pass: false });
}
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4714:W6 independent WeCom8975/5,GatewayHistory9037/7,NativeHost9063/3;all exit0/fail0/current-equal. Host metadata ack/close-before-restore remains bounded observation,not business commit/settle/delivery drain.728 runs/388 names/82 W6 groups/226 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 728, names: 388, queue: 226, w6_groups: 82, goal: 'ACTIVE' }));
