import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(author, 'repair615'), read = file => readFileSync(file, 'utf8');
const authorRuns = read(join(cwd, 'docs/plan/nonfrontend-conformance/W6/remediation/runs.jsonl')).trimEnd().split('\n').map(JSON.parse);
const ids = ['provider-public615', 'linux-process615'];
const runs = ids.map(id => { const row = authorRuns.find(row => row.id === id); assert.ok(row); assert.equal(row.exit, 0); return row; });
const originals = runs.map(run => ({ file: run.log, mtime: statSync(run.log).mtime.toISOString(), bytes: readFileSync(run.log) }));
const safe = JSON.parse(read(runs[0].log).split('\n').find(line => line.startsWith('{"status":"EVIDENCE_READY"')));
assert.deepEqual([safe.sends, safe.settlements, safe.attempts, safe.terminal, safe.exactMarker, safe.retries], [1, 1, 1, true, true, 0]);
const linuxText = read(runs[1].log); assert.match(linuxText, /# pass 1\n# fail 0/);
const remoteReceipt = JSON.parse(linuxText.split('\n').find(line => line.startsWith('{"remote":')));
assert.equal(remoteReceipt.exit, 0); assert.equal(remoteReceipt.sourceCorrespondence, true);
const correspondence = JSON.parse(read(join(remoteReceipt.log, '..', 'source-correspondence.json')));
assert.equal(correspondence.observed.length, 7); assert.ok(correspondence.observed.every(row => row.remoteBytesEqual === true));
assert.equal(read(remoteReceipt.log), linuxText.slice(0, linuxText.indexOf('{"remote":')));
const files = ['src/cli/createLocalGateway.ts', 'src/model/ModelRuntime.ts', 'src/model/streaming/streamModel.ts',
  'src/session/storage/ProjectSessionStorage.ts', 'src/gateway/client/InProcessGateway.ts',
  'tests/nonfrontend-conformance/W6-remediation-provider-public-smoke.ts', 'tests/nonfrontend-conformance/W6-native-admission-loader.mjs',
  'tests/nonfrontend-conformance/W6-remediation-linux-process-runner.mjs', ...correspondence.observed.map(row => row.file)];
const comparisons = [...new Set(files)].map(file => ({ file, equal: existsSync(join(cwd, file)) && readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
assert.ok(comparisons.every(row => row.equal));
const providerSpec = read(join(source, 'tests/nonfrontend-conformance/W6-remediation-provider-public-smoke.ts'));
for (const phrase of ['__testModelFactory', 'getPublicHostCapabilities().call("model_stream"', 'cold.restore()', 'await rm(root']) assert.ok(providerSpec.includes(phrase));
const loader = read(join(source, 'tests/nonfrontend-conformance/W6-native-admission-loader.mjs')); assert.ok(loader.includes('{ return value; }'));
const processSpec = read(join(source, 'tests/nonfrontend-conformance/W6-remediation-linux-process.spec.mjs'));
for (const phrase of ['row.birth === identity.birth', 'row.pid === sibling.pid && !row.zombie', 'existsSync(child[key].directory)']) assert.ok(processSpec.includes(phrase));
const entry = { id: 'W5-2560-W6-ENVIRONMENT-615', disposition: 'RECEIVED_REVIEWED_AUTHOR_ENVIRONMENT_EVIDENCE',
  request: 'W6-AUTHORIZED-ENVIRONMENT-615', source, author_runs: runs, comparisons,
  report: 'reviews/w6-environment-615-2560.md',
  provider: { sends: 1, settlements: 1, attempts: 1, terminal: true, marker: true, retries: 0,
    scope: 'Original public model_stream/default local Gateway calls original ModelRuntime through test modelFactory and native accounting/storage; this public host path is not an AgentLoop automation turn.',
    limit: 'Original config revision helper returns raw stableStringify input, not a digest; no checksum evaluation occurred. Real credential held only in process; disk config uses placeholder. Cold native assertions executed by author before owned directory removal, so historical transcript cannot be independently reread now. Exact marker boolean uses includes/regex, not full-string equality. Approval ERR_SQLITE_ERROR remains.' },
  linux: { assertion_count: 1, remote: remoteReceipt.remote, source_file_comparisons: 7, source_correspondence: correspondence,
    scope: 'Original managed spawn/stop on Linux in author-owned read-only network-none Docker container. Resistant inherited process-group orphan becomes absent or nonlive by original PID/birth; unrelated sibling remains live and later stops separately; both original managed directories removed.',
    limit: 'No new SSH/container execution. Remote byte comparison is author receipt, independently reviewed code/log only. ENOENT process identity enumerate warnings persist; test still records usable PID/birth and sibling observations. No nsjail, cgroup delegation, process crash recovery or all-Linux runtime acceptance.' },
  retained: ['provider608 pre-send fixture', 'provider610/612 failed sends', 'Linux609/611/613/614 timeouts and quote fixture failures'],
  independent_behavioral_rerun: false, w5_green_red_recount: false, bounded_w6_groups_unchanged: 43,
  windows: 'USER_EXCLUDED_NOT_TESTED', whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
for (const item of originals) { assert.ok(readFileSync(item.file).equals(item.bytes)); assert.equal(statSync(item.file).mtime.toISOString(), item.mtime); }
let patch = '*** Begin Patch\n';
function add(file, content) { assert.ok(!existsSync(file)); patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function replace(file, before, after) { patch += '*** Update File: ' + file + '\n@@\n' + before.split('\n').map(line => '-' + line).join('\n') + '\n' + after.split('\n').map(line => '+' + line).join('\n') + '\n'; }
add(join(base, entry.report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry));
add(join(base, entry.report), '# W5 W6 Environment Receipt Review 2560\n\nRECEIVED_REVIEWED_AUTHOR_ENVIRONMENT_EVIDENCE. Read-only review of615 provider/Linux command receipts, original specs, loader, selected sources and child logs. No duplicate real request, remote container execution or independent behavioral rerun.\n\nProvider: one author send/terminal/marker, one cold native settlement/attempt, retry0. Original public model_stream calls original ModelRuntime via injected modelFactory. Config helper returns its raw input; disk config placeholder and process-only auth. Cold transcript directory was removed by author, so this review cannot independently reopen it. Marker assertion proves substring presence. Approval ERR_SQLITE_ERROR remains.\n\nLinux: author original managed process1/1; seven author remote source byte comparisons; retained child log exactly matches embedded parent output. Code checks original orphan PID/birth absent or nonlive after stop, sibling stays live, then sibling stops and both registries disappear. Private network-none/read-only container and task path recorded. Process identity ENOENT warnings retained. No independent remote rerun, nsjail/cgroup/crash claim.\n\n' + comparisons.length + ' named current/frozen source/test comparisons pass; this is not full transitive closure. Original logs preserve bytes and mtimes. Historical provider608/610/612 and Linux609/611/613/614 failures remain. W5 greens299/historical41 first reds/31 findings/43 bounded W6 behavioral groups unchanged. Windows user excluded/not tested. Goal active.\n');
const coordination = join(base, 'coordination-requests.jsonl'), last = read(coordination).trimEnd().split('\n').at(-1);
replace(coordination, last, last + '\n' + JSON.stringify({ request_id: entry.id, source_request: entry.request, status: entry.disposition,
  report: entry.report, independent_behavioral_rerun: false, cross_chat_message_sent: false, whole_clause_pass: false }));
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8', maxBuffer: 1024 * 1024 }));
console.log(JSON.stringify({ source_comparisons: comparisons.length, original_logs_preserved: originals.length, rerun: false }));
