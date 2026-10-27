import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), w6 = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 718); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 216);
const specs = [
  { id: 'web-http-854', count: 24, groups: 2, title: 'W6 Web 854', scope: 'web-http-853 author 24 assertions; original840/844 plus plugin, native HTTP/ws drain,1001 and refusal controls', source: ['tests/nonfrontend-conformance/W6-remediation-web-plugin-ws.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-web-upgrade-drain.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-web-startup-http.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-web-http-drain.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-web-knowledge-process.spec.mjs'], check: line => /^(ok 1 - W6 Web|ok 2 - W6 Web|ok 14 - W6 plugin|ok 15 - W6 plugin|ok 16 - W6 plugin|ok 17 - W6 plugin|ok 18 - W6 Web|ok 19 - W6 Web|ok 20 - W6 Web|ok 21 - W6 Web|ok 22 - W6 Web|ok 23 - W6 Web|ok 24 - W6 Web|ok (3|4|5|6|7|8|9|10|11|12|13) - original Web)/.test(line), remaining: 'Private controlled Web paths only. startServer/selected candidate closure is bounded; plugin upstream, full installed Web process, PTY, permanent hung peer/deadline, Windows and other external resources remain unproved.' },
  { id: 'gateway-qq-860', count: 23, groups: 1, title: 'W6 QQ 860', scope: 'gateway-qq-858 author 23 assertions; private loopback QQ token/socket/generation/send/stop/refusal controls', source: ['tests/nonfrontend-conformance/W6-remediation-qq-native-body.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-qq-send-drain.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-qq-generation.spec.mjs'], check: line => /^ok \d+ - (QQ|W6 QQ)/.test(line), remaining: 'Strictly private loopback and controlled HTTP/token/socket dependencies; no real QQ channel, external send, credential or provider acceptance.' },
  { id: 'a2a-wait-866', count: 10, groups: 1, title: 'W6 A2A wait 866', scope: 'a2a-wait-864 author 10 assertions retaining original837/833/762 and continuation; guarded wait/cancel, repeat, append and shutdown controls', source: ['tests/nonfrontend-conformance/W6-remediation-a2a-wait-cancel-success.spec.ts', 'tests/adapters/a2a/B-remediation-runtime-admission.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-a2a-wait-cancel.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-a2a-cancel-repeat.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-a2a-server-append.spec.ts'], check: line => /^ok \d+ - /.test(line), remaining: 'Controlled local A2A/server and persistence fixtures; no external network, provider, deployment or W1 facts API claim.' },
];
const entries = [];
for (const spec of specs) {
  const root = join(w6, spec.id), receipt = JSON.parse(read(join(w6, spec.id + '.json'))), log = read(join(w6, spec.id + '.log')), candidate = JSON.parse(read(join(root, 'candidate.json')));
  assert.equal(receipt.exit, 0); const passing = log.split('\n').filter(spec.check); assert.equal(passing.length, spec.count, spec.id); assert.ok(log.includes(`# tests ${spec.count}`)); assert.ok(log.includes(`# pass ${spec.count}`)); assert.ok(log.includes('# fail 0'));
  assert.ok(candidate.comparisons.every(c => c.current_equal === true), spec.id);
  const report = `reviews/w6-${spec.id}-4710.md`, structured = `reviews/w6-${spec.id}-4710.json`;
  const evidence = { id: `W5-W6-${spec.id}-4710`, status: 'ACCEPTED_EXACT_FROZEN_BOUNDED', source_wave: 'W6', author_snapshot: spec.id, independent_run: receipt, candidate: receipt.candidateFiles, assertion_count: spec.count, passing, scope: spec.scope, covered_sources: spec.source, current_candidate_inputs_equal: true, w6_groups_added: spec.groups, remaining: spec.remaining, whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
  entries.push({ evidence, report, structured });
}
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, value) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); }
for (const { evidence, report, structured } of entries) {
  add(join(base, structured), JSON.stringify(evidence, null, 2));
  add(join(base, report), `# ${evidence.id}\n\n${evidence.scope}. Independent ${evidence.assertion_count}/${evidence.assertion_count} author assertions pass with exit0/fail0 and current candidate inputs equal.\n\n${evidence.remaining}\n\nW6 independent bounded acceptance only; no whole-clause or provider/environment completion claim.\n`);
  append(join(base, 'runs.jsonl'), { run_id: `W5-${evidence.id}`, author: 'W5 nonauthor W6 reviewer', source: evidence.candidate, cwd: evidence.independent_run.cwd, candidate: evidence.candidate, artifact: join(w6, evidence.author_snapshot + '.log'), exit_code: evidence.independent_run.exit, counts: { tests: evidence.assertion_count, pass: evidence.assertion_count, fail: 0 }, passing: evidence.passing, drift: [], review_report: report, classification: evidence.status, whole_clause_pass: false });
  append(join(base, 'coordination-requests.jsonl'), { request_id: evidence.id, owner: 'Coordinator/W6', status: evidence.status, report, request: `${evidence.assertion_count}/${evidence.assertion_count} exact frozen independent assertions; ${evidence.remaining}`, cross_chat_message_sent: false, whole_clause_pass: false });
  append(join(base, 'changes.jsonl'), { id: evidence.id, production: [], new_runs: [`W5-${evidence.id}`], bounded_w6_groups_added: evidence.w6_groups_added, whole_clause_pass: false });
}
const summary = entries.map(x => `${x.evidence.author_snapshot}:${x.evidence.assertion_count}/${x.evidence.assertion_count}`).join(',');
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + `\n\nCheckpoint4710:W6 independent ${summary};all exit0/fail0,private or controlled scopes and current candidate inputs equal. Added three bounded groups (web HTTP/WS,QQ private loopback,A2A wait/cancel);no W1/API or whole-clause claim.721 runs/388 names/75 W6 groups/219 queue;goal ACTIVE.`); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 721, names: 388, queue: 219, w6_groups: 75, goal: 'ACTIVE' }));
