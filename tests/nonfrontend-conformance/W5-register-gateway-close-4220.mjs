import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4210-gateway-close-749-a';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.equal(rows(join(base, 'runs.jsonl')).length, 682);
const run = JSON.parse(read(join(root, 'receipt.json'))); assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 2); assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []);
const manifest = JSON.parse(read(run.candidate)); for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))));
for (const p of run.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
assert.equal(JSON.parse(read(join(authorBase, 'gateway-types751.json'))).summary.diagnostics, 0);
assert.equal(JSON.parse(read(join(authorBase, 'gateway-types750.json'))).summary.diagnostics, 5);
const report = 'reviews/gateway-close-4220.md', status = 'ACCEPTED_EXACT_FROZEN_BOUNDED_CLOSE_IDENTITY';
const review = { id: 'W5-4220-GATEWAY-CLOSE749', status, run: { ...run, receipt: join(root, 'receipt.json') },
  proven: 'Two unchanged original cases with actual InProcessGateway/SessionRouter/AgentHandle and controlled sessions. Repeated close returns same promise,waits held original failed creation,retains exact creation Error;mutated caller sessionKey cannot redirect close to unrelated published session. Reservation clears so explicit saved retry creates fresh close and disposes only saved handle once.',
  remaining: 'Only direct close identity and failed-create retry;reason is captured in source but mutated-reason delivery is not independently asserted. No real model/tool/storage business effects,all interleavings,physical session cleanup or general Gateway/ACP closure acceptance. Author43/43 and dependent75220/20 remain author provenance,not W5 reruns. Author751 strict0/1335 and750 five old-fixture diagnostics retained;no new W5 type run.',
  source: { path: 'src/gateway/client/InProcessGateway.ts', line: 2217, frozen_current_inputs_equal: 586 }, author_records_preserved: 11,
  original_red: 'gateway-close-red7481/2;first unmutated case characterization already green,second genuine red', repaired_group_increment: 1, production_edits: [], whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/gateway-close-4220.json'), JSON.stringify(review, null, 2));
add(join(base, report), `# W5 Gateway Close749 Review4220

${status}. ${review.proven}

W5 frozen candidate4210 independently2/2;586 exact author/current inputs equal before and after. Source diff from red748 is solely admission capture of sessionKey/reason and consistent use through deferred wait,Router/interaction cleanup and final reservation removal. Original test bytes unchanged. Eleven original records including red source/test/log and750/751 type records retain bytes/mtime. Original1/2 stays preserved;no synthetic author43/43 independent acceptance.

${review.remaining}

683 W5 runs/364 selected W5 green names/65 W6 repaired groups/190 coordination rows.116 detailed parents/61 remain;531 clauses/177 parents/provider10/original67 findings and1096 parents unchanged. No production edits or cross-chat sends. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE.
`);
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), review_report: report, independent_disposition: status }]);
append(join(base, 'coordination-requests.jsonl'), [{ request_id: review.id, owner: 'Coordinator/W6 Gateway', status, report,
  request: 'Exact749 bounded close identity independently2/2 accepted;reason delivery,full43/43/dependent752 and general cleanup remain outside opinion', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: review.id, production: [], new_runs: [run.run_id], w5_runs: 683, selected_w5_green_names: 364,
  bounded_w6_repaired_groups: 65, queue_rows: 190, whole_clause_pass: false }]);
const update = 'Checkpoint4220:W6 Gateway749 close identity independently2/2 accepted bounded;586 frozen/current inputs equal,11 original records bytes/mtime intact. Mutated session cannot redirect held creation drain or retain stale reservation;explicit retry disposes saved handle once.683 runs/364 W5 names/65 W6 groups/190 queue;116 detailed/61 remain. TASK01/AO23/desktop reds open,CR16 W4 pending;goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 683, w6_repaired_groups: 65, queue: 190, goal: 'ACTIVE' }));
