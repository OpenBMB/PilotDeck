import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 973); assert.equal(rows('coordination-requests.jsonl').length, 459);
const executions = ['a', 'b'].map(suffix => {
  const dir = join(artifacts, 'r3300-retired-runtime-shared-error-20261025-' + suffix);
  const receipt = join(dir, 'receipt.json'), run = json(receipt), types = json(join(dir, 'focused-types-3810.json'));
  assert.equal(run.exit_code, 0); assert.deepEqual(run.counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 });
  assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, suffix === 'a' ? 7 : 0); assert.equal(types.sources, 1429);
  assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  return { ...run, receipt, focused_types: types, evidence_classification: suffix === 'a'
    ? 'PRESERVED_BEHAVIOR_PASS_FIXTURE_TYPE_FAILURE' : 'AUTHOR_EXECUTED_DISTINCT_RETIRED_DISPOSALS_SHARED_ERROR' };
});
const final = executions[1], candidate = json(final.candidate);
for (const file of candidate.files) assert.ok(readFileSync(join(root, file)).equals(readFileSync(join(final.cwd, file))), file);
const diagnostic = JSON.parse(read(final.artifact).split('\n').find(line => line.startsWith('# W5_SHARED_RETIREMENT_ERROR ')).slice('# W5_SHARED_RETIREMENT_ERROR '.length));
assert.deepEqual(diagnostic, { generations: 3, disposals: [1, 2, 3], failures: 2, sameErrorIdentity: true,
  repeatedAggregateIdentity: true, oldStates: ['retired', 'retired'], replacementState: 'disposed', shutdownWaitedForSecondRetirement: true });
const report = 'reviews/retired-runtime-shared-error-20261025.md';
const result = { status: final.evidence_classification, executions, diagnostic, frozen_inputs: candidate.files.length,
  covered: 'Current actual local Gateway publishes three distinct runtime generations through two public reloadExtensions calls. Gen1 cleanup fails before shutdown;gen2 cleanup remains held during shutdown;both reject with the exact same original Error object. Healthy gen3 disposal is reached but shutdown remains pending until gen2 releases. Shutdown rejects AggregateError.errors=[originalError,originalError],preserving two distinct disposal failures despite identical Error identity. Repeated dispose returns the same AggregateError,provider disposal order remains[1,2,3],old runtime states remain retired,new runtime is disposed,and later resolve refuses.',
  reuse: 'Prior W6 historical unchanged-fixture independent red1/3->fixed3/3 establishes the one-retired-failure repair. This adds current multiple-disposal cardinality and distinct-promise/same-Error coverage;it does not rerun the historical candidate or confer current whole-closure acceptance.',
  fixture_history: 'a behavior1/1 but strict7/1429:optional reloadExtensions admission and void|Promise disposal typing were missing in the new fixture. b adds assertion and Promise.resolve normalization only;behavior1/1 and strict0/1429. Original a source,receipt,log and diagnostics preserved;no product red or production repair.',
  remaining: 'Borrowed provider cleanup barriers only;no model stream/complete,remote provider/channel/account effects,physical process refusal recovery or forced resource release. One host/macOS current emitted closure725 inputs with borrowed read-only dependencies. No W6/production edits,build/install,subagent,cross-chat send or parent acceptance. Windows USER_EXCLUDED_NOT_TESTED.',
  whole_clause_pass: false, local_exhaustion_proven: false };
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
add(join(base, report), '# W5 Multiple Retired Disposals Sharing Error\n\n' + [result.covered,
  'Final b1/1 strict0/1429;725 frozen inputs current-equal.', result.reuse, result.fixture_history, result.remaining,
  '975 runs/460 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.'].join('\n\n') + '\n');
append('runs.jsonl', executions.map(run => ({ ...run, review_report: report })));
append('coordination-requests.jsonl', [{ request_id: 'W5-RETIRED-RUNTIME-SHARED-ERROR-20261025', status: result.status,
  report, receipt: final.receipt, cross_chat_message_sent: false, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 current multiple retired failures:two distinct disposals throwing same Error retained twice in AggregateError;healthy third runtime drained once,shutdown waits,repeat same failure identity.Final b1/1 strict0/1429,725 frozen inputs equal;first fixture type errors preserved.975 runs/460 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false;local exhaustion not proven.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 2 * 1024 ** 2 }));
console.log(JSON.stringify({ runs: 975, coordination: 460, frozen_inputs: candidate.files.length, diagnostic }));
