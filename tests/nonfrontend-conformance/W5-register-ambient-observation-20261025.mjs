import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const captures = ['a', 'b'].map(suffix => { const artifact = join(artifacts, 'r3300-automation-ambient-observation-20261025-' + suffix);
  const receipt = join(artifact, 'receipt.json'), run = json(receipt); return { artifact, receipt, run, manifest: json(run.candidate), types: json(join(artifact, 'focused-types-3810.json')) }; });
assert.equal(captures[0].run.exit_code, 1); assert.equal(captures[0].run.counts.fail, 2); assert.equal(captures[0].types.diagnostics, 7);
assert.equal(captures[1].run.exit_code, 0); assert.deepEqual(captures[1].run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.equal(captures[1].types.diagnostics, 0);
for (const c of captures) assert.deepEqual(c.run.drift, []);
const report = 'reviews/automation-ambient-observation-20261025.md';
const result = { status: 'AUTHOR_EXECUTED_BOUNDED_AMBIENT_CORRELATION_CHARACTERIZATION', captures, unique_assertions: 2,
  assertions: captures[1].run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  clauses: ['cron/UNI-02/BEHAVIOR', 'cron/UNI-05/BEHAVIOR', 'cron/PROJECTION/BOUNDARY',
    'always-on/UNI-02/BEHAVIOR', 'always-on/UNI-05/BEHAVIOR', 'always-on/PROJECTION/BOUNDARY'],
  covered: 'Actual native Cron create/update/stale conflict and standalone AO apply compare ambient-only with explicit sink. Ambient records retain caller trace/span/session/run/operation/request and common producer sequence,while entityChange identifies original task/apply child. Explicit sink takes precedence,no ambient record;it constructs domain project/session/run correlation with fresh trace/span and no original request/operation. Cron uses a fresh producer per task observation. Native task revision0->1 and conflict unchanged bytes,AO parent native events versus Gateway child .apply mapping,cycle active and override/close cleanup all exact. Two named tests each contain two branch samples;not four independent names.',
  remaining: 'Characterizes optional sink precedence and correlation,not a new unconditional product defect. Original observation owner must decide whether ambient call causality or domain session/run identity is authoritative and whether explicit sink should retain request linkage. No live Gateway request context or remote trace propagation/full identity matrix,durable query receipt/watermark or native event-gap policy acceptance. Existing explicit-sink refusal/shared-query results reused separately. Cron stale callback rewrites equal JSON and may change mtime;only stop after post-conflict baseline is byte+mtime stable.',
  fixture_correction: 'Initial a0/2:wrong stale-conflict mtime invariant and wrong parent-event=Gateway-child runId assumption. Seven strict diagnostics included inference and native eventStore Port omitting readEvents. Final b moves mtime baseline after conflict,checks parent+.apply child identity,annotates native runtime/home and uses original AlwaysOnEventStore concrete read. Final2/2 strict0/1382;original a source/log/type failures retained as fixture mistakes,not defects.',
  whole_clause_pass: false, parent_acceptance: 0 };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Ambient Automation Observation

AUTHOR_EXECUTED_BOUNDED_CHARACTERIZATION final b2/2 exit0,${captures[1].manifest.files.length} frozen inputs drift0,current sole-root strict0/1382. Receipt:${captures[1].receipt}.

${result.covered}

${result.remaining}

${result.fixture_correction} No production/W6/cross-chat/external writes,subagents,new finding or goal mutation. Original67/1096 and71 raw defects unchanged;Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false;W4 review pending.
`);
assert.equal(rows('runs.jsonl').length, 889); assert.equal(rows('coordination-requests.jsonl').length, 388);
for (const c of captures) assert.equal(rows('runs.jsonl').filter(row => row.run_id === c.run.run_id).length, 0);
append('runs.jsonl', captures.map(c => ({ ...c.run, receipt: c.receipt, focused_types: c.types, review_report: report, fixture_correction: result.fixture_correction })));
append('coordination-requests.jsonl', [{ request_id: 'W5-AUTOMATION-AMBIENT-OBSERVATION-20261025', report, receipt: captures[1].receipt,
  status: result.status, original_owner_input: result.remaining, counts: captures[1].run.counts, whole_clause_pass: false }]);
let links = 0;
for (const before of read(join(base, 'clauses.jsonl')).trimEnd().split('\n')) {
  const row = JSON.parse(before); if (!result.clauses.includes(row.subrequirement_id)) continue;
  assert.equal(row.automation_ambient_observation_20261025, undefined); links++;
  row.automation_ambient_observation_20261025 = { report, receipt: captures[1].receipt, assertions: result.assertions,
    original_remaining_preserved: row.remaining, whole_clause_pass: false };
  replace(join(base, 'clauses.jsonl'), before, JSON.stringify(row));
}
assert.equal(links, 6);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 ambient observation checkpoint:Cron/AO ambient versus explicit sink2/2,strict0/1382,drift0;caller correlation versus domain identity/parent-child events characterized,owner contract remains. Initial fixture0/2/type7 retained.891 runs/389 queue/71 raw defects/531 clauses;original67/1096;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
