import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation'), artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3); assert.equal(rows(join(base, 'runs.jsonl')).length, 683);
const runs = ['a', 'b', 'c'].map(suffix => {
  const root = join(artifacts, 'r3300-cron-native-tools-4230-' + suffix), run = JSON.parse(read(join(root, 'receipt.json')));
  assert.equal(run.exit_code, suffix === 'c' ? 0 : 1); assert.deepEqual(run.drift, []);
  if (suffix === 'c') { const manifest = JSON.parse(read(run.candidate)); for (const file of manifest.files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file)))); }
  return { ...run, receipt: join(root, 'receipt.json'), ...(suffix === 'c' ? { focused_types: JSON.parse(read(join(root, 'focused-types-3810.json'))) } : {}),
    interpretation: suffix === 'a' ? 'Fixture overly strict own-undefined shape equality;not product defect' : suffix === 'b' ? 'Fixture incorrectly expected conflict mtime unchanged;store always rewrites matched task;not product defect' : 'Corrected native contract assertion1/1' };
});
assert.equal(runs[2].focused_types.diagnostics, 0);
const report = 'reviews/cron-native-tools-4240.md', evidence = { id: 'W5-4240-CRON-NATIVE-TOOLS', status: 'AUTHOR_EXECUTED_BOUNDED', runs,
  proven: 'Actual native runtime.getTools executes all six tools with original native project storage. Context binds project despite extra caller field;create infers origin cli/session and persists absolute delay. Update commits revision1,stale CAS preserves semantic bytes/revision. Run-now persists a second once task at now while retaining original recurring schedule/identity. Missing run-now/stop explicit results,delete/repeated delete and cold empty store exact. After stop all five mutation tools refuse without bytes/mtime change;list remains readable.1/1 strict0/1354.',
  remaining: 'Runtime not started or gateway-bound;run-now started means accepted immediate task,not actual turn dispatch or completion. Active stop/abort and transport already have separate named evidence. Direct tool.execute bypasses ToolRuntime schema/permission enforcement. Conflict may rewrite identical native bytes/mtime;no no-write conflict guarantee. CR16 exact update behavior still awaits W4 review.',
  production_edits: [], whole_clause_pass: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, 'reviews/cron-native-tools-4240.json'), JSON.stringify(evidence, null, 2));
add(join(base, report), `# W5 Cron Native Tools4240

${evidence.proven}

${evidence.remaining}

Original cron-control-port forwarding case reused as source context,not rerun91-suite. AO history2290/2330 already cover exact reader/catalog refusal,title/text projection and retirement;no redundant execution. New4230-a fails own-undefined cold shape equality;4230-b then fails invented unchanged-conflict-mtime expectation. Both full original candidates/logs retained. Correction compares JSON-persisted values and revision;stopped mutation refusal still asserts exact bytes/mtime.4230-c is the sole accepted green. No production change or new product-defect count.

686 unique W5 runs/365 selected green names/191 coordination rows;116 detailed parents/61 remain.65 W6 repaired groups/provider10/original67 findings and1096 parents unchanged. TASK01/AO23/desktop reds remain open. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE,no parent/global acceptance or local-exhaustion claim.
`);
const targets = ['cron/CALL', 'cron/LIFE', 'cron/PERSIST', 'cron/CONF', 'cron/UNI-03', 'cron/UNI-08'];
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) { const row = JSON.parse(before); if (!targets.some(id => row.subrequirement_id === id + '/BEHAVIOR')) continue; row.cron_native_tools_4240 = evidence; replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row)); }
const index = join(base, 'reviews/remaining-disposition-3720.jsonl');
for (const before of read(index).trimEnd().split('\n')) { const row = JSON.parse(before); if (!targets.includes(row.parent_id)) continue; row.cron_native_tools_4240 = { report, coverage: evidence.proven, remaining: evidence.remaining, whole_clause_pass: false }; replace(index, before, JSON.stringify(row)); }
append(join(base, 'runs.jsonl'), runs.map(r => ({ ...r, review_report: report })));
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4', status: evidence.status, report,
  request: 'Review native six-tool durable composition,run-now admission and stopped mutation refusal only;no actual dispatch,full ToolRuntime or parent acceptance', cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: runs.map(r => r.run_id), w5_runs: 686, selected_w5_green_names: 365,
  bounded_w6_repaired_groups: 65, queue_rows: 191, whole_clause_pass: false }]);
const update = 'Checkpoint4240:native Cron six-tool public composition4230-c1/1 strict0/1354 covers context project/origin,cold delay/update/CAS,run-now separate once without original schedule change,missing stop/run,delete and stopped mutation bytes/mtime refusal. Fixture shape/matched-store-mtime attempts a/b preserved;no new product defect.686 runs/365 W5 names/65 W6 groups/191 queue;116 detailed/61 remain,goal ACTIVE.';
for (const name of ['status.md', 'handoff.md']) { const path = join(base, name), heading = read(path).split('\n')[0]; replace(path, heading, heading + '\n\n' + update); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 686, queue: 191, names: 365, goal: 'ACTIVE' }));
