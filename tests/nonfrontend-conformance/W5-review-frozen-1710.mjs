import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const group = process.argv[2], suffix = process.argv[3] ?? 'a'; assert.ok(['480', '487', '494', '504', '511', '513', '514', '515', '528', '537', '541', '538', '554', '544', '575', '578', '592', '617', '626', '624', '632', '634', '637', '648', '656', '663', '668', '669', '679', '682', '685'].includes(group));
const selectedCommand = process.argv[4];
assert.ok(selectedCommand === undefined || (group === '554' && selectedCommand === 'desktop-only'));
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(author, 'repair' + group), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r1710-frozen' + group + '-' + suffix;
const disk = statfsSync(author), availableBytes = disk.bavail * disk.bsize;
assert.ok(availableBytes >= 10 * 1024 ** 3, 'Do not start an artifact task below10GiB available');
assert.ok(!existsSync(root)); mkdirSync(root);
const tests = group === '685' ? [
  'tests/nonfrontend-conformance/W6-remediation-automation-publication.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-automation-overlap.spec.ts',
] : group === '682' ? [
  'tests/nonfrontend-conformance/W6-remediation-automation-falsy.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-automation-overlap.spec.ts',
  'tests/cli/project-automation-bundle.spec.ts',
] : group === '679' ? [
  'tests/nonfrontend-conformance/W6-remediation-main-late-server.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-main-cleanup.spec.mjs',
] : group === '669' ? [
  'tests/nonfrontend-conformance/W6-remediation-web-native-process.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-web-native-entry.mjs',
] : group === '668' ? [
  'tests/nonfrontend-conformance/W6-remediation-web-knowledge-process.spec.mjs',
] : group === '663' ? [
  'tests/nonfrontend-conformance/W6-remediation-knowledge-process-host.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-main-cleanup.spec.mjs',
] : group === '656' ? [
  'tests/nonfrontend-conformance/W6-remediation-session-tool-rollback.spec.ts',
  'tests/cli/project-session-runtime-bundle.spec.ts',
  'tests/cli/session-tool-composition-bundle.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-knowledge-host-generation.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-onboarding-native-clone.spec.mjs',
  'tests/nonfrontend-conformance/W6-native-admission-loader.mjs',
] : group === '648' ? [
  'tests/nonfrontend-conformance/W6-remediation-onboarding-clone-lock.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-clone-close-drain.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-clone-native-close.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-workspace.spec.mjs',
] : group === '637' ? [
  'tests/nonfrontend-conformance/W6-remediation-onboarding-probe-cancel.spec.mjs',
] : group === '632' ? [
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-source-drain.spec.mjs',
] : group === '634' ? [
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-native-chain.spec.mjs',
] : group === '626' ? [
  'tests/nonfrontend-conformance/W6-remediation-dialog-cancel-emitter-drain.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-lost-ack.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-wire-validation.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-original.spec.mjs',
] : group === '624' ? [
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-snapshot.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-interactive-snapshot.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-publication.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-refresh.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-library.spec.mjs',
] : group === '617' ? [
  'tests/nonfrontend-conformance/W6-remediation-dialog-preparation-drain.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-settlement-drain.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-poll-drain.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-cleanup-stages.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-failed-preparation-listener.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-lost-ack.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-wire-validation.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-original.spec.mjs',
] : group === '592' ? [
  'tests/nonfrontend-conformance/W6-remediation-dialog-persist-rollback.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-registration-reentry.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-publication.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-terminal-journal.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-bus-cleanup.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-lost-ack.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-wire-validation.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-dialog-original.spec.mjs',
] : group === '575' ? [
  'tests/nonfrontend-conformance/W6-remediation-module-unknown.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-sop-publication.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-modules-original.mjs',
] : group === '578' ? [
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-publication.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-spreadsheet-refresh.spec.mjs',
] : group === '554' ? [
  'tests/nonfrontend-conformance/W6-remediation-config-commit.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-update-recovery.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-project-search.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-config-original.mjs',
  'tests/nonfrontend-conformance/W6-remediation-projects-original.mjs',
] : group === '544' ? [
  'tests/nonfrontend-conformance/W6-remediation-review-queue-original.mjs',
  'tests/nonfrontend-conformance/W6-remediation-review-lifecycle-original.mjs',
] : group === '537' ? ['tests/nonfrontend-conformance/W6-remediation-sop-health.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-settings-confirmation.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-bridge-sending-original.mjs',
  'tests/nonfrontend-conformance/W6-remediation-sop-config-original.mjs', 'tests/nonfrontend-conformance/W6-remediation-bridge-main-original.mjs'] : group === '541' ? [
  'tests/nonfrontend-conformance/W6-remediation-connection-task-errors.spec.mjs'] : group === '538' ? [
  'tests/nonfrontend-conformance/W6-remediation-protocol-mapping.spec.mjs'] : group === '528' ? ['tests/nonfrontend-conformance/W6-remediation-release-discovery.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-office-cleanup.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-node-download.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-process-progress.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-process-original.mjs'] : ['513', '514'].includes(group) ? ['tests/nonfrontend-conformance/W6-remediation-original-local-dialog-channel.mjs',
  group === '513' ? 'tests/nonfrontend-conformance/W6-remediation-interaction-profile-original.mjs' : 'tests/nonfrontend-conformance/W6-remediation-permission-facts-original.mjs'] : group === '515' ? ['tests/nonfrontend-conformance/W6-remediation-always-on-logs.spec.mjs'] : group === '511' ? ['tests/nonfrontend-conformance/W6-remediation-chrome-lifecycle.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-weixin-original.mjs', 'tests/nonfrontend-conformance/W6-remediation-original-local-dialog-channel.mjs'] : group === '504' ? ['tests/nonfrontend-conformance/W6-remediation-a2a-card.spec.ts',
  'tests/adapters/a2a/C-F4-sdk.spec.ts', 'tests/adapters/a2a/C-phase5-wire-validation.spec.ts',
  'tests/nonfrontend-conformance/W6-remediation-context-stages.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-context-ownership.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-context-loop.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-original-local-dialog-channel.mjs'] : group === '494' ? ['tests/nonfrontend-conformance/W6-remediation-ws-open.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-ws-disconnect.spec.mjs', 'tests/nonfrontend-conformance/W6-remediation-connection-observers.spec.mjs',
  'ui/server/staffdeck-approval-authority.test.mjs', 'ui/server/staffdeck-publish-runtime.test.mjs'] : group === '480' ? ['tests/nonfrontend-conformance/W6-remediation-permission-write.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-dialog-original.spec.mjs'] : [
  'tests/nonfrontend-conformance/W6-remediation-ws-disconnect.spec.mjs',
  'tests/gateway/elicitation-channel-lifecycle.spec.ts', 'tests/gateway/gateway-ws-client-disconnect.spec.ts',
  'tests/gateway/durable-elicitation-audit.spec.ts', 'tests/nonfrontend-conformance/W6-remediation-original-local-dialog-channel.mjs'];
