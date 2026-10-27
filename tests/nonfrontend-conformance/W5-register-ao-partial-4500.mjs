import assert from 'node:assert/strict';
import { existsSync, readFileSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const read = p => readFileSync(p, 'utf8'), rows = p => read(p).trimEnd().split('\n').map(JSON.parse);
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
assert.equal(rows(join(base, 'runs.jsonl')).length, 705); assert.equal(rows(join(base, 'coordination-requests.jsonl')).length, 206);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-ao-native-partial-4490-a';
const run = JSON.parse(read(join(root, 'receipt.json'))), types = JSON.parse(read(join(root, 'focused-types-3810.json')));
assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, 2); assert.deepEqual(run.drift, []); assert.equal(types.diagnostics, 0);
for (const line of run.passing) assert.ok(read(run.artifact).split('\n').includes(line));
for (const file of JSON.parse(read(run.candidate)).files) assert.ok(readFileSync(join(cwd, file)).equals(readFileSync(join(root, file))), file);
const report = 'reviews/ao-native-partial-4500.md', structured = 'reviews/ao-native-partial-4500.json';
const evidence = { id: 'W5-4500-AO-NATIVE-PARTIAL', status: 'AUTHOR_PARTIAL_STATE_CHARACTERIZATION_PENDING_REVIEW',
  run: { ...run, receipt: join(root, 'receipt.json'), focused_types: types },
  sources: ['src/always-on/storage/DiscoveryPlanStore.ts', 'src/always-on/storage/AlwaysOnEventStore.ts'],
  test: 'tests/nonfrontend-conformance/W5-ao-native-partial-4490.spec.ts',
  proven: 'Actual native plan updateStatus truncation/prefix then EIO rejects exact Error. Same-index second Store upsert queued behind it rejects cold malformed JSON without a second write. Cold read and explicit retry preserve prefix/mtime and refuse recovery-required;only explicit fixture restoration of saved original enables successor,with original ready status. Native event append prefix without newline then EIO rejects exact Error. Next normal append resolves with exact bytes present,but cold reader skips combined malformed line and hides that acknowledged event;later fresh-line event remains readable. Read does not mutate damaged bytes/mtime.',
  reused: '4040 pre-write Markdown/index refusal/registry retirement and0705 malformed-line event query remain distinct;3620 append-port refusal/drain is not native partial append. None rerun.',
  risk: 'Same-index queue recovery clears promise rejection but cannot reconstruct a truncated index. Malformed-line tolerance does not isolate a subsequent successful append from an unterminated damaged tail. Native storage receipt alone therefore cannot prove readable event completeness after partial failure.',
  remaining: 'Controlled exact native destination I/O fault injection only;no actual disk-full/crash/fsync or all schema/platform claims. No runtime/manager/public Gateway query proof for this damaged-tail scenario. No automatic restoration/replay repair authorized;owner must define index recovery and durable event gap contract. Full persistence/observation clauses remain open.',
  production_edits: [], whole_clause_pass: false, local_exhaustion_claimed: false };
let patch = '*** Begin Patch\n';
function replace(file, before, after) { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(l => '-' + l).join('\n') + '\n' + after.split('\n').map(l => '+' + l).join('\n') + '\n'; }
function add(file, data) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + data.trimEnd().split('\n').map(l => '+' + l).join('\n') + '\n'; }
function append(file, values) { const last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(JSON.stringify).join('\n')); }
add(join(base, structured), JSON.stringify(evidence, null, 2));
add(join(base, report), '# W5 AO Native Partial State4500\n\n' + evidence.proven + '\n\n' + evidence.risk + '\n\n' + evidence.remaining + '\n\n4490-a2/2 strict noEmit0/210;captured inputs equal current at registration. These green characterizations retain incomplete durable state rather than certify repair. No canonical/global finding count assigned before owner disposition.706 unique W5 runs/383 selected names/69 W6 groups/207 queue/531 subrequirements/177 detailed parents/provider10/original67 and1096 unchanged. Goal ACTIVE;Windows USER_EXCLUDED_NOT_TESTED.\n');
append(join(base, 'runs.jsonl'), [{ ...run, receipt: join(root, 'receipt.json'), focused_types: types, review_report: report, classification: 'AUTHOR_NATIVE_INDEX_EVENT_PARTIAL_WRITE_CHARACTERIZATION' }]);
const target = ['always-on/PERSIST', 'always-on/CODE', 'always-on/PROJECTION', 'always-on/OBS', 'always-on/UNI-03', 'always-on/UNI-07', 'always-on/UNI-08'];
for (const file of ['clauses.jsonl', 'reviews/remaining-disposition-3720.jsonl']) for (const before of read(join(base, file)).trimEnd().split('\n')) {
  const row = JSON.parse(before), parent = row.parent_id ?? row.subrequirement_id?.replace(/\/[^/]+$/, '');
  if (!target.includes(parent) || (row.subrequirement_id && !row.subrequirement_id.endsWith('/BEHAVIOR'))) continue;
  row.ao_native_partial_4500 = { report, structured, covered: evidence.proven, risk: evidence.risk, remaining: evidence.remaining, whole_clause_pass: false };
  replace(join(base, file), before, JSON.stringify(row));
}
append(join(base, 'coordination-requests.jsonl'), [{ request_id: evidence.id, owner: 'W4;AO storage/observation owner', status: evidence.status, report, request: evidence.risk + ' ' + evidence.remaining, cross_chat_message_sent: false, whole_clause_pass: false }]);
append(join(base, 'changes.jsonl'), [{ id: evidence.id, production: [], new_runs: [run.run_id], w5_runs: 706, selected_w5_green_names: 383, bounded_w6_repaired_groups: 69, queue_rows: 207, whole_clause_pass: false }]);
for (const name of ['status.md', 'handoff.md']) { const file = join(base, name), heading = read(file).split('\n')[0]; replace(file, heading, heading + '\n\nCheckpoint4500:4490 native AO partial index and unterminated event append2/2 strict0/210. Queued index successor refuses damaged state;next acknowledged append bytes are skipped with damaged tail. External restoration is explicit fixture action,not runtime recovery.706 runs/383 names/69 W6 groups/207 queue;goal ACTIVE.'); }
execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 });
console.log(JSON.stringify({ runs: 706, names: 383, queue: 207, goal: 'ACTIVE' }));
