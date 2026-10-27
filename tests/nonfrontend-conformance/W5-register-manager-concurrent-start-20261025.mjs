import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-manager-concurrent-start-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt); return { artifact, receipt, run,
    manifest: json(run.candidate), types: json(join(artifact, 'focused-types-3810.json')) }; });
for (const c of captures) {
  assert.equal(c.run.exit_code, 0); assert.deepEqual(c.run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(c.run.drift, []);
}
assert.equal(captures[0].types.diagnostics, 1); assert.equal(captures[1].types.diagnostics, 0);
const report = 'reviews/manager-concurrent-start-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_CONCURRENT_MANAGER_START', captures, unique_assertions: 2,
  assertions: captures[1].run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/MAN/BEHAVIOR', 'cron/LIFE/BEHAVIOR', 'cron/CALL/BOUNDARY', 'cron/PERSIST/BOUNDARY',
    'always-on/MAN/BEHAVIOR', 'always-on/LIFE/BEHAVIOR', 'always-on/CALL/BOUNDARY', 'always-on/PERSIST/BOUNDARY'],
  covered: 'Two actual Manager.start calls overlap at original project startup. Cron repeats migration hook and native enumeration twice but constructs/registers one project and shares one held activation read. Original Error/undefined reaches both callers by identity;explicit retry reuses registration/runtime and activates once. Later start adds no activation reads. Native history and marker persist,Gateway effects0. AO constructs each original runtime once;two callers share first held scheduler state restore and successful later-project restore. Error/undefined reaches both callers unchanged;retry restores original first once and reaches second. Successful concurrent calls each log runtime started,while each native scheduler restore is once. Native state bytes/mtime unchanged and one stop log per original project. Success/Error/undefined samples in each of two named tests,not six unique assertions.',
  remaining: 'Single-process Manager orchestration only,not independent Gateway writer CAS,physical process shutdown,timer cancellation instrumentation or multi-host filesystem proof. Cron pre-project migration/enumeration is not coalesced;this test pre-migrates native data and controls migration hook,so it does not execute concurrent migrations or certify their atomicity. Earlier manager-discovery stop-before-held-migration result and original CR13 failed-fire cleanup reds remain open. AO repeated successful-start log is characterized,not a duplicate scheduler defect. Exact Promise identity or general rollback policy is not required. No full lifecycle/config/protocol assembly clause acceptance;Windows USER_EXCLUDED_NOT_TESTED.',
  reuse: 'Existing0830/0930/manager-registration cover concurrent scoped queries and Runtime starts;manager-discovery covers pre-project refusal/stop;ao-manager-start covers sequential later-project refusal/retry and stop. New bounded addition is two public Manager.start callers sharing original underlying project startup. No rerun of those prior controls.',
  fixture_correction: 'Initial a behavior2/2 but strict1/1390 because fixture assigned nonexistent CronConfig.tickIntervalMs;unused runtime property removed. Final b behavior2/2 strict0/1390. Initial frozen source,logs and diagnostic retained;not a product defect.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Concurrent Manager Startup

AUTHOR_EXECUTED_BOUNDED_CONCURRENT_MANAGER_START final b2/2 exit0,${captures[1].manifest.files.length} frozen inputs drift0,current sole-root strict0/1390. Receipt:${captures[1].receipt}.

${result.covered}

${result.remaining}

${result.reuse}

${result.fixture_correction} No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 893); assert.equal(rows('coordination-requests.jsonl').length, 391);
for (const c of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === c.run.run_id).length, 0);
append('runs.jsonl', captures.map(c => ({ ...c.run, receipt: c.receipt, focused_types: c.types, review_report: report, fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-MANAGER-CONCURRENT-START-20261025', report, receipt: captures[1].receipt,
  status: result.status, counts: captures[1].run.counts, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.manager_concurrent_start_20261025, undefined); links++;
  row.manager_concurrent_start_20261025 = { report, receipt: captures[1].receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 8);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 concurrent manager checkpoint:Cron/AO public concurrent starts2/2,strict0/1390,frozen drift0;shared original project startup/reason/retry/native state characterized,initial type1 retained.895 runs/392 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
