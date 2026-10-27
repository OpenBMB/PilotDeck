import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifact = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-state-normalization-20261025-a';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(artifact, 'receipt.json'), run = json(receipt), manifest = json(run.candidate);
const types = json(join(artifact, 'focused-types-3810.json'));
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
const report = 'reviews/ao-state-normalization-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_NATIVE_STATE_NORMALIZATION', receipt, run, types,
  assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['always-on/PERSIST/BEHAVIOR', 'always-on/PERSIST/BOUNDARY', 'always-on/ENTITY/BEHAVIOR', 'always-on/UNI-07/BEHAVIOR'],
  covered: 'Native DiscoveryStateStore only. Seed previous UTC day count9 and original run/plan/cycle/failure/outcome plus unknown optional extension. Next-day cold read resets returned day/count0,drops extension from returned object but preserves exact source bytes/mtime. Original markFireStarted persists admitted run/start/new day/count1 while retaining supported previous outcome/plan/cycle/failure;unknown extension disappears on this write. Cold read equals returned start. Separate five-supported-outcome table validates exact terminal run/time/outcome,executed plan versus omitted lastPlanId,failed3->4 versus all other supported outcomes->0,unchanged budget/start/cycle,and cold normalized equality. Two named assertions,not six table/sample tests.',
  remaining: 'Explicitly requested minimum unproven3250 boundaries now have executed evidence. Unknown extension write-back loss is actual normalization behavior,not an unconditional defect or mandate for extensible persistence. Unsupported enum/counter/date policy remains owner input. No Scheduler gating/fire/model/provider runs,concurrent state mutations,atomic writes,cross-process budgets,multi-file commit,physical crash or all schema/version compatibility proof. Existing0705 exact UTC Scheduler admission and0503 incompatible schema refusals are reused separately;not rerun or accepted transitively. No whole lifecycle/entity/persistence clause acceptance.',
  reuse: 'reviews/ao-state-source-3250.md Minimum Unproven State Boundaries supplied this exact two-step discriminator and compact outcome table. Existing0503-local-a/bb/bq cover cold basics,incompatible schema and Scheduler UTC transition;these tests add read-versus-write extension/budget behavior and explicit terminal counter table only.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 AO State Read And Write Normalization

AUTHOR_EXECUTED_BOUNDED_NATIVE_STATE_NORMALIZATION2/2 exit0,${manifest.files.length} frozen inputs drift0,current sole-root strict0/209. Receipt:${receipt}.

${result.covered}

${result.remaining}

${result.reuse}

No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 899); assert.equal(rows('coordination-requests.jsonl').length, 395);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, focused_types: types, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-AO-STATE-NORMALIZATION-20261025', report, receipt,
  status: result.status, counts: run.counts, whole_clause_pass: false });
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.ao_state_normalization_20261025, undefined); links++;
  row.ao_state_normalization_20261025 = { report, receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 4);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 AO state normalization checkpoint:native read-versus-write/day/extension and five terminal outcomes2/2,strict0/209,drift0;3250 minimum discriminator executed,no Scheduler rerun.900 runs/396 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
