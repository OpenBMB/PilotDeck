import assert from 'node:assert/strict';
import { execFileSync, spawn } from './W5-archive-child-process-20261026.mjs';
import { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join, dirname, relative } from 'node:path';
import ts from 'typescript';

const source = process.cwd();
const prior = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c/candidate';
const profile = process.argv[3];
const partial = profile === 'partial' || profile === 'partial-b';
const followup = profile === 'config-followup';
const restoration = profile === 'config-restoration';
const cronRecovery = profile === 'cron-recovery';
const eventDrain = profile === 'ao-event-drain';
const recoveryHistory = profile === 'cron-recovery-history' || profile === 'cron-recovery-history-b';
const ownerRepairs = profile === 'owner-repairs';
const sourceRepairs = profile === 'source-repairs' || profile === 'source-repairs-b';
const finalRepairs = profile === 'owner-repairs-final';
const settlement = profile === 'settlement-contract';
const processFencing = profile === 'service-process-fencing' || profile === 'service-process-fencing-b';
const pluginCleanup = ['plugin-cleanup-original', 'plugin-cleanup-successor', 'plugin-cleanup-successor-b', 'plugin-cleanup-successor-c'].includes(profile);
const runtimeAuthority = ['runtime-authority-red', 'runtime-authority-fixed', 'runtime-authority-fixed-b', 'runtime-authority-fixed-c', 'runtime-authority-fixed-d'].includes(profile);
const planTodoTcp = ['plan-todo-tcp', 'plan-todo-tcp-b', 'plan-todo-tcp-c', 'plan-todo-tcp-owner'].includes(profile);
const planTodoTcpSuffix = planTodoTcp ? profile.slice('plan-todo-tcp'.length) : '';
assert.ok(profile === undefined || partial || followup || restoration || cronRecovery || eventDrain || recoveryHistory || planTodoTcp || ownerRepairs || sourceRepairs || finalRepairs || settlement || processFencing || pluginCleanup || runtimeAuthority);
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (partial ? 'ao-public-partial-unknown-successor-20261025' + (profile === 'partial-b' ? '-b' : '')
    : runtimeAuthority ? profile + '-20261026'
    : pluginCleanup ? profile + '-20261026'
    : processFencing ? 'ao-service-process-fencing-20261026' + (profile === 'service-process-fencing-b' ? '-b' : '')
    : settlement ? 'ao-settlement-contract-20261026'
    : finalRepairs ? 'owner-repairs-final-20261026'
    : sourceRepairs ? 'source-repairs-f03-f09-20261026' + (profile === 'source-repairs-b' ? '-b' : '')
    : ownerRepairs ? 'owner-repairs-f04-f05-f06-f12d-20261026'
    : planTodoTcp ? 'plan-todo-tcp-commit-reply-20261026' + planTodoTcpSuffix
    : recoveryHistory ? 'cron-recovery-history-refusal-20261026' + (profile === 'cron-recovery-history-b' ? '-b' : '')
    : eventDrain ? 'ao-runtime-event-drain-current-20261025'
    : cronRecovery ? 'cron-recovery-write-refusal-current-20261025'
    : restoration ? 'automation-config-restoration-queue-20261025'
    : followup ? 'automation-config-activation-followup-20261025' : 'automation-terminal-config-current-20261025');
const candidate = join(out, 'candidate'), mode = process.argv[2];
const tests = partial ? ['tests/nonfrontend-conformance/W5-ao-public-partial-unknown-successor-20261025.spec.ts']
  : runtimeAuthority ? ['tests/nonfrontend-conformance/W5-plugin-runtime-authority-bypass-20261026.spec.ts',
    ...(profile !== 'runtime-authority-red' ? ['tests/nonfrontend-conformance/W5-plugin-runtime-authority-repaired-20261026.spec.ts'] : [])]
  : pluginCleanup ? profile === 'plugin-cleanup-original' ? ['tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts']
    : ['tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts', 'tests/nonfrontend-conformance/W5-plugin-r70-resource-repair-20261025.spec.ts']
  : processFencing ? ['tests/nonfrontend-conformance/W5-ao-service-process-fencing-20261026.spec.ts']
  : settlement ? ['tests/nonfrontend-conformance/W5-ao-plan-settlement-contract-20261026.spec.ts']
  : finalRepairs ? ['tests/nonfrontend-conformance/W5-ao-stale-finalize-token-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-archive-queue-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-service-state-scope-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-plan-todo-queued-input-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-public-partial-event-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-cron-partial-history-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-cron-selected-lock-metadata-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-history-gap-repaired-20261026.spec.ts']
  : sourceRepairs ? ['tests/nonfrontend-conformance/W5-ao-public-partial-event-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-cron-partial-history-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-cron-selected-lock-metadata-20261026.spec.ts']
  : ownerRepairs ? ['tests/nonfrontend-conformance/W5-ao-stale-finalize-token-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-archive-queue-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-ao-service-state-scope-repaired-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-plan-todo-queued-input-repaired-20261026.spec.ts']
  : planTodoTcp ? ['tests/nonfrontend-conformance/W5-plan-todo-tcp-commit-reply-20261026.spec.ts']
  : recoveryHistory ? ['tests/nonfrontend-conformance/W5-cron-recovery-history-refusal-20261026.spec.ts']
  : eventDrain ? ['tests/nonfrontend-conformance/W5-ao-runtime-event-drain-current-20261025.spec.ts']
  : cronRecovery ? ['tests/nonfrontend-conformance/W5-cron-recovery-write-refusal-current-20261025.spec.ts']
  : restoration ? ['tests/nonfrontend-conformance/W5-automation-watcher-restore-refusal-20261025.spec.ts']
  : followup ? ['tests/nonfrontend-conformance/W5-automation-watcher-start-refusal-20261025.spec.ts']
  : ['tests/nonfrontend-conformance/W5-ao-terminal-retry-2270.spec.ts',
    'tests/nonfrontend-conformance/W5-automation-watcher-start-refusal-20261025.spec.ts'];
