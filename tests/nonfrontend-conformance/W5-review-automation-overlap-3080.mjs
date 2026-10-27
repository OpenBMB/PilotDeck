import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const selected = process.argv[3] ?? '675'; assert.ok(['675', '682', '685'].includes(selected));
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022', source = join(artifacts, 'W6/remediation/repair' + selected);
const old = join(artifacts, 'W5/r0503-automation-stop-overlap-a'), root = join(artifacts, 'W5/r3080-overlap-' + (process.argv[2] ?? 'a'));
const disk = statfsSync(artifacts), availableBytes = disk.bavail * disk.bsize;
assert.ok(availableBytes >= 10 * 1024 ** 3, 'Do not start an artifact task below10GiB available');
assert.ok(!existsSync(root)); mkdirSync(root);
const original = 'tests/nonfrontend-conformance/W5-automation-stop-overlap-2830.spec.ts', derivative = 'tests/nonfrontend-conformance/W5-automation-stop-contract-3080.spec.ts';
const native = 'tests/nonfrontend-conformance/W6-remediation-automation-overlap.spec.ts', bundle = 'src/cli/ProjectAutomationBundle.ts';
const originalBytes = readFileSync(join(old, original)); assert.ok(originalBytes.equals(readFileSync(join(cwd, original))));
const expected = originalBytes.toString().replace("import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';", "import { resolveCronPaths } from '../../src/cron/storage/CronPaths.js';\nimport { CronTaskStore } from '../../src/cron/storage/CronTaskStore.js';")
  .replace('(await managers[1].listTasks({ projectKey })).tasks[0]?.taskId', '(await new CronTaskStore(paths).listTasks())[0]?.taskId')
  .replace("    assert.equal(publishedAfterStop, undefined, 'A completed stop must not be followed by late Cron publication');", "    assert.equal(publishedAfterStop, undefined, 'A completed stop must not be followed by late Cron publication');\n    for (const manager of managers) await assert.rejects(manager.listTasks({ projectKey }), /draining/);");
assert.equal(readFileSync(join(cwd, derivative), 'utf8'), expected, 'Only original poststop read boundary plus exact drained-manager assertions differ');
const files = new Set();
function origin(file) { return file === original ? join(old, file) : file === derivative ? join(cwd, file) : join(source, file); }
function visit(file) {
  if (files.has(file)) return; files.add(file); const path = origin(file); assert.ok(existsSync(path), file);
  if (!/\.[cm]?[jt]sx?$/.test(file)) return;
  for (const item of ts.preProcessFile(readFileSync(path, 'utf8'), true, true).importedFiles) {
    if (!item.fileName.startsWith('.')) continue;
    const requested = resolve(dirname(join(source, file)), item.fileName);
    const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested, requested + '.ts', requested + '.js', join(requested, 'index.ts')]
      .find(path => existsSync(path) && statSync(path).isFile());
    if (selected?.startsWith(source + '/')) visit(selected.slice(source.length + 1));
  }
}
[original, derivative, native, 'package.json', 'tsconfig.json'].forEach(visit);
const executions = [], started_at = new Date().toISOString();
const cases = ['682', '685'].includes(selected) ? [['contract' + selected, derivative, false, 0]] : [['original675', original, false, 1], ['contract-old', derivative, true, 1], ['contract675', derivative, false, 0], ['native675', native, false, 0]];
for (const [name, test, useOld, expectedExit] of cases) {
  const work = join(root, name); mkdirSync(work);
  for (const file of files) { const target = join(work, file); mkdirSync(dirname(target), { recursive: true }); copyFileSync(useOld && file === bundle ? join(old, file) : origin(file), target); }
  symlinkSync(join(cwd, 'node_modules'), join(work, 'node_modules')); const home = join(work, 'home'); mkdirSync(home);
  const command = ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000', test];
  const result = spawnSync(process.execPath, command, { cwd: work, encoding: 'utf8', timeout: 25000, maxBuffer: 8 * 1024 * 1024,
    env: { ...process.env, W5_ARTIFACT_ROOT: home, W6_ARTIFACT_ROOT: home, PILOT_HOME: home, TMPDIR: home, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0' } });
  const output = (result.stdout ?? '') + (result.stderr ?? ''), artifact = join(root, name + '.log'); writeFileSync(artifact, output);
  executions.push({ name, command, cwd: work, expectedExit, exit_code: result.status, signal: result.signal, error: result.error?.message, artifact,
    passing: output.split('\n').filter(line => /^ok /.test(line)), failing: output.split('\n').filter(line => /^not ok /.test(line)) });
}
const drift = [...files].filter(file => !readFileSync(origin(file)).equals(readFileSync(join(root, 'contract' + selected, file))));
const receipt = { run_id: 'W5-3080-overlap-' + (process.argv[2] ?? 'a'), source, old, cwd: root, started_at, finished_at: new Date().toISOString(),
  files: [...files], executions, drift, available_bytes_before: availableBytes, derivative_relation: 'exact original plus CronTaskStore poststop read and every-manager draining refusal; target assertions unchanged',
  exit_code: executions.every(row => row.exit_code === row.expectedExit && row.signal === null && !row.error) && !drift.length ? 0 : 1,
  classification: 'INDEPENDENT_BOUNDED_REVIEW', whole_clause_pass: false, artifact: join(root, 'receipt.json') };
writeFileSync(receipt.artifact, JSON.stringify(receipt, null, 2) + '\n');
const ledger = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation/runs.jsonl');
const rows = readFileSync(ledger, 'utf8').trim().split('\n').map(JSON.parse); assert.ok(!rows.some(row => row.run_id === receipt.run_id));
writeFileSync(ledger, [...rows, receipt].map(JSON.stringify).join('\n') + '\n');
console.log(JSON.stringify(receipt)); process.exitCode = receipt.exit_code;
