import assert from 'node:assert/strict';
import fs from '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck/tests/nonfrontend-conformance/W8-archive-input-fs-20261026.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../..', import.meta.url));
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation';
const phase = process.argv[2]; assert.match(phase, /^[a-z0-9-]+$/);
const root = path.join(artifacts, `union-inputs-${phase}`); assert.equal(fs.existsSync(root), false);
const cacheRoot = path.join(artifacts, 'cache-fixed-c');
const desktopRoot = path.join(artifacts, 'desktop-real-backend-20261025-startup-order-retry-regression');
const cache = JSON.parse(fs.readFileSync(path.join(cacheRoot, 'inputs.json')));
const desktop = JSON.parse(fs.readFileSync(path.join(desktopRoot, 'inputs.json')));
const selected = new Map();
const select = (file, original, owner, role) => selected.set(file, { file, original, owner, role });
// W6 retains authority for its unified tree. These are explicit W8 input files,
// not another runnable candidate or a copy of moving cross-owner production.
for (const file of ['ui/server/pilotdeck-bridge.js', 'apps/desktop/src/main.ts']) {
  const row = cache.inputs.find(entry => entry.file === file); assert.ok(row);
  assert.ok(fs.readFileSync(row.copy).equals(fs.readFileSync(path.join(source, file))), `stable input differs: ${file}`);
  select(file, row.copy, 'W8 cache-fixed-c;request63 main/bridge plus request64 cache delta', 'production');
}
for (const file of desktop.copied.filter(file => file.startsWith('apps/desktop/src/') || file.startsWith('apps/desktop/resources/icons/'))) {
  if (selected.has(file)) continue;
  const original = path.join(desktop.candidate, file);
  assert.ok(fs.readFileSync(original).equals(fs.readFileSync(path.join(source, file))), `desktop support drift: ${file}`);
  select(file, original, 'W8 retained actual desktop backend profile,unchanged support', 'desktop-support');
}
for (const file of ['ui/server/index.js', 'ui/server/services/runtimeCoordination.js']) {
  const row = cache.inputs.find(entry => entry.file === file); assert.ok(row);
  const original = row.copy;
  assert.ok(fs.readFileSync(original).equals(fs.readFileSync(path.join(source, file))), `Web startup drift: ${file}`);
  select(file, original, 'W8 cache-fixed-c exact frozen Web startup/cleanup cohort;later than desktop historical profile', 'production');
}
for (const file of ['tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs',
  'tests/nonfrontend-conformance/W8-native-delete-split-worker.mjs', 'tests/nonfrontend-conformance/W8-native-delete-gateway-worker.mjs',
  'tests/nonfrontend-conformance/W8-desktop-real-backend-observer.cjs',
  'tests/nonfrontend-conformance/W8-union-web-dashboard-entry.spec.mjs']) {
  select(file, path.join(source, file), 'W8 current explicit test instrumentation', 'test');
}
const inputs = [];
for (const row of selected.values()) {
  const copy = path.join(root, 'inputs', row.file); fs.mkdirSync(path.dirname(copy), { recursive: true });
  fs.copyFileSync(row.original, copy); inputs.push({ ...row, copy });
}
fs.writeFileSync(path.join(root, 'handoff.json'), JSON.stringify({
  kind: 'W8_INPUT_BUNDLE_NOT_UNIFIED_CANDIDATE', source, root, inputs,
  stable_provenance: { cacheRoot, desktopRoot },
  desktop_dependencies: desktop.dependencies,
  node: '/opt/homebrew/Cellar/node@22/22.23.3_3/bin/node',
  conditions: ['W6 declares and owns single named unified successor/manifest before behavior launch',
    'W8 files copied by W6 from these exact saved inputs;no alternate tree called same candidate',
    'runner scoped caffeinate -i -s;AC/open lid/awake;original bounds;monotonic/PID/phase and focused power evidence',
    'one serial private HOME/PILOT_HOME/TMP runner;actual cleanup and source correspondence',
    'no historical test-count sum or installed-profile acceptance'],
  test_plan: {
    web: { entry: 'Original plugin deletion HTTP/RemoteGateway/createLocalGateway with native Web/Gateway/plugin processes',
      test: 'W8-native-delete-split.spec.mjs', env: { W8_SPLIT_UNIFIED: '1' }, scene_bound_ms: 60000, parent_bound_ms: 140000,
      expected: 'held-success,cancelled,cancelled-rebuild-failure,config-failure;retain original unknown/refusal;task exit/source/config/fence/ports cleanup receipts' },
    dashboard: { entry: 'Full original bridge.getRouterDashboardData import/dispatch',
      test: 'W8-union-web-dashboard-entry.spec.mjs', file_bound_ms: 15000, parent_bound_ms: 30000,
      limit: 'Seeded persisted stats/transcript query projection;not actual inference/producer or HTTP route' },
    desktop: { entry: 'Original Electron main/preload -> actual Web index -> actual Gateway CLI,development profile',
      observer: 'W8-desktop-real-backend-observer.cjs', scenario: 'gateway-retry', parent_bound_ms: 150000,
      limit: 'Existing transpile/profile launcher must be adapted to consume same declared W6 candidate and record derived outputs;old recursive copying launcher must not run as unified acceptance' }
  },
  behavior_runs: 0, unified_candidate_created: false, whole_facet_pass: false, parent_acceptance: 0,
}, null, 2));
console.log(JSON.stringify({ root, inputs: inputs.length, behaviorRuns: 0, unifiedCandidateCreated: false }));
