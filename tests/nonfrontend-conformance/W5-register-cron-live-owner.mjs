import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const base = join(process.cwd(), 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-live-owner-20261024';
const read = path => readFileSync(path, 'utf8');
const manifest = JSON.parse(read(join(root, 'candidate-v3.json')));
const mac = JSON.parse(read(join(root, 'mac-final/receipt.json')));
const red = JSON.parse(read(join(root, 'red/receipt.json')));
const verification = JSON.parse(read(join(root, 'verification.json')));
assert.equal(mac.exit_code, 0); assert.equal(mac.counts.pass, 23);
assert.equal(red.exit_code, 1); assert.equal(red.counts.fail, 3);
assert.deepEqual(verification.drift, []); assert.deepEqual(verification.diagnostics, []);
const linuxCounts = Object.fromEntries([...read(join(root, 'linux.log')).matchAll(/^# (tests|pass|fail|cancelled|skipped) (\d+)$/gm)].map(match => [match[1], Number(match[2])]));
assert.deepEqual(linuxCounts, { tests: 23, pass: 23, fail: 0, cancelled: 0, skipped: 0 });
const linux = { run_id: 'W5-CRON-LIVE-OWNER-linux', exit_code: 0, signal: null, counts: linuxCounts,
  cwd: '/data2/liyishan/pilotdeck-nonfrontend-20261024/W5/cron-live-owner',
  node: 'v22.23.1', platform: 'linux', artifact: join(root, 'linux.log'), candidate: join(root, 'candidate-v3.json'),
  command: ['/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node', '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...manifest.tests],
  execution_exit_observed: true, timestamps: 'Not captured; no retrospective execution timestamp supplied',
  environment: { W5_ARTIFACT_ROOT: 'storage', TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0' } };
const id = 'W5-CRON-LIVE-OWNER-20261024', report = 'reviews/cron-live-owner-20261024.md';
const entry = { id, status: 'AUTHOR_REPAIRED_FROZEN_SUCCESSOR_W4_REVIEW_PENDING', report,
  production: manifest.production, tests: [manifest.tests[0]], candidate: join(root, 'candidate-v3.json'),
  previous_candidate_preserved: manifest.previous_candidate_preserved,
  red: join(root, 'red/receipt.json'), green: [join(root, 'mac-final/receipt.json'), join(root, 'linux-receipt.json')],
  actual_red: ['live running rewritten result_unknown', 'duplicate interrupted history', 'legacy migration lost concurrent edit'],
  ownership: 'Task SQLite transaction from preclaim through terminal completion; startup/recovery/stop skip live owner',
  source_files: 603, focused_type_diagnostics: 0, w4_independent_acceptance: false, whole_clause_pass: false,
  external_port_request: null, cross_chat_message_sent: false };
const w6 = { request_id: 'W5-W6-1645-NATIVE-READONLY-20261024', status: 'SOURCE_IDENTITY_GAP_RESOLVED_BEHAVIOR_PENDING_NATIVE_INPUT_BLOCKED',
  report: 'reviews/w6-readonly-1645-native-20261024.md', audit: join(root, 'w6-readonly-audit.json'),
  identity: 'Actual Port records captured before clone; instanceId explicitly compared', native: 'Only current file list and unreliable exit capture; no independent run',
  original_trace_events: [237,239,241,248,250,253,256], native_physical_release: 'NOT_ACCEPTED',
  behavior_runs: 0, w6_writes: 0, prior31_rerun: false, whole_clause_pass: false, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
function add(path, content) { patch += `*** Add File: ${path}\n` + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) {
  const previous = read(path).trimEnd().split('\n').at(-1);
  assert.ok(!read(path).includes('"' + id + '"'));
  patch += `*** Update File: ${path}\n@@\n-${previous}\n+${previous}\n` + rows.map(row => '+' + JSON.stringify(row)).join('\n') + '\n';
}
add(join(root, 'linux-receipt.json'), JSON.stringify(linux, null, 2));
add(join(root, 'linux-correspondence.json'), JSON.stringify({ archive_files_including_macos_metadata: 1393, drift: [], exit_code: 0,
  method: 'Python tarfile byte comparison of each regular archive member after execution', dependency_boundary: 'Linux workspace node_modules borrowed read-only' }, null, 2));
add(join(base, 'reviews/cron-live-owner-20261024.json'), JSON.stringify(entry, null, 2));
append(join(base, 'changes.jsonl'), [entry]);
append(join(base, 'runs.jsonl'), [red, mac, linux].map(run => ({ ...run, classification: run.exit_code ? 'PRESERVED_ACTUAL_COUNTEREXAMPLE' : 'AUTHOR_FROZEN_SUCCESSOR_EVIDENCE', whole_clause_pass: false, review_report: report })));
append(join(base, 'coordination-requests.jsonl'), [{ ...entry, request_id: id,
  request: 'Coordinator arrange W4 independent review of separate live-owner successor; earlier storage candidate remains unchanged.' }, w6]);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  patch += `*** Update File: ${path}\n@@\n-${first}\n+${first}\n+\n+2026-10-24 Cron live-owner continuation: actual prior-candidate red0/3 retained; task execution ownership and current-record migration repaired; separate candidate-v3 macOS23/23 + Linux23/23, types0, inputs603 drift0. Earlier W4 storage candidate unchanged. W4 successor review pending. W6 1645 actual-Port source gap resolved, behavior pending; native startup closure/exit still insufficient, no W6 rerun. See ${report} and ${w6.report}.\n`;
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
