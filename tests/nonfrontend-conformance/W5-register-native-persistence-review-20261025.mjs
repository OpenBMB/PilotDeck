import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from './W5-archive-child-process-20261026.mjs';
import { existsSync, readFileSync, statSync, statfsSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const root = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), root);
const base = join(root, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/private-selected-closure-independent-20261025';
const authorBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const read = file => readFileSync(file, 'utf8'), json = file => JSON.parse(read(file));
const rows = name => read(join(base, name)).trimEnd().split('\n').map(JSON.parse);
assert.equal(rows('runs.jsonl').length, 993); assert.equal(rows('coordination-requests.jsonl').length, 471);
const configs = [
  { key: 'session-selected-format-resume', name: 'format-resume', passes: 1, files: 874,
    predecessor: 'session-selected-cold-resume-fixture2', author: 'session-selected-format-resume',
    commonDelta: ['tests/nonfrontend-conformance/W6-session-selected-native-turn.spec.mjs'], added: [],
    finding: 'Exact full Session/default sidecar/selected HTTP fixture independently1/1. Same30 owner-generated facts wrapped in absent/0 envelopes load without changing source;explicit native upgrade0->1 retains exact backup,logical history,tail sequence/entryId and original tool/turn receipt IDs;second upgrade unchanged. Future2 refuses whole read/append/upgrade and preserves bytes. Separate normal resume process completes followup;original prefix exact and total tool executions1.',
    limits: 'Legacy envelopes are reconstructed around current owner-generated facts,not released historical business schemas. Storage format migration only. Existing initial turn and graceful cross-Node resume are reviewed prefixes with zero extra coverage;no crash/fsync,remote durable idempotency,unresolved-effect reconciliation or business schema/watermark authority.' },
  { key: 'gateway-native-source-watermark', name: 'watermark', passes: 2, files: 872,
    predecessor: 'selected-root-dependencies-fixed', author: 'gateway-native-source-watermark', commonDelta: [],
    added: ['tests/nonfrontend-conformance/W6-gateway-native-source-watermark.spec.mjs'],
    finding: 'Exact actual Gateway/native source fixture independently2/2. Original three metadata facts anchor old pages1,2,3;append4 never advances old cursor;bytes and live writer token remain exact. Changed limit/session and foreign project refuse. New Gateway in same Node refuses old encrypted coordinator cursor,fresh read returns original IDs1..4 with no writer. Closed-file missing anchor,gap1/3 and future2 return exact incomplete reasons/records,without repair writes;fixture explicitly restores original bytes.',
    limits: 'Recorder-generated metadata only;no actual turn/provider. New Gateway is same-process recreation,not cross-Node cursor recovery. Fixture truncation/gap inputs are not an actual retention service. No complete business watermark,arbitrary concurrent rewrites,remote analytics durability or crash guarantee.' },
  { key: 'native-projection-fork', name: 'projection-fork', passes: 2, files: 873,
    predecessor: 'gateway-native-source-watermark', author: 'native-projection-fork-fixture2', commonDelta: [],
    added: ['tests/nonfrontend-conformance/W6-native-projection-fork.spec.mjs'],
    finding: 'Exact final fixture2 independently2/2. Native metadata projection restores authoritative-second from prefix+tail,wrong definition version and foreign anchor;restore changes neither source nor cache,explicit dispose refreshes cache and releases writer. Production Gateway/native fork cuts original two-turn recorder history at sequence2,excludes later turn,preserves parent bytes and carried source entry IDs while retargeting child Session. Parent/child append independently with original chains,distinct session-scoped query event IDs and both writer locks released.',
    limits: 'Same-process metadata/recorder facts,not executed AgentLoop/provider/tool business. Explicit bad caches and source turns are fixture inputs;not all projection codecs/versions,all fork artifacts,live resource cloning,arbitrary concurrency,remote effect or crash recovery. Initial weaker author2/2 excluded;only final fixture2 accepted within scope.' },
];
let patch = '*** Begin Patch\n';
const add = (file, value) => { assert.equal(existsSync(file), false); patch += '*** Add File: ' + file + '\n' + value.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; };
const replace = (file, before, after) => { assert.ok(read(file).includes(before)); patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; };
const append = (name, values) => { const file = join(base, name), last = read(file).trimEnd().split('\n').at(-1); replace(file, last, last + '\n' + values.map(value => JSON.stringify(value)).join('\n')); };
const runs = [], queue = [];
let preservedEntries = 0;
for (const config of configs) {
  const receipt = join(artifacts, config.name, 'receipt.json'), run = json(receipt);
  assert.equal(run.exit_code, 0); assert.equal(run.counts.pass, config.passes); assert.equal(run.counts.fail, 0);
  assert.deepEqual(run.drift, []); assert.deepEqual(run.current_drift, []); assert.deepEqual(run.author_changed, []);
  assert.equal(run.source_files, config.files); assert.equal(rows('runs.jsonl').filter(row => row.run_id === run.run_id).length, 0);
  for (const item of run.preserved) { const stat = statSync(item.file); assert.equal(stat.size, item.size); assert.equal(stat.mtimeMs, item.mtime_ms); preservedEntries++; }
  const beforeDir = join(authorBase, config.predecessor + '-20261025/PilotDeck'), afterDir = run.author;
  const before = json(join(beforeDir, 'candidate-manifest.json')).files, after = json(join(afterDir, 'candidate-manifest.json')).files;
  const commonDelta = before.filter(file => after.includes(file) && !readFileSync(join(beforeDir, file)).equals(readFileSync(join(afterDir, file))));
  assert.deepEqual(commonDelta, config.commonDelta); assert.deepEqual(before.filter(file => !after.includes(file)), []);
  assert.deepEqual(after.filter(file => !before.includes(file)), config.added);
  const report = 'reviews/w6-' + config.key + '-independent-20261025.md';
  const evidencePaths = config.name === 'format-resume' ? ['selected-native-turn/format-upgrade-evidence.json', 'selected-native-turn/recovery-evidence.json']
    : config.name === 'watermark' ? ['snapshot/evidence.json', 'gaps/evidence.json'] : ['projection/evidence.json', 'fork/evidence.json'];
  const evidence = evidencePaths.map(path => ({ path: join(artifacts, config.name, 'runtime', path), value: json(join(artifacts, config.name, 'runtime', path)) }));
  const result = { status: 'INDEPENDENTLY_VERIFIED_BOUNDED_FROZEN_SUFFIX', finding: config.finding, limits: config.limits,
    execution: { ...run, receipt }, evidence, lineage: { predecessor: config.predecessor, common_delta: commonDelta, added: config.added,
      production_delta: [], repeated_prefix_new_coverage: 0 }, whole_clause_pass: false, parent_acceptance: 0 };
  add(join(base, report.replace('.md', '.json')), JSON.stringify(result, null, 2));
  add(join(base, report), '# W5 Independent ' + config.key + '\n\n' + [result.status, config.finding,
    config.files + ' exact frozen inputs current-equal. Original source/log/receipt size+mtime unchanged. No product red-green or production delta.',
    config.limits, 'Single serial W5 runner;no W6/production edit,build/install,external provider/channel/account effect,subagent or cross-chat send. Windows USER_EXCLUDED_NOT_TESTED.',
    '996 runs/474 coordination/73 raw defects/531 clauses;goal ACTIVE;whole_clause_pass=false;parent_acceptance0;local exhaustion not proven.'].join('\n\n') + '\n');
  runs.push({ ...run, receipt, review_report: report });
  queue.push({ request_id: 'W5-W6-' + config.key.toUpperCase() + '-INDEPENDENT-20261025', status: result.status,
    report, receipt, cross_chat_message_sent: false, whole_clause_pass: false, repeated_prefix_new_coverage: 0 });
}
append('runs.jsonl', runs); append('coordination-requests.jsonl', queue);
const env = { ...process.env }; delete env.NODE_OPTIONS;
for (const file of ['W5-review-selected-closure-20261025.mjs', 'W5-register-native-persistence-review-20261025.mjs']) {
  const result = spawnSync(process.execPath, ['--check', 'tests/nonfrontend-conformance/' + file], { env, encoding: 'utf8' }); assert.equal(result.status, 0);
}
const disk = statfsSync(root); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const checkpoint = { runs: 996, coordination: 474, defects: 73, clauses: 531, independent_suffixes: 3, tests: [1, 2, 2],
  frozen_inputs: configs.map(config => config.files), preserved_entries: preservedEntries, current_drift: [],
  repeated_prefix_new_coverage: 0, production_delta: [], syntax_checks: 2, goal_status: 'active', whole_clause_pass: false };
add(join(base, 'reviews/native-persistence-review-checkpoint-20261025.json'), JSON.stringify(checkpoint, null, 2));
for (const name of ['status.md', 'handoff.md']) {
  const file = join(base, name), first = read(file).split('\n')[0];
  replace(file, first, '2026-10-25 stable persistence suffix independent review:format-resume1/1,Gateway native source-watermark2/2,native projection/fork fixture2 2/2;874/872/873 inputs current-equal,no production delta,prefixes deduplicated.996 runs/474 queue/73 defects/531 clauses;goal ACTIVE;whole_clause_pass=false.\n\n' + first);
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
console.log(JSON.stringify(checkpoint));
