import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, writeFileSync, readFileSync } from './W5-archive-inputs-20261026.mjs';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';
import { join } from 'node:path';
const startedAt = new Date().toISOString();
const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0533-managed-sop-env-b';
assert.ok(!existsSync(root)); mkdirSync(root);
cpSync('packages/sop-runtime', join(root, 'package'), { recursive: true, filter: path => !/(__pycache__|\.egg-info|\/\.venv|\/build)(\/|$)/.test(path) });
const python = '/Users/a1/Desktop/claw/openbmb/StaffDeck-final-accepted/backend/.venv/bin/python';
const commands = [[python, '-m', 'venv', '--system-site-packages', join(root, 'venv')],
  [join(root, 'venv/bin/python'), '-m', 'pip', 'install', '--no-index', '--no-deps', '--no-build-isolation', join(root, 'package')],
  [join(root, 'venv/bin/python'), '-c', 'import uvicorn, fastapi, staffdeck_sop_runtime; print(uvicorn.__file__); print(staffdeck_sop_runtime.__file__)']];
let log = '', exit = 0;
for (const [command, ...args] of commands) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', timeout: 60000,
    env: { ...process.env, TMPDIR: root, PIP_DISABLE_PIP_VERSION_CHECK: '1' } });
  log += JSON.stringify([command, ...args]) + '\n' + (result.stdout ?? '') + (result.stderr ?? '');
  if (result.status !== 0) { exit = result.status ?? 1; break; }
  if (args[1] === 'venv') {
    const inherited = spawnSync(python, ['-c', 'import sysconfig; print(sysconfig.get_path("purelib"))'], { encoding: 'utf8' });
    assert.equal(inherited.status, 0);
    writeFileSync(join(root, 'venv/lib/python3.11/site-packages/W5-local-dependencies.pth'), inherited.stdout.trim() + '\n');
  }
}
writeFileSync(join(root, 'prepare.log'), log);
const receipt = { run_id: 'W5-0533-managed-sop-env-b', author: 'W5', started_at: startedAt, finished_at: new Date().toISOString(), cwd,
  command: commands, exit_code: exit, artifact: join(root, 'prepare.log'), python: join(root, 'venv/bin/python'),
  classification: 'W5_ISOLATED_LOCAL_PACKAGE_PREPARATION', source_copy: join(root, 'package'), network_index: false, shared_environment_mutated: false };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
const path = 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl'; const runs = readFileSync(path, 'utf8').trim().split('\n').map(JSON.parse);
runs.push(receipt); writeFileSync(path, runs.map(JSON.stringify).join('\n') + '\n'); console.log(JSON.stringify(receipt)); process.exitCode = exit;
