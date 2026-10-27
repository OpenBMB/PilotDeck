import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = 'docs/plan/nonfrontend-conformance/W5/remediation';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const read = file => readFileSync(file, 'utf8');
const configs = [
  { group: '528', request: 'W6-RELEASE-OFFICE-NODE-PROGRESS-528', counts: [33, 24, 16],
    relations: [['ui/server/services/releaseService.js', '517'], ['ui/server/services/officePreview.js', '520'],
      ['apps/desktop/scripts/download-node.mjs', '524'], ['ui/server/utils/processTree.js', '528']],
    profile: 'Full original module statements via AST/VM for release11, Office5, Node10 and progress7; original release24 and process16 execute unchanged in serial Vitest workers. Office uses native W5 fixture paths with injected conversion; Node filesystem/process/download entirely injected. Process original includes ten controlled PID/Job and six owned native macOS child/orphan/IPC/sibling/timeout/success cases; wrapper verifies temporary root empty.',
    limits: 'No real install/update/conversion, network provider, GitHub request or descriptor metadata computation. Fixed published manifest fields only. Native exceptional progress stop, asynchronous progress promises, stale Office lock ownership, Node rollback/concurrency/native cross-architecture and Windows/Linux remain unproved. Original526 reds and intermediate527 retained;525 unexecuted fixture is not product evidence.' },
  { group: '537', request: 'W6-SOP-SETTINGS-BRIDGE-537', counts: [17, 6, 1, 50],
    relations: [['ui/server/localSopRuntime.mjs', '531'], ['ui/server/routes/settings.js', '535'],
      ['ui/server/pilotdeck-bridge.js', '536']],
    profile: 'Original SOP health11 and settings6 include exact abort/deadline/retry and controlled native loopback headers/body/Express response. Original bridge sending6/main50 run unchanged with supplied mock setup preventing actual Gateway/proxy/provider/history actions; original opt-in SOP config1 only. Wrappers verify native temporary/home/image cleanup.',
    limits: 'No Python install/launch, paid provider, external service, actual push/DB/config/credential persistence or runtime Gateway. Outer SOP child/onReady/custom requests ignoring abort, subscription preference transaction/unsubscribe/host drain, bridge remote uncertainty/crash/physical drain remain open. Original529/533 product reds retained;532 cross-realm assertion fixture errors retained and excluded;530/534 intermediate evidence retained. No broader skipped SOP runtime tests accepted.' },
  { group: '541', request: 'W6-CONNECTION-TASK-ERROR-541', counts: [3, 6],
    relations: [['ui/server/services/connectionTestTasks.js', '540']],
    profile: 'All original connection task statements use AST/VM with detached void Promise tracking and injected interval. Original async bodies unchanged. Null/undefined/false/string exact cause, retry save without reprobe, original codes/user scope/cancel settlement pass3; original unchanged Vitest worker6 uses native unref interval and injected task dependencies.',
    limits: 'No real provider/config/credential/persist operations. AST tracking observes detached promises only for this fixture, not a production drain implementation. Native interval retirement/active host shutdown/permanently pending cancellation remain unproved; original public API exposes no disposal method. Original539 valid reds and540 intermediate preserved.' },
  { group: '538', request: 'W6-PROTOCOL-MAPPING-538', counts: [3],
    relations: [['scripts/prepare-protocol-package.mjs', '504']],
    profile: 'Unchanged complete original packaging script runs against synthetic built-source native W5 fixtures with spaces in paths. Six recursive mappings/nested bytes, exact SDK/memory metadata, root dependencies/version/engines/bin/files/README/stdout, existing output refusal and malformed/missing argument refusals pass3. Awaited finalizers remove fixture trees.',
    limits: 'Evidence only, no production repair. No emitted current runtime closure completeness, npm/archive/install, installed commands, interruption rollback, symlink/overlap policy, integrity computation or W7 native packaging acceptance. Malformed metadata leaves original empty output directory because mkdir precedes parsing.' },
];
const runsPath = join(base, 'runs.jsonl'), runLines = read(runsPath).trimEnd().split('\n');
let patch = '*** Begin Patch\n';
for (const item of configs) {
  const root = join(artifacts, 'W5/r1710-frozen' + item.group + '-a');
  const receiptPath = join(root, 'receipt.json'), receiptRaw = read(receiptPath), run = JSON.parse(receiptRaw);
  assert.equal(run.exit_code, 0); assert.deepEqual(run.drift, []); assert.ok(run.comparisons.every(row => row.current_equal));
  const counts = run.executions.map(execution => {
    assert.equal(execution.exit_code, 0);
    if (execution.passing.length) return execution.passing.length;
    const match = read(execution.artifact).match(/Tests\s+(\d+) passed \((\d+)\)/);
    assert.ok(match); assert.equal(match[1], match[2]); return Number(match[1]);
  });
  assert.deepEqual(counts, item.counts);
  const relations = item.relations.map(([file, earlier]) => {
    const other = join(artifacts, 'W6/remediation/repair' + earlier, file);
    assert.ok(readFileSync(join(run.source, file)).equals(readFileSync(other)), file);
    return { file, original_candidate: other, byte_equal: true };
  });
  const report = 'reviews/w6-frozen-' + item.group + '-2130.md';
  const entry = { request: item.request, run_id: run.run_id, counts, captured_current_equal_files: run.comparisons.length,
    current_drift: [], source_relations: relations, disposition: 'ACCEPTED_BOUNDED_EVIDENCE', report,
    profile: item.profile, limits: item.limits, whole_clause_pass: false, current_whole_dependency_closure_accepted: false };
  const body = '# W5 Independent Frozen' + item.group + ' Review\n\nACCEPTED_BOUNDED_EVIDENCE for ' + item.request
    + '. Run ' + run.run_id + ' executed ' + run.started_at + ' to ' + run.finished_at + ', serial counts '
    + counts.join('/') + ', all exits0 and drift empty. All ' + run.comparisons.length + ' captured files matched current source at capture.\n\n'
    + item.profile + '\n\n' + item.limits + '\n\nSelected production files equal their original repaired/evidence candidates as recorded in the companion JSONL. All original tests/wrappers copied unchanged. Original preserved logs remain byte equal with original mtimes. No whole-clause, current full closure, repository typecheck or W5 green/red recount. W6 read-only; all new results under W5.\n';
  for (const [file, content] of [[join(base, report), body], [join(base, report.replace(/\.md$/, '.jsonl')), JSON.stringify(entry) + '\n']]) {
    patch += '*** Add File: ' + file + '\n' + content.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n';
  }
  const original = runLines.find(line => JSON.parse(line).run_id === run.run_id); assert.ok(original);
  run.independent_disposition = entry.disposition; run.review_report = report;
  patch += '*** Update File: ' + runsPath + '\n@@\n-' + original + '\n+' + JSON.stringify(run) + '\n';
  patch += '*** Update File: ' + receiptPath + '\n@@\n' + receiptRaw.trimEnd().split('\n').map(line => '-' + line).join('\n')
    + '\n' + JSON.stringify(run, null, 2).split('\n').map(line => '+' + line).join('\n') + '\n';
}
patch += '*** End Patch\n';
console.log(execFileSync('apply_patch', [], { input: patch, encoding: 'utf8' }));
