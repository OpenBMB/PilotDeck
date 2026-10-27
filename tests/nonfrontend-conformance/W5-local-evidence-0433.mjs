import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import ts from 'typescript';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), cwd);
const report = join(cwd, 'docs/plan/nonfrontend-conformance/W5/remediation');
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r0433c';
assert.ok(!existsSync(root), 'Refuse to overwrite existing evidence');
mkdirSync(root);
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const runsPath = join(report, 'runs.jsonl');
const append = receipt => {
  const rows = readFileSync(runsPath, 'utf8').trim().split('\n').map(JSON.parse);
  assert.ok(!rows.some(row => row.run_id === receipt.run_id));
  writeJson(receipt.artifact.replace(/test\.log$/, 'receipt.json'), receipt);
  rows.push(receipt);
  writeFileSync(runsPath, rows.map(row => JSON.stringify(row)).join('\n') + '\n');
};
function snapshot(target, entries) {
  const files = new Set();
  const visit = path => {
    if (files.has(path)) return;
    files.add(path);
    for (const entry of ts.preProcessFile(readFileSync(join(cwd, path), 'utf8'), true, true).importedFiles) {
      if (!entry.fileName.startsWith('.')) continue;
      const requested = resolve(dirname(join(cwd, path)), entry.fileName);
      const selected = [requested.replace(/\.js$/, '.ts'), requested.replace(/\.js$/, '.tsx'), requested]
        .find(path => existsSync(path) && statSync(path).isFile());
      if (selected?.startsWith(cwd + '/')) visit(selected.slice(cwd.length + 1));
    }
  };
  entries.forEach(visit);
  for (const path of files) {
    const output = join(target, path);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(join(cwd, path), output);
  }
  writeJson(join(target, 'package.json'), { type: 'module', private: true });
  symlinkSync(join(cwd, 'node_modules'), join(target, 'node_modules'));
  return [...files];
}
function run(id, directory, files, args, extra = {}) {
  const env = { TMPDIR: join(directory, 'tmp'), PILOT_HOME: join(directory, 'home'),
    PILOT_OUTPUT_DIR: join(directory, 'out'), W5_ARTIFACT_ROOT: directory,
    W6_ARTIFACT_ROOT: directory, PILOTDECK_TELEMETRY_ENABLED: '0' };
  for (const key of ['TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
  const startedAt = new Date().toISOString();
  const result = spawnSync(process.execPath, args, { cwd: directory, env: { ...process.env, ...env },
    encoding: 'utf8', timeout: 60_000 });
  const artifact = join(directory, 'test.log');
  writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
  const drift = files.filter(path => !readFileSync(join(cwd, path)).equals(readFileSync(join(directory, path))));
  const receipt = { run_id: id, author: 'W5', started_at: startedAt, finished_at: new Date().toISOString(),
    cwd: directory, command: [process.execPath, ...args], env_overrides: env, exit_code: result.status,
    signal: result.signal, artifact, copied_files: files, changed_during_run: drift,
    profile: 'Isolated source copy; tsx for TS; borrowed workspace dependencies; no repository typecheck.', ...extra };
  append(receipt);
  console.log(JSON.stringify({ ...receipt, copied_files: files.length }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(drift, []);
}
const local = join(root, 'cron');
const localTests = ['tests/nonfrontend-conformance/W5-cron-state-evidence-0433.spec.ts'];
const localFiles = snapshot(local, localTests);
run('W5-cron-state-evidence-0433-edit-corrected', local, localFiles,
  ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=15000',
    '--test-name-pattern=W5 0433 concurrent public cron edits', ...localTests],
  { classification: 'AUTHOR_LOCAL_SUBREQUIREMENT_EVIDENCE', assertion_scope: ['cron/ENTITY/BEHAVIOR', 'cron/PERSIST/BEHAVIOR'],
    whole_clause_pass: false });

// Keep the Unix socket path below macOS sockaddr_un's limit while remaining under W5.
const w6 = join(root, 'w6');
const w6Tests = ['tests/nonfrontend-conformance/W6-cron-log-fd.spec.mjs', 'tests/nonfrontend-conformance/W6-cron-owner-eof.spec.mjs'];
const sources = ['ui/server/services/cron-daemon-startup.js', 'ui/server/services/cron-daemon-owner.js'];
const savedAuthor = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/repair03';
for (const path of sources) assert.ok(readFileSync(join(cwd, path)).equals(readFileSync(join(savedAuthor, path))), path);
const w6Files = snapshot(w6, w6Tests);
const preserved = sources.map(path => ({ path, candidate: join(savedAuthor, path), byte_equal: true }));
for (const name of ['cron-log-fd-release.log', 'cron-owner-eof.log']) {
  const original = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/' + name;
  const before = statSync(original);
  const copy = join(w6, 'first-red-' + name);
  copyFileSync(original, copy);
  assert.ok(readFileSync(original).equals(readFileSync(copy)));
  assert.equal(statSync(original).mtimeMs, before.mtimeMs);
  preserved.push({ path: original, copy, byte_equal: true, original_mtime: before.mtime.toISOString() });
}
writeJson(join(w6, 'source-and-first-red.json'), preserved);
run('W5-W6-web01-web02-independent-0433', w6, w6Files,
  ['--test', '--test-concurrency=1', '--test-timeout=15000', ...w6Tests],
  { classification: 'INDEPENDENT_BOUNDED_REVIEW', assertion_scope: ['W6-WEB-01 parent log descriptor', 'W6-WEB-02 incomplete IPC EOF'],
    author_approval_required: false, disposition_rule: 'W5 disposition follows the saved named assertions and source review; no whole-clause acceptance.' });
