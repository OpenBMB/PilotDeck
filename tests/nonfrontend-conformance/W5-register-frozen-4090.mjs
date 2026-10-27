import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows(join(base, 'runs.jsonl')).length, 673);
const runs = ['r4070-web-http-final-784-a', 'r4070-desktop-file-788-a', 'r3300-desktop-debugger-refusal-4080-a'].map((id, i) => {
  const root = join(artifacts, id), r = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(r.exit_code, i === 2 ? 1 : 0); assert.equal(r.counts.pass, [13, 16, 0][i]); assert.equal(r.counts.fail, i === 2 ? 1 : 0); assert.deepEqual(r.drift, []);
  const manifest = JSON.parse(read(r.candidate));
  for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
  for (const p of r.preserved ?? []) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
  return { ...r, receipt: join(root, 'receipt.json'), review_report: 'reviews/frozen-shutdown-document-4090.md' };
});
const types = JSON.parse(read(join(runs[2].cwd, 'focused-types-3810.json'))); assert.equal(types.diagnostics, 0);
assert.ok(read(runs[2].artifact).includes('Debugger admission failure must release newly installed document listeners'));
const manifest = JSON.parse(read(runs[1].candidate));
for (const file of manifest.files.filter(f => f.startsWith('apps/desktop/src/'))) assert.ok(readFileSync(join(runs[1].cwd, file)).equals(readFileSync(join(runs[2].cwd, file))));
function anchor(path, text) { const line = read(join(cwd, path)).split('\n').findIndex(l => l.includes(text)); assert.ok(line >= 0); return { path, line: line + 1, text }; }
function tap(run) { return read(run.artifact).split('\n').flatMap((text, i) => /^(?:ok |not ok )/.test(text) ? [{ line: i + 1, text }] : []); }
const reviews = [{ id: 'W5-4090-WEB784', status: 'ACCEPTED_EXACT_FROZEN_BOUNDED_HTTP_SHUTDOWN', run: runs[0], tap_anchors: tap(runs[0]),
  source_anchors: [anchor('ui/server/index.js', 'server.close(error => error ? reject(error) : resolve());')],
  proven: 'Source-extracted original startServer with real local HTTP listener and held response seals admission once on repeated controlled signals;dependent terminal/knowledge cleanup and sole exit0 wait original-complete response finish. Exact close refusal logged on both signals,one close/zero cleanup/zero exit. Eleven original startup/knowledge controls pass. Exact7-file frozen/current closure equals;original781 product red0/1 preserved,teardown rejection excluded as second defect.',
  remaining: 'Signals/process.exit and application dependencies controlled;native listener/response and prior knowledge child controls only. No upgraded WebSocket drain,held-response deadline,startup listener/watcher rollback or full native application acceptance. No production edits by W5.', whole_clause_pass: false },
{ id: 'W5-4090-DESKTOP788', status: 'ORIGINAL_NAVIGATION_REPAIR_BOUNDED_GREEN_NEW_CLEANUP_RED_OPEN', run: runs[1], tap_anchors: tap(runs[1]),
  source_anchors: [anchor('apps/desktop/src/filePicker.ts', 'const document = watchPickerDocument(owner);'), anchor('apps/desktop/src/filePicker.ts', 'const alreadyAttached = debuggerApi.isAttached();')],
  proven: 'Exact6-file frozen/current runtime closure equals. Original786 four navigation counterexamples turn green within16/16;main-frame non-in-place navigation and renderer loss/destruction retire held dialog/three DOM query phases,subframe/in-place allowed,original search cleanup/borrowed debugger retained. Seven original assertions reused with EventEmitter fixture slots. Original7860/4 and author789 types0/199 preserved.',
  counterexample: { run: runs[2], focused_types: types, tap_anchors: tap(runs[2]), id: 'W5-W6-DESKTOP-01',
    proven: 'New watcher installs3 listeners before debugger.isAttached outside try/finally. Controlled synchronous original isAttached Error rejects by identity with zero DOM commands/detaches but leaves one did-start-navigation/render-process-gone/destroyed listener each. Test cleans only its EventEmitter afterward. Same desktop production bytes as exact788;strict0/199.' },
  remaining: 'Original navigation repair accepted only for executed cases;new resource rollback gap OPEN,not whole repair-group acceptance. No native Electron/CDP/dialog/filesystem/Windows proof. Already-admitted DOM mutation,attachment replacement and other cleanup failure profiles remain separate;updater source is not this repair.', whole_clause_pass: false }];
