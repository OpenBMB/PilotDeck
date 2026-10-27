import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const report = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const artifactBase = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5';
const group = process.argv[2] ?? 'local';
const extraSourceTests = { 'cron-stop-failure': 'tests/nonfrontend-conformance/W5-cron-stop-failure-1140.spec.ts', 'ao-abort-drain': 'tests/nonfrontend-conformance/W5-ao-abort-drain-1150.spec.ts', 'cron-active-control': 'tests/nonfrontend-conformance/W5-cron-active-control-1200.spec.ts' };
if (group === 'cron-mutation-observation') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-mutation-observation-1220.spec.ts';
if (group === 'ao-apply-prelude') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-apply-prelude-1230.spec.ts';
if (group === 'ao-apply-claim') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-apply-claim-1240.spec.ts';
if (group === 'ao-apply-settlement') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-apply-settlement-1320.spec.ts';
if (group === 'cron-write-queue') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-write-queue-1350.spec.ts';
if (group === 'cron-disabled-tick') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-disabled-tick-1400.spec.ts';
if (group === 'ao-rerun-prelude') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-rerun-prelude-1410.spec.ts';
if (group === 'ao-terminal-drain') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-terminal-drain-1420.spec.ts';
if (group === 'ao-close-drain') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-close-drain-1430.spec.ts';
if (group === 'ao-discovery-missing-claim') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-discovery-missing-claim-1450.spec.ts';
if (group === 'ao-discovery-terminal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-discovery-terminal-1460.spec.ts';
if (group === 'cron-manager-history') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-manager-history-1470.spec.ts';
if (group === 'ao-native-signal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-native-signal-1480.spec.ts';
if (group === 'ao-signal-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-signal-refusal-1490.spec.ts';
if (group === 'ao-workspace-persistence') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-workspace-persistence-1500.spec.ts';
if (group === 'automation-shared-sink') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-shared-sink-1510.spec.ts';
if (group === 'ao-discovery-workspace') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-discovery-workspace-1520.spec.ts';
if (group === 'skills-migration-modes') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skills-migration-modes-1530.spec.ts';
if (group === 'task-snapshot-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-snapshot-boundaries-1540.spec.ts';
if (group === 'plan-todo-host-receipt') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plan-todo-host-receipt-1550.spec.ts';
if (group === 'plan-todo-refresh-order') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plan-todo-refresh-order-1560.spec.ts';
if (group === 'workflow-dispose-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-workflow-dispose-refusal-1570.spec.ts';
if (group === 'plugin-style-lifecycle') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plugin-style-lifecycle-1590.spec.ts';
if (group === 'session-domain-cold-process') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-session-domain-cold-process-1610.spec.ts';
if (group === 'plugin-style-regression') extraSourceTests[group] = 'tests/extension/plugins/output-style-reload.spec.ts';
if (group === 'skill-gateway-observation') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skill-gateway-observation-1670.spec.ts';
if (group === 'skills-query-validation') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skills-query-validation-1720.spec.ts';
if (group === 'plugin-consumer-lease') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plugin-consumer-lease-1730.spec.ts';
if (group === 'sop-native-resume') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-native-resume-1740.spec.ts';
if (group === 'ao-discovery-link') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-discovery-link-1760.spec.ts';
if (group === 'goal-checkpoint-boundary') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-goal-checkpoint-boundary-1780.spec.ts';
if (group === 'plugin-composition-rollback') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plugin-composition-rollback-1790.spec.ts';
if (group === 'task-gateway-consumer') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-gateway-consumer-1800.spec.ts';
if (group === 'task-unknown-consumer') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-unknown-consumer-1810.spec.ts';
if (group === 'task-goal-manifest') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-goal-manifest-1830.spec.ts';
if (group === 'plugin-assembly-admission') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plugin-assembly-admission-1840.spec.ts';
if (group === 'task-dispose-flush') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-dispose-flush-1860.spec.ts';
if (group === 'task-admission-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-admission-refusal-1870.spec.ts';
if (group === 'task-persistence-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-persistence-boundaries-1880.spec.ts';
if (group === 'task-output-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-output-refusal-1900.spec.ts';
if (group === 'plan-todo-checkpoint') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plan-todo-checkpoint-1920.spec.ts';
if (group === 'plan-workflow-manifest') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plan-workflow-manifest-1930.spec.ts';
if (group === 'workflow-observer') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-workflow-observer-1940.spec.ts';
if (group === 'domain-shared-sink') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-domain-shared-sink-1970.spec.ts';
if (group === 'plugin-skill-session') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plugin-skill-session-1980.spec.ts';
if (group === 'skill-session-filter') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skill-session-filter-1990.spec.ts';
if (group === 'skill-session-selection') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skill-session-selection-2020.spec.ts';
if (group === 'skills-import-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-skills-import-boundaries-2030.spec.ts';
if (group === 'cron-session-migration') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-session-migration-2050.spec.ts';
if (group === 'ao-legacy-workspace') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-legacy-workspace-2060.spec.ts';
if (group === 'ao-workspace-budget') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-workspace-budget-2070.spec.ts';
if (group === 'ao-workspace-fallback') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-workspace-fallback-2080.spec.ts';
if (group === 'cron-schedule-migration') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-schedule-migration-2100.spec.ts';
if (group === 'ao-snapshot-controls') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-snapshot-controls-2110.spec.ts';
if (group === 'ao-migration-owner') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-migration-owner-2120.spec.ts';
if (group === 'ao-default-workspace') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-default-workspace-2140.spec.ts';
if (group === 'sop-node-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-node-boundaries-2160.spec.ts';
if (group === 'sop-inline-input') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-inline-input-2170.spec.ts';
if (group === 'sop-host-settlement') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-host-settlement-2180.spec.ts';
if (group === 'sop-client-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-client-boundaries-2190.spec.ts';
if (group === 'sop-client-http') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-sop-client-http-2210.spec.ts';
if (group === 'cron-terminal-recovery') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-terminal-recovery-2220.spec.ts';
if (group === 'cron-recovery-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-recovery-refusal-2230.spec.ts';
if (group === 'workflow-dispose-regression') extraSourceTests[group] = 'tests/workflow/workflow-run.spec.ts';
if (group === 'ao-cycle-capacity') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-cycle-capacity-2260.spec.ts';
if (group === 'ao-terminal-retry') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-terminal-retry-2270.spec.ts';
if (group === 'ao-catalog-original') extraSourceTests[group] = 'tests/always-on/session-catalog-consumers.spec.ts';
if (group === 'ao-catalog-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-catalog-boundaries-2290.spec.ts';
if (group === 'ao-history-projection') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-history-projection-2330.spec.ts';
if (group === 'ao-read-side-original') extraSourceTests[group] = 'tests/session/project-session-read-side-bundle.spec.ts';
if (group === 'ao-config-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-config-boundaries-2350.spec.ts';
if (group === 'ao-config-loader') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-config-loader-2370.spec.ts';
if (group === 'cron-config-boundaries') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-config-boundaries-2400.spec.ts';
if (group === 'automation-provider-original') extraSourceTests[group] = 'tests/cli/project-automation-bundle.spec.ts';
if (group === 'ao-standalone-original') extraSourceTests[group] = 'tests/always-on/always-on-control-port.spec.ts';
if (group === 'cron-real-provider') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-real-provider-2460.spec.ts';
if (group === 'ao-real-provider') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-real-provider-2500.spec.ts';
if (group === 'cron-gateway-real-provider') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-gateway-real-provider-2540.spec.ts';
if (group === 'ao-gateway-real-provider') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-gateway-real-provider-2570.spec.ts';
if (group === 'automation-native-reload') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-native-reload-2690.spec.ts';
if (group === 'automation-active-reload') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-active-reload-2750.spec.ts';
if (group === 'automation-reload-refusal') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-reload-refusal-2770.spec.ts';
if (group === 'automation-native-restore') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-native-restore-2790.spec.ts';
if (group === 'automation-stop-overlap') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts';
if (group === 'automation-ao-restore') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-ao-restore-2850.spec.ts';
if (group === 'automation-gateway-observation') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-gateway-observation-2890.spec.ts';
if (group === 'cron-gateway-controls') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-cron-gateway-controls-2920.spec.ts';
if (group === 'ao-gateway-controls') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-ao-gateway-controls-2950.spec.ts';
if (group === 'automation-text-protocol') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-text-protocol-3000.spec.ts';
if (group === 'automation-native-wire') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-native-wire-3030.spec.ts';
if (group === 'automation-crash-recovery') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-crash-recovery-3060.spec.ts';
if (group === 'automation-config-watch') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-config-watch-3110.spec.ts';
if (group === 'automation-ao-watch') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-automation-ao-watch-3180.spec.ts';
if (group === 'task-group-consumer') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-task-group-consumer-2710.spec.ts';
if (group === 'task-runtime-regression') extraSourceTests[group] = 'tests/task/background-task-runtime.spec.ts';
if (group === 'plan-todo-generation') extraSourceTests[group] = 'tests/nonfrontend-conformance/W5-plan-todo-generation-2300.spec.ts';
if (group === 'plan-todo-host-original') extraSourceTests[group] = 'tests/agent/modules/host-plan-todo-port.spec.ts';
const sourceTest = !!extraSourceTests[group] || ['local', 'query-boundary', 'cron-acquisition', 'scheduler-tick', 'cron-manager-stop', 'cron-scheduler-start', 'cron-runtime-start', 'cron-scheduler-tick', 'cron-runtime-admission', 'cron-recalculation', 'cron-mutation-drain'].includes(group);
const suffix = process.argv[3] ?? 'a';
const root = join(artifactBase, `r0503-${group}-${suffix}`);
const disk = statfsSync(artifactBase), availableBytes = disk.bavail * disk.bsize;
assert.ok(availableBytes >= 10 * 1024 ** 3, 'Do not start an artifact task below10GiB available');
assert.ok(!existsSync(root), 'Do not overwrite a candidate');
mkdirSync(root);
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const tests = group === 'cron-mutation-drain' ? ['tests/nonfrontend-conformance/W5-cron-mutation-drain-1050.spec.ts'] : group === 'cron-recalculation' ? ['tests/nonfrontend-conformance/W5-cron-recalculation-1030.spec.ts'] : group === 'cron-runtime-admission' ? ['tests/nonfrontend-conformance/W5-cron-runtime-admission-1005.spec.ts'] : group === 'cron-scheduler-tick' ? ['tests/nonfrontend-conformance/W5-cron-scheduler-tick-0950.spec.ts'] : group === 'cron-runtime-start' ? ['tests/nonfrontend-conformance/W5-cron-runtime-start-0930.spec.ts'] : group === 'cron-scheduler-start' ? ['tests/nonfrontend-conformance/W5-cron-scheduler-start-0915.spec.ts'] : group === 'cron-manager-stop' ? ['tests/nonfrontend-conformance/W5-cron-manager-stop-0845.spec.ts'] : group === 'scheduler-tick' ? ['tests/nonfrontend-conformance/W5-scheduler-tick-0835.spec.ts'] : group === 'cron-acquisition' ? ['tests/nonfrontend-conformance/W5-cron-acquisition-0830.spec.ts'] : group === 'query-boundary' ? ['tests/nonfrontend-conformance/W5-query-boundary-probes-0725.spec.ts'] : group === 'local' ? ['tests/nonfrontend-conformance/W5-local-obligations-0503.spec.ts'] : group === 'w6-project-write' ? [
  'tests/nonfrontend-conformance/W6-project-file-write-boundary.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-project-write-controls.spec.mjs',
] : group === 'w6-workspace-bridge' ? [
  'tests/nonfrontend-conformance/W6-remediation-workspace.spec.mjs',
  'tests/nonfrontend-conformance/W6-bridge-replay-generation.spec.mjs',
] : group === 'w6-hello' ? [
  'tests/nonfrontend-conformance/W6-remediation-sdk-hello-timeout.spec.mjs',
] : group === 'w6-plugin-stop' ? [
  'tests/nonfrontend-conformance/W6-remediation-plugin-process-stop.spec.mjs',
] : group === 'w6-desktop' ? [
  'tests/nonfrontend-conformance/W6-remediation-desktop-readiness-stop.spec.mjs',
] : group === 'w6-dialog' ? [
  'tests/nonfrontend-conformance/W6-manual-dialog-cleanup.spec.mjs',
] : group === 'w6-channel' ? [
  'tests/nonfrontend-conformance/W6-permission-generation-reuse.spec.mjs',
  'tests/nonfrontend-conformance/W6-wecom-socket-generation.spec.mjs',
] : group === 'w6-mcp' ? [
  'tests/nonfrontend-conformance/W6-remediation-mcp-assembly-boundaries.spec.mjs',
] : group === 'w6-next' ? [
  'tests/nonfrontend-conformance/W6-chat-search-args.spec.mjs',
  'tests/nonfrontend-conformance/W6-native-picker-fallback.spec.mjs',
] : [
  'tests/nonfrontend-conformance/W6-subagent-registration-rollback.spec.mjs',
  'tests/nonfrontend-conformance/W6-remediation-automation-stop-boundaries.spec.mjs',
];
if (extraSourceTests[group]) tests.splice(0, tests.length, extraSourceTests[group]);
const sourceRoots = sourceTest ? [...tests] : group === 'w6-project-write' ? ['src/adapters/web/projectFiles.ts'] : group === 'w6-workspace-bridge' ? ['ui/server/routes/projects.js', 'ui/server/pilotdeck-bridge.js'] : group === 'w6-hello' ? ['packages/sdk/src/transport.ts', 'packages/sdk/src/embedded.ts'] : group === 'w6-plugin-stop' ? ['ui/server/utils/plugin-process-manager.js'] : group === 'w6-desktop' ? ['apps/desktop/src/main.ts'] : group === 'w6-dialog' ? ['packages/sdk/src/manual-dialog-renderer.ts'] : group === 'w6-channel' ? ['src/adapters/channel/protocol/ImPermissionHelper.ts',
  'src/adapters/channel/wecom/WeComChannel.ts'] : group === 'w6-mcp' ? ['src/cli/SessionMcpRuntimeBundle.ts',
  'src/cli/GatewaySessionResourceLeaseBundle.ts', 'src/mcp/runtime/SessionMcpRuntimeRegistry.ts', 'src/tool/registry/ToolRegistry.ts'] : group === 'w6-next' ? ['src/cli/commands/chatSearch.ts',
  'ui/server/utils/nativeFolderPicker.js'] : ['src/cli/SessionSubagentContinuationBundle.ts',
  'src/cli/ProjectAutomationBundle.ts', 'src/tool/registry/ToolRegistry.ts'];
const files = new Set();
function visit(path) {
  if (files.has(path)) return;
  files.add(path);
  if (['plugin-skill-session', 'skill-session-filter', 'skill-session-selection'].includes(group) && path.endsWith('.mjs')) {
    const declaration = path.replace(/\.mjs$/, '.d.mts');
    if (existsSync(join(cwd, declaration))) visit(declaration);
  }
  for (const entry of ts.preProcessFile(readFileSync(join(cwd, path), 'utf8'), true, true).importedFiles) {
    if (!entry.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(cwd, path)), entry.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(cwd + '/')) visit(selected.slice(cwd.length + 1));
  }
}
if (['local', 'plugin-skill-session', 'skill-session-filter', 'skill-session-selection', 'cron-gateway-real-provider', 'ao-gateway-real-provider'].includes(group)) sourceRoots.push('src/cli/pilotdeck-agent-loop-sidecar.ts',
  'src/cli/pilotdeck-agent-loop-default-factory.ts');
if (['cron-gateway-real-provider', 'ao-gateway-real-provider', 'automation-gateway-observation', 'cron-gateway-controls', 'ao-gateway-controls', 'automation-native-wire', 'automation-config-watch'].includes(group)) sourceRoots.push('tests/nonfrontend-conformance/W5-native-config-loader-2540.mjs');
if (['automation-config-watch', 'automation-ao-watch'].includes(group)) sourceRoots.push('src/cli/pilotdeck.ts');
if (group === 'automation-ao-watch') sourceRoots.push('tests/nonfrontend-conformance/W5-native-config-loader-2540.mjs');
sourceRoots.forEach(visit);
for (const path of files) {
  const output = join(root, path); mkdirSync(dirname(output), { recursive: true });
  copyFileSync(join(cwd, path), output);
  if (!sourceTest && (path.startsWith('src/') || path.startsWith('packages/sdk/src/'))) {
    const compiled = path.startsWith('packages/sdk/src/')
      ? join(root, path.replace('packages/sdk/src/', 'packages/sdk/dist/').replace(/\.tsx?$/, '.js'))
      : join(root, 'dist', path.replace(/\.tsx?$/, '.js'));
    mkdirSync(dirname(compiled), { recursive: true });
    writeFileSync(compiled, ts.transpileModule(readFileSync(output, 'utf8'), { fileName: path,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText);
  }
}
for (const path of tests) if (!files.has(path)) {
  mkdirSync(dirname(join(root, path)), { recursive: true }); copyFileSync(join(cwd, path), join(root, path));
}
if (['w6-hello', 'plugin-skill-session', 'skill-session-filter', 'skill-session-selection'].includes(group)) {
  for (const path of ['packages/sdk/scripts/generate-tool-protocol.mjs', 'src/tool/protocol/errors.ts',
    'src/tool/protocol/resultFields.ts', 'src/tool/protocol/projectedResult.ts']) {
    const output = join(root, path); mkdirSync(dirname(output), { recursive: true }); copyFileSync(join(cwd, path), output); files.add(path);
  }
}
writeJson(join(root, 'package.json'), { private: true, type: 'module' });
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
if (['w6-hello', 'plugin-skill-session', 'skill-session-filter', 'skill-session-selection'].includes(group)) {
  const generated = spawnSync(process.execPath, ['packages/sdk/scripts/generate-tool-protocol.mjs'], { cwd: root, encoding: 'utf8' });
  writeFileSync(join(root, 'sdk-protocol-generation.log'), (generated.stdout ?? '') + (generated.stderr ?? ''));
  assert.equal(generated.status, 0, 'Candidate-only official protocol generation');
}
const comparisons = [];
if (!sourceTest) {
  const selected = group === 'w6-project-write' ? [
    ['src/adapters/web/projectFiles.ts', 'repair04', 'project-file-write-boundary.log'],
  ] : group === 'w6-workspace-bridge' ? [
    ['ui/server/routes/projects.js', 'repair04', 'project-workspace-cleanup.log'],
    ['ui/server/pilotdeck-bridge.js', 'repair03', 'bridge-replay-generation-settled.log'],
  ] : group === 'w6-hello' ? [
    ['packages/sdk/src/transport.ts', 'repair118', 'sdk-hello-timeout.log'],
    ['packages/sdk/src/embedded.ts', 'repair118', 'sdk-hello-timeout.log'],
  ] : group === 'w6-plugin-stop' ? [
    ['ui/server/utils/plugin-process-manager.js', 'repair118', 'plugin-process-stop.log'],
  ] : group === 'w6-desktop' ? [
    ['apps/desktop/src/main.ts', 'repair03', 'desktop-readiness-stop.log'],
  ] : group === 'w6-dialog' ? [
    ['packages/sdk/src/manual-dialog-renderer.ts', 'repair03', 'manual-dialog-cleanup.log'],
  ] : group === 'w6-channel' ? [
    ['src/adapters/channel/protocol/ImPermissionHelper.ts', 'repair03', 'permission-generation-reuse.log'],
    ['src/adapters/channel/wecom/WeComChannel.ts', 'repair03', 'wecom-socket-generation.log'],
  ] : group === 'w6-mcp' ? [
    ['src/cli/SessionMcpRuntimeBundle.ts', 'repair03', 'mcp-assembly-admitted-races.log'],
    ['src/cli/SessionMcpRuntimeBundle.ts', 'repair03', 'mcp-registered-rollback.log'],
  ] : group === 'w6-next' ? [
    ['src/cli/commands/chatSearch.ts', 'repair04', 'chat-search-args.log'],
    ['ui/server/utils/nativeFolderPicker.js', 'repair03', 'native-picker-fallback.log'],
  ] : [
    ['src/cli/SessionSubagentContinuationBundle.ts', 'repair04', 'subagent-registration-rollback.log'],
    ['src/cli/ProjectAutomationBundle.ts', 'repair03', 'automation-stop-boundaries.log'],
  ];
  for (const [path, repair, red] of selected) {
    const authorPath = `/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/${repair}/${path}`;
    assert.ok(readFileSync(join(cwd, path)).equals(readFileSync(authorPath)), path);
    const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/' + red;
    const originalMtime = statSync(original).mtime.toISOString();
    const copy = join(root, 'first-red-' + red); copyFileSync(original, copy);
    assert.ok(readFileSync(copy).equals(readFileSync(original)));
    comparisons.push({ path, authorPath, byte_equal: true, original, copy, originalMtime });
  }
}
writeJson(join(root, 'candidate.json'), { source: cwd, files: [...files], tests, comparisons, available_bytes_before: availableBytes,
  profile: sourceTest ? 'Isolated source copy with tsx and borrowed dependencies' : 'Fresh copied source transpilation; not a typecheck; borrowed dependencies' });
const env = { TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out'),
  W5_ARTIFACT_ROOT: root, W6_ARTIFACT_ROOT: root, PILOTDECK_TELEMETRY_ENABLED: '0', TSX_DISABLE_CACHE: '1' };
if (group === 'w6-mcp') env.W6_REMEDIATION_SNAPSHOT = root;
for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const pattern = process.argv[4];
const args = [...(sourceTest ? ['--import', 'tsx'] : []), '--test', '--test-concurrency=1',
  '--test-timeout=' + (['cron-gateway-real-provider', 'ao-gateway-real-provider'].includes(group) ? '55000' : '15000'),
  ...(['cron-gateway-real-provider', 'ao-gateway-real-provider', 'automation-gateway-observation', 'cron-gateway-controls', 'ao-gateway-controls', 'automation-native-wire', 'automation-config-watch', 'automation-ao-watch'].includes(group) ? ['--import', './tests/nonfrontend-conformance/W5-native-config-loader-2540.mjs'] : []),
  ...(pattern ? ['--test-name-pattern=' + pattern] : []), ...tests];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60000 });
writeFileSync(join(root, 'test.log'), (result.stdout ?? '') + (result.stderr ?? ''));
const drift = [...files].filter(path => !readFileSync(join(cwd, path)).equals(readFileSync(join(root, path))));
const lines = (result.stdout ?? '').split('\n');
const receipt = { run_id: `W5-0503-${group}-${suffix}`, author: 'W5', started_at: started, finished_at: new Date().toISOString(),
  cwd: root, command: [process.execPath, ...args], env_overrides: env, exit_code: result.status, signal: result.signal,
  artifact: join(root, 'test.log'), candidate: join(root, 'candidate.json'), drift,
  classification: sourceTest ? 'AUTHOR_LOCAL_REQUIREMENT_EVIDENCE' : 'INDEPENDENT_BOUNDED_REVIEW',
  passing: lines.filter(line => /^ok /.test(line)), failing: lines.filter(line => /^not ok /.test(line)),
  summary: lines.filter(line => /^# (tests|pass|fail|cancelled|skipped) /.test(line)), whole_clause_pass: false };
writeJson(join(root, 'receipt.json'), receipt);
const runsPath = join(report, 'runs.jsonl');
const runs = readFileSync(runsPath, 'utf8').trim().split('\n').map(JSON.parse);
assert.ok(!runs.some(row => row.run_id === receipt.run_id)); runs.push(receipt);
writeFileSync(runsPath, runs.map(row => JSON.stringify(row)).join('\n') + '\n');
console.log(JSON.stringify(receipt));
