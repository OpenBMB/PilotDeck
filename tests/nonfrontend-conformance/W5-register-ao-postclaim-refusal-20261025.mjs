import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-postclaim-state-refusal-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const candidate = json(run.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(artifact, file))), file);
const report = 'reviews/ao-postclaim-state-refusal-20261025.md';
const clauses = ['always-on/CALL/BOUNDARY', 'always-on/LIFE/BOUNDARY', 'always-on/PERSIST/BOUNDARY'];
const result = { status: 'AUTHOR_EXECUTED_POSTCLAIM_STATE_REFUSAL_CHARACTERIZATION', receipt, run, types,
  frozen_inputs: candidate.files.length, clauses, whole_clause_pass: false,
  covered: 'One assertion with exact Error/undefined schedules. Actual Scheduler admits through fresh under-lock gates,then native markFireStarted persists run/start/budget1. Fourth original state read belongs to queued clearDormant and is held/refused with native lock present. Public Scheduler.stop shares promise and waits original tick;late tick is disabled. Tick rejects a new AlwaysOnError internal with original message or literal undefined;stop fulfills,lock releases,no Fire. Native state bytes remain unchanged after claim. Explicit fresh Scheduler retry blocks daily_budget before new UUID or Fire;budget remains1.',
  remaining: 'Controlled native-state read refusal at exact postclaim stage,not partial write,lock-release failure or real filesystem permissions. Inner cause identity is not preserved by Scheduler wrapping;this records current behavior without inventing error-identity or budget-refund policy. No model/Gateway,timer timing,OS crash,AO cross-process coordination or whole persistence/lifecycle acceptance. AO31/32 original greens not rerun;their W4 review remains separate.' };
assert.equal(rows('runs.jsonl').length, 927); assert.equal(rows('coordination-requests.jsonl').length, 418);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += `*** Add File: ${file}\n` + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += `*** Update File: ${file}\n@@\n` + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO Postclaim State Refusal\n\n${result.covered}\n\n1/1 strict0/${types.sources};${candidate.files.length} frozen inputs drift0. Receipt:${receipt}.\n\n${result.remaining}\n\n928 runs/419 coordination rows/73 raw defects/531 clauses;original67/1096 unchanged;Windows USER_EXCLUDED_NOT_TESTED;no production edit;goal ACTIVE.\n`);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-POSTCLAIM-STATE-REFUSAL-20261025', report, receipt, status: result.status, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_postclaim_state_refusal_20261025, undefined); links++;
  row.ao_postclaim_state_refusal_20261025 = { report, receipt, assertion: run.passing, status: result.status,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 3);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO postclaim state-refusal checkpoint:1/1 strict0/1366,Error/undefined after committed budget1;stop joins original tick/lock releases,no Fire,cold retry daily_budget. Manager independent-project drains2/2,partial-state public startup1/1,SDK initialization reentry independent1/1 retained.928 runs/419 queue/73 defects/531 clauses;no production edit;AO31/32 pendingW4;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