let patch = '*** Begin Patch\n';
function replace(file, old, next) { assert.ok(read(file).includes(old)); patch += '*** Update File: ' + file + '\n@@\n' + old.split('\n').map(l => '-' + l).join('\n') + '\n' + next.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/frozen-shutdown-document-4090.jsonl'), reviews.map(JSON.stringify).join('\n'));
add(join(base, 'reviews/frozen-shutdown-document-4090.md'), `# W5 Independent Web784 And Desktop788 Review4090

Web784 ACCEPTED_EXACT_FROZEN_BOUNDED_HTTP_SHUTDOWN after W5-owned independent13/13. ${reviews[0].proven}

${reviews[0].remaining}

Desktop788 ORIGINAL_NAVIGATION_REPAIR_BOUNDED_GREEN_NEW_CLEANUP_RED_OPEN after W5-owned independent16/16. ${reviews[1].proven}

New W5-W6-DESKTOP-01 counterexample4080-a0/1,strict0/199: ${reviews[1].counterexample.proven} No Desktop production edit. Local W6/Coordinator request only;no cross-chat sends. Minimal owner repair is to include synchronous debugger acquisition/query in document-watcher release protection while preserving exact primary reason and borrowed attachment ownership.

${reviews[1].remaining}

Fourteen original author receipts/logs/manifests/types records bytes/mtimes preserved. Original781/786 reds retained;no reruns. Frozen source7/6 files equal current;red4080 desktop sources equal788.676 total W5 runs,358 selected W5 green names:4062 displayed357 omitted original4010 first green;corrected here,three4061 names plus original4010 add4 after354. W6 repaired groups63 to64 for Web only;desktop new cleanup red excludes group-level increment.531 clauses/177 parents/184 queue;76 detailed/101 remaining;provider10/original67/1096 unchanged,goal ACTIVE. Windows USER_EXCLUDED_NOT_TESTED.
`);
append(join(base, 'runs.jsonl'), runs.map((r, i) => ({ ...r, ...(i === 2 ? { focused_types: types, disposition: 'INDEPENDENT_NEW_CLEANUP_COUNTEREXAMPLE' } : { independent_disposition: reviews[i].status }) })));
append(join(base, 'defects.jsonl'), [{ id: 'W5-W6-DESKTOP-01', status: 'OPEN_INDEPENDENT_COUNTEREXAMPLE', owner: 'W6 Desktop;W5 reviewer only', source: 'apps/desktop/src/filePicker.ts',
  summary: 'New document listeners survive synchronous debugger.isAttached refusal before try/finally', report: 'reviews/frozen-shutdown-document-4090.md', first_red: runs[2].run_id,
  evidence: reviews[1].counterexample, production_repair: false, repair_authorized: false, original_global_findings_denominator_unchanged: true, whole_clause_pass: false }]);
append(join(base, 'coordination-requests.jsonl'), reviews.map((review, i) => ({ request_id: review.id, owner: i === 0 ? 'Coordinator/W6 Web' : 'Coordinator/W6 Desktop', status: review.status,
  report: 'reviews/frozen-shutdown-document-4090.md', request: i === 0 ? 'Exact frozen784 independently bounded accepted;retain WebSocket/deadline/startup rollback limits' : 'Original788 navigation cases independently pass16/16;new4080-a0/1 strict0/199 listener rollback failure remains OPEN;owner repair needed,no author acceptance', cross_chat_message_sent: false, whole_clause_pass: false })));
append(join(base, 'changes.jsonl'), [{ id: 'W5-4090-FROZEN-SHUTDOWN-DOCUMENT', new_runs: runs.map(r => r.run_id), production: [], w5_runs: 676,
  selected_w5_green_names: 358, count_correction: '4062 omitted original4010 first green;new4061+3 and4010+1', bounded_w6_repaired_groups: 64, queue_rows: 184,
  new_independent_red: 'W5-W6-DESKTOP-01', whole_clause_pass: false }]);
const update = 'Checkpoint4090:Web784 independently13/13 bounded HTTP shutdown accepted;Desktop788 independently16/16 original navigation cases green,but new4080-a0/1 strict0/199 proves3 document listeners leak on synchronous debugger.isAttached refusal. Same exact desktop bytes;no owner edit.14 original preservation records intact.676 runs/358 W5 names(correct4062 original4010 first green omission)/64 W6 groups(Web only)/184 queue;76 detailed/101 remain,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ runs: 676, names: 358, w6_groups: 64, queue: 184, red: 'W5-W6-DESKTOP-01' }));
