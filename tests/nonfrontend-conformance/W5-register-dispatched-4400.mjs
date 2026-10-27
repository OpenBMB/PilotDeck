import assert from 'node:assert/strict';
import { copyFileSync, existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse), json = p => JSON.parse(read(p));
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 696); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 199);
const ids = ['web-profile-813', 'sdk-concurrent-818', 'gateway-qq-825', 'gateway-qq-original-825'];
const runs = ids.map((id, i) => {
  const root = join(artifacts, 'W5/r4390-' + id + '-a'), r = json(join(root, 'receipt.json'));
  assert.equal(r.exit_code, 0); assert.equal(r.counts.pass, [4, 8, 6, 5][i]); assert.deepEqual(r.drift, []);
  assert.deepEqual(r.current_drift, i === 3 ? ['tests/nonfrontend-conformance/W6-remediation-qq-send-drain.spec.ts'] : []);
  for (const file of json(r.candidate).files) {
    if (i === 3 && file === r.original_test_overlay.file) assert.ok(readFileSync(r.original_test_overlay.source).equals(readFileSync(join(root, file))));
    else assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  }
  for (const p of r.preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  for (const line of r.passing) assert.ok(read(r.artifact).split('\n').includes(line));
  return { ...r, receipt: join(root, 'receipt.json') };
});
const author = join(artifacts, 'W6/remediation'), retainedRedInputs = [];
for (const [id, files, root] of [
  ['sdk-concurrent-806', ['packages/sdk/src/client.ts', 'tests/nonfrontend-conformance/W6-remediation-sdk-concurrent-return.spec.ts'], runs[1].cwd],
  ['gateway-qq-red821', ['src/adapters/channel/qq/QQChannel.ts', 'tests/nonfrontend-conformance/W6-remediation-qq-send-drain.spec.ts'], runs[2].cwd],
]) for (const file of files) {
  const original = join(author, id, file), copy = join(root, 'original-input-' + retainedRedInputs.length); assert.ok(!existsSync(copy));
  copyFileSync(original, copy); retainedRedInputs.push({ original, copy, mtime_ms: statSync(original).mtimeMs });
}
const types = ['sdk-types819', 'gateway-qq-types826'].map(id => { const path = join(author, id + '.json'), receipt = json(path);
  assert.equal(receipt.exit, 0); assert.equal(receipt.summary.diagnostics, 0); assert.equal(receipt.noEmit, true);
  return { path, receipt, independently_rerun: false, scope: 'Author strict noEmit provenance only;not independent full dependency closure' };
});
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0, path + ':' + text); return { path, line: line + 1, text }; }
const report = 'reviews/dispatched-consumers-4400.md', structured = 'reviews/dispatched-consumers-4400.jsonl';
const reviews = [
  { id: 'W5-4400-WEB813', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_WEB_CONSUMER', runs: [runs[0]], repaired_group_increment: 0,
    proven: 'Four original Web consumer tests independently pass. Actual selected shared parser result enters original source-extracted Web config/router functions;binding endpoints/definitions retained,default base/limit and explicit request overrides respected,project-selected config used before validation,public runtime excludes raw fields. Fatal profile structure returns503/MODULE_WEB_PROFILE_INVALID before upstream call;knowledge-core input retains identity and missing SOP management prerequisites remain501.8 frozen/current inputs equal.',
    remaining: 'VM source-extracted router and controlled Express/upstream only. W1 producer API semantics/normalization/schema acceptance reserved to W7;using real producer here does not independently accept it. Existing9 transport assertions in author81313/13 are author provenance,not this4/4 run. No full Express/StaffDeck/runtime effect or HTTP811 terminal acceptance.',
    anchors: [anchor('ui/server/routes/modules.js', 'function withModuleWebProfileSettings(config)'), anchor('ui/server/routes/modules.js', 'const configFor = req => withModuleWebProfileSettings')], whole_clause_pass: false },
  { id: 'W5-4400-SDK818', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_SDK_RETURN', runs: [runs[1]], repaired_group_increment: 1,
    proven: 'Unchanged806 test body independently turns two retired-permission schedules green on818;active callback and original decision still once. Held stream:public return closes once before stream release,late permission neither mirrored nor published and pending next done. Held admitted mirror:return waits original append,then no callback/publication. Result remains original-session result_unknown;one stream read/no business replay. Five original mirror/dispose/abandonment controls independently pass,total8/8.20 frozen/current inputs equal;generator writes three original protocol sources into W5 candidate only.',
    remaining: 'Controlled transport/store/MCP endpoints;not native socket/provider release or cancellation of permission callback already admitted. Arbitrary simultaneous next and failed initialization races remain outside scope. Mirror refusal remains best-effort,no durable success inferred. Author819 strict0/317 provenance only.',
    anchors: [anchor('packages/sdk/src/client.ts', 'if (this.done || !this.stream)'), anchor('packages/sdk/src/client.ts', 'await this.mirrorEvent(mapped);')], whole_clause_pass: false },
  { id: 'W5-4400-QQ825', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_QQ_SEND_STOP', runs: runs.slice(2), repaired_group_increment: 2,
    proven: 'Exact original821 five-test file overlaid only in W5 candidate passes5/5;final825 six named tests separately pass6/6. Group/direct held successful fetch and held failed response body:stop shares cached promise,waits original send/body,one POST/exact synthetic payload/header/identity,no replay. Retired stop closes only original bot and cannot close replacement. Close refusal still waits original admitted send,refuses late send and preserves exact shared original Error. Source captures bot before deferred call,registers pending per bot synchronously and finally drains on close refusal.12 final frozen/current inputs equal;original overlay differs only at the explicitly retained old test. qqbot-gateway protocol source unchanged from821.',
    remaining: 'Connect/fetch/socket/timers controlled;zero real channel sends. Original13 gateway generation/protocol tests remain author825 provenance and existing prior bounded evidence,not W5 rerun19/19. Positive response-body release,physical WebSocket close,request deadline,overlapping start,old incoming turn/permission continuation and chunked-reply restart identity remain open. Author826 strict0/1371 provenance only.',
    anchors: [anchor('src/adapters/channel/qq/QQChannel.ts', 'private readonly pendingSends'), anchor('src/adapters/channel/qq/QQChannel.ts', 'finally { await Promise.allSettled'), anchor('src/adapters/channel/qq/QQChannel.ts', 'pending.add(task);')], whole_clause_pass: false },
];
for (const r of reviews) { r.production_edits = []; r.original_global_findings_denominator_unchanged = true; r.cross_chat_message_sent = false; }
for (const p of retainedRedInputs) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), reviews.map(r => JSON.stringify({ ...r, retained_red_inputs: retainedRedInputs, author_type_provenance: types })).join('\n'));
add(join(base, report), '# W5 Dispatched Consumer Review4400\n\nCoordinator23:46 priority dispatch813/818/825 executed serially in W5 candidates.807 already registered4360 and not rerun.\n\n' + reviews.map(r => r.id + ' ' + r.status + '\n\n' + r.proven + '\n\n' + r.remaining).join('\n\n') + '\n\nOriginal SDK8061pass/2fail and QQ8210/5 logs/receipts/manifests retained byte/mtime;four original production/test inputs separately retained. No first-red overwrite or other-owner edits. W1 producer acceptance remains W7. Native external independent evidence remains missing and unchanged. Windows USER_EXCLUDED_NOT_TESTED.\n\n696 to700 unique W5 runs,376 selected W5 names unchanged. W6 groups66 to69:SDK one andQQ two;Web consumer projection no repair-group increment.531 clauses/177 detailed parents/202 queue/provider10/original67 and1096 unchanged. Goal ACTIVE;no parent/global acceptance or local exhaustion.\n');
append(join(base, 'runs.jsonl'), runs.map((r, i) => ({ ...r, review_report: report, independent_disposition: reviews[i < 2 ? i : 2].status })));
append(join(base, 'coordination-requests.jsonl'), reviews.map(r => ({ request_id: r.id, owner: 'Coordinator/W6 consumer;W7 W1 producer separately', status: r.status, report,
  request: r.proven + ' Limits: ' + r.remaining, cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-4400-DISPATCHED-CONSUMERS', new_runs: runs.map(r => r.run_id), production: [], w5_runs: 700, selected_w5_green_names: 376,
  bounded_w6_repaired_groups: 69, repaired_group_delta: { web: 0, sdk: 1, qq_send_drain: 1, qq_stop_identity: 1 }, queue_rows: 202, detailed_parents: 177, whole_clause_pass: false }]);
const update = 'Checkpoint4400:23:46 dispatched813 Web consumer4/4,818 SDK8/8,825 QQ final6/6 plus exact821 original5/5 independently bounded accepted.8/20/12 frozen-current inputs equal,two new production first-reds preserved. W1 producer acceptance reserved W7;QQ only controlled fetch/no real sends.700 runs/376 W5 names/69 W6 groups/202 queue/177 detailed;external gaps/original67/1096 retained,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 700, w6_groups: 69, queue: 202, goal: 'ACTIVE', w1_producer_accepted: false, real_channel_sends: 0 }));
