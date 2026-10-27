import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 721); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 219);
const specs = [
  { id: 'http-session-unknown-877', author: 'http-session-unknown-875', count: 2, groups: 1, title: 'W6 HTTP875', scope: '877 independently replays the 875 report: two real local production HTTP entry paths persist original AGENT_LOOP_RESULT_UNKNOWN and end delivery without replay.', remaining: 'Private local production entry/control path only; no external provider/channel or full deployment acceptance.' },
  { id: 'gateway-qq-882', author: 'gateway-qq-880', count: 34, groups: 1, title: 'W6 QQ880', scope: '882 independently covers the latest QQ 880 author set: native socket lifecycle, inbound generation 872, original 878, body/send drain and replacement generation controls.', remaining: 'Private loopback and controlled HTTP/token/socket dependencies only; no real QQ send, credentials or external channel claim.' },
  { id: 'gateway-bluebubbles-889', author: 'gateway-bluebubbles-887', count: 23, groups: 1, title: 'W6 BlueBubbles887', scope: '889 independently replays 887 BlueBubbles native body/admission/drain/stop plus channel adapter assembly, with current candidate inputs equal.', remaining: 'Private controlled channel fixtures only. The frozen 887 candidate included Weixin dependencies; current 889 differs from that frozen candidate in src/adapters/channel/wecom/WeComChannel.ts and src/adapters/channel/weixin/WeixinChannel.ts. These are recorded as separate frozen/current scopes, not merged into one same-HEAD result; no real BlueBubbles send.' },
  { id: 'gateway-weixin-893', author: 'gateway-weixin-891', count: 27, groups: 1, title: 'W6 Weixin891', scope: '893 independently replays 891 Weixin dispatch errors, lifecycle/generation, preparation drain and all 27 author assertions.', remaining: 'Private controlled Weixin channel fixtures only; no real Weixin send, credential, provider or deployment acceptance.' },
];
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
for (const spec of specs) {
  const root = join(w6, spec.id), receipt = JSON.parse(read(join(w6, spec.id + '.json'))), log = read(join(w6, spec.id + '.log')), candidate = JSON.parse(read(join(root, 'candidate.json')));
  assert.equal(receipt.exit, 0); assert.ok(log.includes(`# tests ${spec.count}`)); assert.ok(log.includes(`# pass ${spec.count}`)); assert.ok(log.includes('# fail 0')); assert.equal(candidate.comparisons.filter(x => !x.current_equal).length, 0);
  const report = `reviews/w6-${spec.id}-4712.md`, structured = `reviews/w6-${spec.id}-4712.json`;
  const evidence = { id: `W5-W6-${spec.id}-4712`, status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', source_wave: 'W6', author_snapshot: spec.author, independent_run: receipt, candidate: receipt.candidateFiles, assertion_count: spec.count, scope: spec.scope, current_candidate_inputs_equal: true, w6_groups_added: spec.groups, remaining: spec.remaining, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  add(join(base, structured), JSON.stringify(evidence, null, 2));
  add(join(base, report), `# ${evidence.id}\n\n${evidence.scope}\n\nIndependent ${spec.count}/${spec.count}, exit0/fail0, current candidate inputs equal.\n\n${evidence.remaining}\n\nBounded W6 acceptance only; no whole-clause completion claim.\n`);
  append(join(base, 'runs.jsonl'), { run_id: `W6-${spec.id}-4712`, author: 'W5 nonauthor W6 reviewer', source: evidence.candidate, cwd: evidence.independent_run.cwd, candidate: evidence.candidate, artifact: join(w6, spec.id + '.log'), exit_code: 0, counts: { tests: spec.count, pass: spec.count, fail: 0 }, drift: [], review_report: report, classification: evidence.status, whole_clause_pass: false });
  append(join(base, 'coordination-requests.jsonl'), { request_id: evidence.id, owner: 'Coordinator/W6', status: evidence.status, report, request: `${spec.count}/${spec.count} latest independent frozen assertions; ${evidence.remaining}`, cross_chat_message_sent: false, whole_clause_pass: false });
  append(join(base, 'changes.jsonl'), { id: evidence.id, production: [], new_runs: [evidence.run_id], bounded_w6_groups_added: spec.groups, whole_clause_pass: false });
}
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4712:W6 latest independent HTTP8772/2,QQ88234/34,BlueBubbles88923/23,Weixin89327/27;all exit0/fail0/current-equal. BlueBubbles887 frozen vs current889 Weixin/Wecom dependency drift recorded separately,not merged. Private/controlled scopes only;no real sends.725 runs/388 names/79 W6 groups/223 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 725, names: 388, queue: 223, w6_groups: 79, goal: 'ACTIVE' }));
