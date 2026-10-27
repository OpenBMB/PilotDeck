import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao31-ao32-repair-controls-20261025-b';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const run = json(join(artifact, 'receipt.json')), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 6); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const file of json(run.candidate).files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))));
const repair = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/authorized-ao31-ao32-20261025';
const test = 'tests/nonfrontend-conformance/W5-ao31-ao32-repair-controls-20261025.spec.ts';
const dest = join(repair, 'controls-b', test); mkdirSync(dirname(dest), { recursive: true }); copyFileSync(join(root, test), dest);
const report = 'reviews/ao32-locked-controls-successor-20261025.md';
const result = { status: 'AUTHOR_CONTROL_SUCCESSOR_PENDING_W4', receipt: join(artifact, 'receipt.json'), run, types,
  correction: 'Initial control a blocked dormant state during pre-lock read and could detect full capacity in pre-lock cycle lookup;it did not discriminate fresh under-lock revalidation. b holds the second state read before native snapshot with discovery lock asserted present,then mutates dormancy or fills active cycle. Release proves under-lock fresh gate/capacity rejection,budget remains0,controlled fires0,and lock releases. Stop case also starts while second read is held under lock. Fourth new control proves stop joins a held failing locked read. Initial a and original tests remain unchanged in frozen artifacts;no production change between a/b.',
  covered: 'b6/6 includes two reused normalization/outcome controls plus four lock-stage controls;strict0/1369,drift0. Same four scenario names repeated,not four new unique requirements.',
  remaining: 'AO31/AO32 AUTHOR_FIXED_PENDING_W4;no independent review or all-gate/lease/UTC/crash/cross-process AO state assertion. Current fixed production equals earlier frozen repair;controls-b is additional fixture,not replacement of frozen fixed test. Original reds and original denominators preserved.',
  whole_clause_pass: false };
assert.equal(rows('runs.jsonl').length, 910); assert.equal(rows('coordination-requests.jsonl').length, 403);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO32 Lock-Stage Control Successor\n\n${result.correction}\n\n${result.covered}\n\n${result.remaining}\n\nReceipt:${result.receipt}. 911 runs/404 coordination rows/73 defects/531 clauses;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt: result.receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO32-LOCKED-CONTROLS-20261025', finding: 'W5-AO-32', report,
  status: result.status, request: 'Use controls-b to review actual under-lock gate/capacity stage;control a retained with corrected evidence limit.', whole_clause_pass: false });
for (const name of ['defects.jsonl', 'clauses.jsonl']) for (const before of read(join(base, name)).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!(name === 'defects.jsonl' ? ['W5-AO-31','W5-AO-32'].includes(row.id) : row.ao31_ao32_author_repair_20261025)) continue;
  row.ao32_locked_controls_successor_20261025 = { report, receipt: result.receipt, whole_clause_pass: false };
  replace(join(base, name), before, JSON.stringify(row));
}
for (const name of ['status.md','handoff.md']) {
  const file = join(base,name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO32 controls-b checkpoint:holds second native read under actual lock before dormant/capacity/stop changes;6/6 strict0,drift0. Initial a retained with explicit pre-lock coverage limit;production unchanged,AO31/32 AUTHOR_FIXED_PENDING_W4.911 runs/404 queue/73 defects/531 clauses;Cron independent-process CAS mandatory;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
