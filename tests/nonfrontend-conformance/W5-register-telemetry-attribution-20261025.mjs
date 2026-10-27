import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const privateRoot = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-telemetry-attribution-20261025';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
const receipt = join(privateRoot, 'receipt.json'), run = json(receipt), candidate = json(run.candidate);
assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0 });
assert.deepEqual(run.drift, []); assert.deepEqual(run.author_changed, []);
assert.deepEqual(run.current_drift, ['src/composition/HttpModuleClient.ts']);
assert.deepEqual(run.red_green_delta, ['src/telemetry/collector.ts']);
for (const file of candidate.files) assert.ok(readFileSync(join(candidate.author, file)).equals(readFileSync(join(candidate.candidate, file))), file);
for (const item of run.preserved) { assert.equal(statSync(item.file).mtimeMs, item.mtime_ms); assert.equal(statSync(item.file).size, item.size); }
const report = 'reviews/w6-telemetry-attribution-independent-20261025.md';
const result = { status: 'INDEPENDENT_BOUNDED_TELEMETRY_ATTRIBUTION_REPAIR', reviewed_request: 'W6-TELEMETRY-ATTRIBUTION-20261025',
  receipt, run, assertions: run.passing.map(line => line.replace(/^ok \d+ - /, '')),
  covered: 'Both original public entries trackFeatureUsed/trackFeatureLoopStage independently2/2. Each native collector/sender HTTP batch preserves seven explicit reserved attribution fields over conflicting metadata. Second event keeps canonical module/owner/loop/outcome defaults while optional executionKind/phase/errorCategory remain absent despite metadata. Provider/nested extension retained;caller metadata unchanged;analytics.v2/feature_used exact. Same frozen fixtures originally0/2,only collector changed;source sanitizes a new metadata object before removing seven reserved names.',
  remaining: 'Finite local property precedence and omission only. Controlled private receiver,not independently released schema or version compatibility;no full metadata/event validation,historical restore migration,durable dedup/query,fsync/crash or platform effects. All five TYPES facets remain open. Author original wire1/1 and strict0/1335 are provenance only,not independently rerun here. Prior W5 stable-wire4/4 executes older collector and remains historical after this delta;no silent current refresh. HttpModuleClient current delta excluded.',
  source_match: { inputs: 768, current_delta: run.current_drift, selected_equal: ['src/telemetry/collector.ts', 'src/telemetry/sender.ts', 'tests/nonfrontend-conformance/W6-telemetry-attribution.spec.mjs'] },
  whole_clause_pass: false, parent_acceptance: 0 };
for (const file of result.source_match.selected_equal) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(candidate.candidate, file))), file);
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, value) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + JSON.stringify(value)); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), `# W5 Telemetry Attribution Independent Review

INDEPENDENT_BOUNDED_TELEMETRY_ATTRIBUTION_REPAIR. Original2/2 independently green,exit0,fail/cancel/skip0;768 frozen inputs drift0,red and author sources/receipts/logs bytes+mtime unchanged. Private serial runner,tsx cache disabled,>=10GiB. Receipt:${receipt}.

${result.covered}

${result.remaining}

No production/W6/cross-chat/external writes,subagents,install or goal mutation. Supplemental W6 finding has no new original defect ID;W5 original67/1096 and71 raw defects unchanged. Windows USER_EXCLUDED_NOT_TESTED;goal ACTIVE;whole_clause_pass=false.
`);
assert.equal(rows('runs.jsonl').length, 888); assert.equal(rows('coordination-requests.jsonl').length, 387);
assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
append('runs.jsonl', { ...run, receipt, review_report: report });
append('coordination-requests.jsonl', { request_id: 'W5-W6-TELEMETRY-ATTRIBUTION-INDEPENDENT-20261025', reviewed_request: result.reviewed_request,
  report, receipt, status: result.status, counts: run.counts, whole_clause_pass: false });
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 telemetry attribution checkpoint:W6 original two entries independently2/2,768 frozen inputs drift0,red/author unchanged;seven reserved explicit fields win,optional defaults remain absent. Older wire collector historical,current HttpModuleClient excluded.889 runs/388 queue/71 raw defects/531 clauses;original67/1096;multiwriter required;CR13/AO30/event gap retained;no production/W6/cross-chat writes;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