const originals = ['592', '617', '626'].includes(group) ? [
  'tests/gateway/E-phase3-dialog-identity.spec.ts', 'tests/gateway/E-phase3-dialog-settlement.spec.ts',
] : group === '575' ? [
  'ui/server/routes/modules.test.js',
  'tests/nonfrontend-conformance/W6-modules-original.config.mjs',
  'tests/nonfrontend-conformance/W6-modules-original.setup.mjs',
] : ['634', '637', '648', '656', '663', '668', '669', '679', '682', '685'].includes(group) ? [] : ['578', '624', '632'].includes(group) ? [
  'ui/server/services/spreadsheetPreview.test.js',
  'tests/nonfrontend-conformance/W6-spreadsheet-original.config.mjs',
  'tests/nonfrontend-conformance/W6-spreadsheet-original.setup.mjs',
] : group === '554' ? [
  'ui/server/services/pilotdeckConfig.test.js', 'ui/server/services/desktopUpdates.spec.ts', 'ui/server/projects.test.js',
  'tests/nonfrontend-conformance/W6-remediation-project-search-native.test.js',
  'tests/nonfrontend-conformance/W6-config-original.config.mjs',
  'tests/nonfrontend-conformance/W6-desktop-updates-original.config.mjs',
  'tests/nonfrontend-conformance/W6-projects-original.config.mjs',
  'tests/nonfrontend-conformance/W6-projects-original.setup.mjs',
] : group === '544' ? [
  'ui/server/review-acceptance-lifecycle.test.js',
  'tests/nonfrontend-conformance/W6-review-queue-original.config.mjs',
  'tests/nonfrontend-conformance/W6-review-queue-original.setup.mjs',
  'tests/nonfrontend-conformance/W6-review-lifecycle-original.config.mjs',
] : group === '537' ? ['ui/server/pilotdeck-bridge.sending.test.js', 'ui/server/localSopRuntime.test.mjs',
  'ui/server/pilotdeck-bridge.test.js', 'tests/nonfrontend-conformance/W6-bridge-sending-original.config.mjs',
  'tests/nonfrontend-conformance/W6-bridge-main-original.config.mjs', 'tests/nonfrontend-conformance/W6-bridge-sending-original.setup.mjs'] : group === '541' ? [
  'ui/server/services/connectionTestTasks.test.js', 'tests/nonfrontend-conformance/W6-connection-tasks-original.config.mjs'] : group === '538' ? [] : group === '528' ? ['ui/server/services/releaseService.test.js', 'tests/nonfrontend-conformance/W6-release-original.config.mjs',
  'ui/server/utils/processTree.test.js', 'tests/nonfrontend-conformance/W6-process-original.config.mjs'] : group === '513' ? ['tests/gateway/interaction-profile-composition.spec.ts'] : group === '514' ? ['tests/adapters/a2a/E-phase5-permission-facts.spec.ts'] : group === '515' ? [] : group === '511' ? ['tests/gateway/weixin-nonblocking-login.spec.ts'] : group === '504' ? ['tests/cli/project-session-factory.spec.ts', 'tests/cli/project-context-storage-bundle.spec.ts'] : group === '494' ? ['ui/server/services/gatewayConnectionCache.test.js', 'tests/nonfrontend-conformance/W6-connection-original.config.mjs'] : group === '480' ? ['tests/gateway/E-phase3-dialog-identity.spec.ts', 'tests/gateway/E-phase3-dialog-settlement.spec.ts'] : [
  'tests/cli/pilotdeck-server-channel-lifecycle.spec.ts', 'tests/gateway/file-user-dialog-store.spec.ts', 'tests/gateway/user-dialog-journal.spec.ts'];