const additions = ['package.json', 'tsconfig.json', 'src/cli/pilotdeck.ts', 'tests/nonfrontend-conformance/W5-native-config-loader-2540.mjs'];
const json = path => JSON.parse(readFileSync(path, 'utf8'));
function save(path, value) {
  assert.ok(!existsSync(path));
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + path + '\n'
    + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
}
if (mode === 'freeze') {
  assert.ok(!existsSync(out)); mkdirSync(out);
  execFileSync('cp', ['-cR', prior, candidate]);
  const config = ts.readConfigFile(join(source, 'tsconfig.json'), ts.sys.readFile);
  assert.equal(config.error, undefined);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, source);
  const program = ts.createProgram(tests.map(file => join(source, file)), { ...parsed.options, noEmit: true, incremental: false });
  const files = [...new Set([...program.getSourceFiles().map(file => file.fileName)
    .filter(file => file.startsWith(source + '/') && !file.startsWith(join(source, 'node_modules') + '/'))
    .map(file => relative(source, file)), ...additions])].sort();
  const inputs = files.map(file => {
    const path = join(source, file), copy = join(candidate, file), info = statSync(path);
    mkdirSync(dirname(copy), { recursive: true }); cpSync(path, copy, { preserveTimestamps: true });
    assert.ok(readFileSync(path).equals(readFileSync(copy)));
    return { file, source: path, copy, bytes: info.size, source_mtime_ms: info.mtimeMs, copy_mtime_ms: statSync(copy).mtimeMs };
  });
  save(join(out, 'candidate.json'), { source, candidate, inputs, tests, captured_at: new Date().toISOString(),
    dependency_boundary: 'Private1715-c dependencies/SDK copied with candidate-local links; selected current TypeScript closure overlaid. No all-current dependency claim.',
    inherited_source_boundary: 'Inherited files outside recorded inputs are predecessor provenance, not recertified current sources.',
    config_revision_helper: 'Existing W5 constant-revision preload; real configuration content revision is not tested.',
    whole_clause_pass: false });
  console.log(JSON.stringify({ sources: files.length, candidate }));
} else if (mode === 'test') {
  const manifest = json(join(out, 'candidate.json'));
  for (const dir of ['home', 'tmp', 'output']) mkdirSync(join(out, dir));
  const before = manifest.inputs.map(row => ({ ...row, bytesBefore: readFileSync(row.copy), mtime: statSync(row.copy).mtimeMs }));
  const command = [process.execPath, '--import', 'tsx', ...(partial || cronRecovery || eventDrain || recoveryHistory || planTodoTcp || ownerRepairs || sourceRepairs || finalRepairs || settlement || processFencing || pluginCleanup || runtimeAuthority ? [] : ['--import', './tests/nonfrontend-conformance/W5-native-config-loader-2540.mjs']),
    '--test', '--test-concurrency=1', '--test-timeout=30000', ...tests];
  const env = { ...process.env, HOME: join(out, 'home'), PILOT_HOME: join(out, 'home'), TMPDIR: join(out, 'tmp'),
    W5_ARTIFACT_ROOT: join(out, 'output'), W8_NATIVE_ARTIFACT: join(out, 'output'), W5_PLAN_TODO_OWNER_TEARDOWN: profile === 'plan-todo-tcp-owner' ? '1' : '0', TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NO_COLOR: '1' };
  delete env.NODE_OPTIONS;
  const fd = openSync(join(out, 'test.log'), 'wx'), started_at = new Date().toISOString();
  const child = spawn(command[0], command.slice(1), { cwd: candidate, env, stdio: ['ignore', fd, fd], detached: true });
  let timeout = false;
  const timer = setTimeout(() => { timeout = true; process.kill(-child.pid, 'SIGTERM'); }, 45000);
  const result = await new Promise((done, reject) => { child.once('error', reject); child.once('close', (exit_code, signal) => done({ exit_code, signal })); });
  clearTimeout(timer); closeSync(fd);
  const log = readFileSync(join(out, 'test.log'), 'utf8');
  const receipt = { run_id: partial ? 'W5-AO-PUBLIC-PARTIAL-UNKNOWN-SUCCESSOR-20261025' + (profile === 'partial-b' ? '-B' : '')
    : runtimeAuthority ? 'W5-' + profile.toUpperCase() + '-20261026'
    : pluginCleanup ? 'W5-' + profile.toUpperCase() + '-20261026'
    : processFencing ? 'W5-AO-SERVICE-PROCESS-FENCING-20261026' + (profile === 'service-process-fencing-b' ? '-B' : '')
    : settlement ? 'W5-AO-SETTLEMENT-CONTRACT-20261026'
    : finalRepairs ? 'W5-OWNER-REPAIRS-FINAL-20261026'
    : sourceRepairs ? 'W5-SOURCE-REPAIRS-F03-F09-20261026' + (profile === 'source-repairs-b' ? '-B' : '')
    : ownerRepairs ? 'W5-OWNER-REPAIRS-F04-F05-F06-F12D-20261026'
    : planTodoTcp ? 'W5-PLAN-TODO-TCP-COMMIT-REPLY-20261026' + planTodoTcpSuffix.toUpperCase()
    : recoveryHistory ? 'W5-CRON-RECOVERY-HISTORY-REFUSAL-20261026' + (profile === 'cron-recovery-history-b' ? '-B' : '')
    : eventDrain ? 'W5-AO-RUNTIME-EVENT-DRAIN-CURRENT-20261025'
    : cronRecovery ? 'W5-CRON-RECOVERY-WRITE-REFUSAL-CURRENT-20261025'
    : restoration ? 'W5-AUTOMATION-CONFIG-RESTORATION-QUEUE-20261025'
    : followup ? 'W5-AUTOMATION-CONFIG-ACTIVATION-FOLLOWUP-20261025' : 'W5-AUTOMATION-TERMINAL-CONFIG-CURRENT-20261025', command, cwd: candidate,
    started_at, finished_at: new Date().toISOString(), ...result, timeout, natural_exit: !timeout && result.signal === null, force_exit: false,
    counts: Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(name => [name, Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1] ?? 0)])),
    passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)), failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
    drift: before.filter(row => !row.bytesBefore.equals(readFileSync(row.copy)) || row.mtime !== statSync(row.copy).mtimeMs).map(row => row.file),
    candidate: join(out, 'candidate.json'), artifact: join(out, 'test.log'), receipt: join(out, 'receipt.json'), whole_clause_pass: false, parent_acceptance: 0 };
  save(join(out, 'receipt.json'), receipt); console.log(JSON.stringify(receipt, null, 2)); process.exitCode = result.exit_code ?? 1;
} else if (mode === 'types') {
  const config = ts.readConfigFile(join(candidate, 'tsconfig.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, candidate);
  const started_at = new Date().toISOString();
  const program = ts.createProgram(tests.map(file => join(candidate, file)), { ...parsed.options, noEmit: true, incremental: false, declaration: false });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  const selected = diagnostics.filter(item => !item.file || tests.some(file => item.file.fileName.endsWith('/' + file)));
  const raw = ts.formatDiagnostics(diagnostics, { getCanonicalFileName: path => path, getCurrentDirectory: () => candidate, getNewLine: () => '\n' });
  const receipt = { command: [process.execPath, 'tests/nonfrontend-conformance/W5-run-automation-terminal-config-current-20261025.mjs', 'types', ...(profile ? [profile] : [])],
    cwd: source, candidate, roots: tests, started_at, finished_at: new Date().toISOString(), sources: program.getSourceFiles().length,
    selectedDiagnostics: selected.length, otherDependencyDiagnostics: diagnostics.length - selected.length, exit_code: diagnostics.length ? 2 : 0,
    diagnostics: diagnostics.map(item => ({ file: item.file?.fileName, code: item.code, message: ts.flattenDiagnosticMessageText(item.messageText, '\n') })) };
  save(join(out, 'types-raw.log'), raw + JSON.stringify(receipt, null, 2)); save(join(out, 'types-receipt.json'), receipt);
  console.log(raw + JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
} else throw new Error('Expected freeze, test or types.');
