import assert from 'node:assert/strict';
import { execFileSync } from './W5-archive-child-process-20261026.mjs';
import { readFileSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';
const base = join(process.cwd(), 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/cron-multiwriter-20261024';
const read = path => readFileSync(path, 'utf8');
const local = JSON.parse(read(join(root, 'local-receipt.json')));
const verification = JSON.parse(read(join(root, 'verification.json')));
assert.equal(local.exit_code, 0); assert.equal(local.counts.pass, 19);
assert.deepEqual(verification.drift, []); assert.deepEqual(verification.diagnostics, []);
const linuxLog = join(root, 'linux.log');
const counts = Object.fromEntries([...read(linuxLog).matchAll(/^# (tests|pass|fail|cancelled|skipped) (\d+)$/gm)].map(match => [match[1], Number(match[2])]));
assert.deepEqual(counts, { tests: 19, pass: 19, fail: 0, cancelled: 0, skipped: 0 });
const linux = { run_id: 'W5-CRON-MULTIWRITER-20261024-LINUX', exit_code: 0, signal: null, counts,
  cwd: '/data2/liyishan/pilotdeck-nonfrontend-20261024/W5/cron-multiwriter',
  node: 'v22.23.1', platform: 'linux', artifact: linuxLog, candidate: join(root, 'candidate.json'),
  command: ['/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node', '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000', 'tests/nonfrontend-conformance/W5-cron-multiwriter.spec.ts', 'tests/cron/cron-editing.spec.ts'],
  environment: { W5_ARTIFACT_ROOT: 'storage', TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0' },
  execution_exit_observed: true, timestamps: 'Not captured; no retrospective execution timestamp supplied' };
const id = 'W5-CRON-MULTIWRITER-20261024';
const report = 'reviews/cron-multiwriter-20261024.md';
const entry = { id, status: 'AUTHOR_REPAIRED_FROZEN_W4_REVIEW_PENDING', report,
  product_decision: 'SUPPORT_NATIVE_MULTI_PROCESS_WRITERS', resolves_decision_requests: ['W5-3580-CRON-WRITER-CONTRACT', 'W5-3550'],
  production: ['src/cron/storage/CronStoreLock.ts', 'src/cron/storage/CronTaskStore.ts', 'src/cron/storage/CronStoreMigration.ts'],
  tests: ['tests/nonfrontend-conformance/W5-cron-multiwriter.spec.ts'], candidate: join(root, 'candidate.json'),
  baseline: join(root, 'baseline'), delta: join(root, 'delta.patch'),
  runs: [join(root, 'local-receipt.json'), join(root, 'linux-receipt.json')],
  original_3550_preserved: true, focused_type_diagnostics: 0, frozen_source_files: 600,
  support_boundary: 'Same host/local filesystem/upgraded native writers',
  remaining: 'Full CronRuntime startup/recovery concurrency, cross-host, power-loss guarantees; Windows excluded',
  w4_independent_acceptance: false, whole_clause_pass: false, cross_chat_message_sent: false };
let patch = '*** Begin Patch\n';
function add(path, content) { patch += `*** Add File: ${path}\n` + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n'; }
function append(path, rows) {
  const previous = read(path).trimEnd().split('\n').at(-1);
  assert.ok(!read(path).includes('"' + id + '"'), 'Registration must not be duplicated');
  patch += `*** Update File: ${path}\n@@\n-${previous}\n+${previous}\n` + rows.map(row => '+' + JSON.stringify(row)).join('\n') + '\n';
}
add(join(root, 'linux-receipt.json'), JSON.stringify(linux, null, 2));
add(join(base, 'reviews/cron-multiwriter-20261024.json'), JSON.stringify(entry, null, 2));
append(join(base, 'changes.jsonl'), [entry]);
append(join(base, 'runs.jsonl'), [local, linux].map(run => ({ ...run, classification: 'AUTHOR_FROZEN_REPAIR_EVIDENCE', whole_clause_pass: false, review_report: report })));
append(join(base, 'coordination-requests.jsonl'), [{ ...entry, request_id: id,
  request: 'Coordinator arrange W4 independent review of frozen storage repair; product choice resolved. Track startup/recovery live-run limitation separately.' }]);
for (const name of ['status.md', 'handoff.md']) {
  const path = join(base, name), first = read(path).split('\n')[0];
  patch += `*** Update File: ${path}\n@@\n-${first}\n+${first}\n+\n+2026-10-24 Cron multiwriter: user chose support; storage repair frozen, macOS19/19 + Linux19/19, focused types0, old3550 preserved. Coordinator to arrange W4 independent review. Full runtime startup/recovery during live runs remains unaccepted. See ${report}. W6 and prior external gaps unchanged.\n`;
}
console.log(execFileSync('apply_patch', [], { input: patch + '*** End Patch\n', encoding: 'utf8' }));