const files = new Set();
function copy(file) {
  if (files.has(file)) return false;
  assert.ok(existsSync(join(source, file)), file); files.add(file);
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file)); return true;
}
function visit(file) {
  if (!copy(file) || !/\.[cm]?[jt]sx?$/.test(file)) return;
  const parsed = ts.preProcessFile(readFileSync(join(source, file), 'utf8'), true, true);
  for (const item of parsed.importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(source, file)), item.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested,
      requested + '.ts', requested + '.tsx', requested + '.js', join(requested, 'index.ts')]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(source + '/')) visit(selected.slice(source.length + 1));
  }
}
[...tests, ...originals].forEach(visit);
if (['663', '679'].includes(group)) ['src/cli/pilotdeck.ts', 'src/cli/PilotDeckServerBootstrapBundle.ts'].forEach(visit);
if (['668', '669'].includes(group)) copy('ui/server/index.js');
if (group === '575') ['ui/server/routes/modules.js', 'ui/server/knowledge-request-outcome.js'].forEach(visit);
if (group === '637') visit('ui/server/routes/onboarding.js');
if (group === '648') ['ui/server/routes/onboarding.js', 'ui/server/routes/projects.js', 'ui/server/projects.js'].forEach(visit);
if (group === '656') ['ui/server/routes/onboarding.js', 'ui/server/routes/projects.js', 'src/cli/pilotdeck-agent-loop-sidecar.ts', 'src/cli/pilotdeck-agent-loop-default-factory.ts'].forEach(visit);
if (['578', '624', '632', '634'].includes(group)) visit('ui/server/services/spreadsheetPreview.js');
if (['504', '513', '514'].includes(group)) ['src/cli/pilotdeck-agent-loop-sidecar.ts', 'src/cli/pilotdeck-agent-loop-default-factory.ts'].forEach(visit);
if (group === '515') visit('ui/server/services/always-on-run-logs.js');
if (group === '528') ['ui/server/services/releaseService.js', 'ui/server/services/officePreview.js',
  'apps/desktop/scripts/download-node.mjs', 'ui/server/utils/processTree.js', 'ui/server/utils/processGuardian.cjs'].forEach(visit);
if (group === '537') ['ui/server/localSopRuntime.mjs', 'ui/server/routes/settings.js', 'ui/server/pilotdeck-bridge.js',
  'src/cli/pilotdeck-agent-loop-sidecar.ts', 'src/cli/pilotdeck-agent-loop-default-factory.ts'].forEach(visit);
if (group === '541') visit('ui/server/services/connectionTestTasks.js');
if (group === '538') visit('scripts/prepare-protocol-package.mjs');
if (group === '554') ['ui/server/services/pilotdeckConfig.js', 'apps/desktop/src/updates.ts',
  'ui/server/projects.js', 'src/web/server/legacySessionPresentation.ts'].forEach(visit);
