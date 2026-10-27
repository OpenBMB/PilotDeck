import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statfsSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/authorized-ao31-ao32-20261025';
const [mode, name, test, suffix = 'a'] = process.argv.slice(2);
const sources = ['src/always-on/storage/DiscoveryStateStore.ts', 'src/always-on/runtime/DiscoveryScheduler.ts'];
const disk = statfsSync(cwd); assert.ok(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
if (mode === 'freeze') {
  assert.ok(!existsSync(root)); mkdirSync(root);
  for (const file of sources) {
    const dest = join(root, 'red', file); mkdirSync(dirname(dest), { recursive: true }); copyFileSync(join(cwd, file), dest);
  }
  writeFileSync(join(root, 'authorization.json'), JSON.stringify({ captured_at: new Date().toISOString(), source: cwd, sources,
    authorization: 'Coordinator 2026-10-25 02:25: AO31/32 are concrete original counterexamples; existing R4 own-owner repair authorization remains effective. Verify scope, minimally repair own state/scheduler, preserve reds, freeze successor for W4.',
    original_reds: ['r3300-ao-scheduler-service-overlap-20261025-b', 'r3300-ao-scheduler-stale-gate-20261025-a'],
    scope: 'Own native AO state mutation ordering and Scheduler gate revalidation only; no shared port or other-owner edits.' }, null, 2) + '\n');
} else {
  assert.equal(mode, 'run'); assert.ok(existsSync(join(root, 'authorization.json')));
  assert.ok(/^[a-z0-9-]+$/.test(name)); assert.ok(/^[a-z0-9]+$/.test(suffix));
  const record = join(root, 'executions', name + '-' + suffix); assert.ok(!existsSync(record)); mkdirSync(record, { recursive: true });
  const env = { ...process.env }; delete env.NODE_OPTIONS;
  const selected_env = Object.fromEntries(['W5_ASSERT_DAILY_BUDGET', 'W5_TEST_NAME_PATTERN'].map(key => [key, env[key] ?? null]));
  const command = [process.execPath, 'tests/nonfrontend-conformance/W5-run-minimal-3300.mjs', name, test, suffix];
  const request = { started_at: new Date().toISOString(), cwd, command, selected_env };
  writeFileSync(join(record, 'execution-request.json'), JSON.stringify(request, null, 2) + '\n');
  const result = spawnSync(command[0], command.slice(1), { cwd, env, encoding: 'utf8', timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
  writeFileSync(join(record, 'runner.log'), (result.stdout ?? '') + (result.stderr ?? ''));
  const receipt = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r3300-' + name + '-' + suffix + '/receipt.json';
  const execution = { ...request, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal,
    error: result.error?.message, receipt, result: existsSync(receipt) ? JSON.parse(readFileSync(receipt, 'utf8')) : null };
  writeFileSync(join(record, 'execution.json'), JSON.stringify(execution, null, 2) + '\n');
  console.log(JSON.stringify(execution)); process.exitCode = result.status === 0 ? 0 : 1;
}
