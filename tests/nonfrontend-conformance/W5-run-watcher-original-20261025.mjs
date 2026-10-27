import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const source = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), source);
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const root = join(artifacts, 'W5/watcher-original-current-20261025');
assert.equal(existsSync(root), false);
const disk = statfsSync(source), available = disk.bavail * disk.bsize;
assert.ok(available >= 10 * 1024 ** 3);
const test = 'tests/nonfrontend-conformance/W6-config-watcher-stop.spec.mjs';
const original = join(artifacts, 'W6/config-watcher-stop.log');
const before = { bytes: readFileSync(original), mtime: statSync(original).mtimeMs };
const files = ['package.json', 'ui/server/services/pilotdeckConfigWatcher.js', test];
const prior = join(artifacts, 'W5/private-review-5000/defect-review-1209-candidate');
assert.ok(readFileSync(join(source, test)).equals(readFileSync(join(prior, test))));
assert.equal(readFileSync(join(source, files[1])).equals(readFileSync(join(prior, files[1]))), false);
const candidate = join(root, 'candidate'); mkdirSync(candidate, { recursive: true });
for (const file of files) { mkdirSync(dirname(join(candidate, file)), { recursive: true }); copyFileSync(join(source, file), join(candidate, file)); }
copyFileSync(original, join(root, 'original-red.log'));
writeFileSync(join(root, 'candidate.json'), JSON.stringify({ source, candidate, files, tests: [test],
  profile: 'Original VM assertion; imports stripped by retained fixture; no runtime dependency installation', whole_clause_pass: false }, null, 2));
const env = { ...process.env, PILOTDECK_TELEMETRY_ENABLED: '0', TSX_DISABLE_CACHE: '1' };
delete env.NODE_OPTIONS;
for (const [key, name] of Object.entries({ TMPDIR: 'tmp', PILOT_HOME: 'home', PILOT_OUTPUT_DIR: 'out',
  W5_ARTIFACT_ROOT: 'storage', XDG_CONFIG_HOME: 'xdg-config', XDG_CACHE_HOME: 'xdg-cache', XDG_STATE_HOME: 'xdg-state' })) {
  env[key] = join(root, name); mkdirSync(env[key]);
}
env.TMP = env.TEMP = env.TMPDIR;
const args = ['--test', '--test-concurrency=1', '--test-timeout=15000', test];
const started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: candidate, env, encoding: 'utf8', timeout: 20000, maxBuffer: 1024 ** 2 });
const log = (result.stdout ?? '') + (result.stderr ?? ''), counts = {};
writeFileSync(join(root, 'test.log'), log);
for (const line of log.split('\n')) { const match = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (match) counts[match[1]] = Number(match[2]); }
const originalUnchanged = readFileSync(original).equals(before.bytes) && statSync(original).mtimeMs === before.mtime;
const receipt = { run_id: 'W5-W6-WATCHER-ORIGINAL-CURRENT-20261025', started_at: started, finished_at: new Date().toISOString(),
  command: [process.execPath, ...args], cwd: candidate, exit_code: result.status, signal: result.signal, counts,
  candidate: join(root, 'candidate.json'), artifact: join(root, 'test.log'), source_files: files.length,
  drift: files.filter(file => !readFileSync(join(source, file)).equals(readFileSync(join(candidate, file)))),
  original_red: original, original_unchanged: originalUnchanged, free_bytes_before: available,
  whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2));
console.log(log); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.equal(result.signal, null); assert.deepEqual(receipt.drift, []);
assert.deepEqual(counts, { tests: 1, pass: 1, fail: 0, cancelled: 0, skipped: 0 }); assert.ok(originalUnchanged);