if (group === '511') visit('ui/server/utils/globalChrome.js');
if (group === '480') visit('ui/server/services/permissionSettings.js');
copy('package.json'); copy('tsconfig.json'); if (group !== '685') copy('ui/package.json');
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
if (['494', '528', '537', '541', '554', '544', '575', '578', '624', '632', '634'].includes(group)) symlinkSync(join(cwd, 'ui/node_modules'), join(root, 'ui/node_modules'));
if (group === '554') {
  copy('apps/desktop/package.json');
  symlinkSync(join(cwd, 'apps/desktop/node_modules'), join(root, 'apps/desktop/node_modules'));
}
const comparisons = [...files].map(file => ({ file, current_equal: existsSync(join(cwd, file)) && readFileSync(join(cwd, file)).equals(readFileSync(join(source, file))) }));
const logs = group === '685' ? ['automation-publication-red683.log'] : group === '682' ? ['automation-falsy-red680.log', 'automation-falsy681.log'] : group === '679' ? ['main-late-red676.log', 'main-late677.log', 'main-late678.log'] : group === '669' ? [] : group === '668' ? ['web-knowledge-red664.log', 'web-knowledge665.log', 'web-knowledge666.log', 'web-knowledge667.log']
  : group === '663' ? ['knowledge-process-red659.log', 'knowledge-process-red660.log', 'knowledge-process-red661.log', 'knowledge-process662.log']
  : group === '656' ? ['knowledge-host650.log', 'knowledge-host651.log', 'session-tools-red653.log', 'session-tools-red654.log', 'session-tools-red655.log']
  : group === '648' ? ['onboarding-clone-red638.log', 'clone-close-red642.log', 'clone-close643.log', 'clone-error-red646.log', 'clone-close647.log']
  : group === '637' ? ['onboarding-probe-red635.log']
  : group === '632' ? ['spreadsheet-source-red627.log', 'spreadsheet-source-red628.log']
  : group === '634' ? ['spreadsheet-native633.log']
  : group === '626' ? ['dialog-cancel-emitter-red625.log', 'dialog-wire626.log']
  : group === '624' ? ['spreadsheet-snapshot-red618.log', 'spreadsheet-interactive-red621.log', 'spreadsheet-interactive-red620.log', 'spreadsheet-snapshot622.log']
  : group === '617' ? ['dialog-preparation-red593.log', 'dialog-preparation595.log', 'dialog-preparation597.log',
  'dialog-settlement-red601.log', 'dialog-poll-red603.log', 'dialog-cleanup-red606.log', 'dialog-listener-red616.log']
  : group === '592' ? ['dialog-publication-red581.log', 'dialog-registration-red587.log', 'dialog-persist-red590.log']
  : group === '575' ? ['module-unknown-red569.log', 'sop-publication-red573.log']
  : group === '578' ? ['spreadsheet-publication-red576.log'] : group === '554' ? ['config-commit-red545.log', 'update-recovery-red548.log',
  'project-search-red551.log', 'project-search552.log'] : group === '544' ? ['review-lifecycle-original543.log'] : group === '537' ? ['sop-health-red529.log', 'sop-health530.log', 'settings-confirmation-red532.log',
  'settings-confirmation-red533.log', 'settings-confirmation534.log'] : group === '541' ? ['connection-task-errors-red539.log',
  'connection-task-errors540.log'] : group === '538' ? [] : group === '528' ? ['release-discovery-red516.log', 'office-cleanup-red519.log', 'node-download-red522.log',
  'process-progress-red526.log', 'process-progress527.log'] : group === '513' ? ['interaction-profile511.log', 'interaction-profile512.log'] : ['514', '515'].includes(group) ? [] : group === '511' ? ['chrome-lifecycle-red507.log'] : group === '504' ? ['a2a-original501.log', 'a2a-card-red502.log', 'a2a-card-red503.log', 'context-ownership-red496.log', 'context-current499.log'] : group === '494' ? ['ws-open-red488.log', 'connection-connected-red490.log'] : group === '480' ? ['permission-write-red477.log'] : ['ws-connect-red483.log', 'ws-handshake-red485.log'];
const preserved = logs.map(file => {
  const original = join(author, file), copy = join(root, file); copyFileSync(original, copy);
  return { original, copy, original_mtime: statSync(original).mtime.toISOString() };
});
const env = { ...process.env, W6_REMEDIATION_SNAPSHOT: root, W6_ARTIFACT_ROOT: root, W5_ARTIFACT_ROOT: root,
  TMPDIR: join(root, 'tmp'), TMP: join(root, 'tmp'), TEMP: join(root, 'tmp'), PILOT_HOME: join(root, 'home'),
  PILOT_OUTPUT_DIR: join(root, 'out'), PILOTDECK_TELEMETRY_ENABLED: '0', TSX_DISABLE_CACHE: '1' };
delete env.NODE_OPTIONS;
if (group === '504') env.E_OFFICIAL_TOOLS_ROOT = '/Users/a1/.codex/artifacts/pilotdeck-full-protocol-acceptance-20261022/E/tools';
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const candidate = join(root, 'candidate.json');
writeFileSync(candidate, JSON.stringify({ source, files: [...files], tests, originals, comparisons, preserved, available_bytes_before: availableBytes,
  profile: 'Selected frozen import closure, borrowed dependencies, W5-only native files and loopback sockets, serial commands; no shared build or real adapters.' }, null, 2) + '\n');
const commands = ['679', '682', '685'].includes(group) ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests],
] : group === '669' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
] : group === '668' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests],
  ['--check', 'ui/server/index.js'],
] : group === '663' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests],
] : group === '656' ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 3)],
  ['--import', 'tsx', '--import', './' + tests[5], '--test', '--test-concurrency=1', '--test-timeout=30000', tests[3]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[4]],
] : group === '648' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[1]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[2]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[3]],
] : group === '637' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
] : group === '632' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1], '--testNamePattern',
    'supports namespace-prefixed|keeps every worksheet relationship'],
] : group === '634' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
] : group === '626' ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=10000', tests[0]],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(1)],
] : group === '624' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 4)],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[4]],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1], '--testNamePattern',
    'supports namespace-prefixed|keeps every worksheet relationship'],
] : group === '617' ? [
  ...tests.slice(0, 5).map(file => ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=10000', file]),
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(5)],
] : group === '592' ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=10000', ...tests.slice(0, 5)],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(5)],
] : group === '575' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 2)],
  [tests[2]],
] : group === '578' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1], '--testNamePattern',
    'supports namespace-prefixed|keeps every worksheet relationship'],
] : group === '554' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 3)],
  [tests[3]],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', 'tests/nonfrontend-conformance/W6-desktop-updates-original.config.mjs'],
  [tests[4]],
] : group === '544' ? tests.map(file => [file]) : group === '537' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 2)], ...tests.slice(2).map(file => [file]),
] : group === '541' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1]],
] : group === '538' ? [['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]]] : group === '528' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 4)],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1]], [tests[4]],
] : ['513', '514'].includes(group) ? [[tests[0], tests[1]]] : group === '515' ? [['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]]] : group === '511' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  [tests[2], tests[1]],
] : group === '504' ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 3)],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=20000', ...tests.slice(3, 6)],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', originals[0]],
  [tests[6], '--test-name-pattern=preserves.application-selected.providers|selected.session-title.provider', originals[1]],
] : group === '494' ? [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', '--test-name-pattern=^Native (failed upgrade|close during hello)', tests[1]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[2]],
  ['ui/node_modules/vitest/vitest.mjs', 'run', '--config', originals[1]],
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(3)],
] : group === '480' ? [
  ['--test', '--test-concurrency=1', '--test-timeout=15000', tests[0]],
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', tests[1]],
] : [
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', ...tests.slice(0, 4)],
  [tests[4]],
];
const started_at = new Date().toISOString(), executions = [];
for (const [index, args] of commands.entries()) {
  if (selectedCommand === 'desktop-only' && index !== 2) continue;
  const started_at = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 55000, maxBuffer: 8 * 1024 * 1024 });
  const artifact = join(root, 'test-' + index + '.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const lines = (result.stdout ?? '').split('\n');
  executions.push({ command: [process.execPath, ...args], started_at, finished_at: new Date().toISOString(),
    exit_code: result.status, signal: result.signal, error: result.error?.message, artifact,
    passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
    summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)) });
}
const drift = [...files].filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(root, file))));
for (const item of preserved) { assert.ok(readFileSync(item.original).equals(readFileSync(item.copy))); assert.equal(statSync(item.original).mtime.toISOString(), item.original_mtime); }
const receipt = { run_id: 'W5-1710-frozen' + group + '-' + suffix, author: 'W5', started_at, finished_at: new Date().toISOString(),
  cwd: root, source, candidate, comparisons, preserved, executions, drift,
  exit_code: executions.every(run => run.exit_code === 0) && !drift.length ? 0 : 1,
  classification: 'INDEPENDENT_BOUNDED_REVIEW', independent_disposition: 'PENDING_W5_REVIEW', whole_clause_pass: false,
  current_whole_dependency_closure_accepted: false, artifact: join(root, 'receipt.json') };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const runs = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse); assert.ok(!runs.some(row => row.run_id === receipt.run_id));
writeFileSync(ledger, [...runs, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
