import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, statfsSync, symlinkSync, writeFileSync } from './W5-archive-inputs-20261026.mjs';
import { dirname, join } from 'node:path';
import { spawnSync } from './W5-archive-child-process-20261026.mjs';

const cwd = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck'; assert.equal(process.cwd(), cwd);
const base = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const source = join(base, 'web-http-846'), root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r4650-web-846-a';
const read = p => readFileSync(p, 'utf8'), json = p => JSON.parse(read(p));
function gate() { const s = statfsSync(cwd), n = s.bavail * s.bsize; assert.ok(n >= 10 * 1024 ** 3); return n; }
const available = gate(); assert.ok(!existsSync(root));
const author = json(source + '.json'), manifest = json(author.candidateFiles); assert.equal(author.exit, 0); assert.equal(author.signal, null);
const startup = 'tests/nonfrontend-conformance/W6-remediation-web-startup-http.spec.mjs';
const upgrade = 'tests/nonfrontend-conformance/W6-remediation-web-upgrade-drain.spec.mjs';
const red840 = join(base, 'web-http-red840'), red844 = join(base, 'web-http-red844');
const oldStartup = read(join(red840, startup));
const adaptedStartup = oldStartup.replace('      startServerAfterStartup, runServerStartupBeforeListen,', '      wss: { clients: new Set(), close(callback) { callback(); } }, startServerAfterStartup, runServerStartupBeforeListen,');
assert.notEqual(adaptedStartup, oldStartup); assert.ok(read(join(source, startup)).startsWith(adaptedStartup));
assert.ok(read(join(source, upgrade)).startsWith(read(join(red844, upgrade))));
for (const red of [red840, red844]) assert.ok(read(red + '.log').includes('# fail 2'));
const tests = author.command.filter(s => s.startsWith('tests/')); assert.equal(tests.length, 4);
mkdirSync(root);
for (const file of manifest.files) {
  assert.ok(!file.startsWith('/') && !file.split('/').includes('..'));
  mkdirSync(dirname(join(root, file)), { recursive: true }); copyFileSync(join(source, file), join(root, file));
}
symlinkSync(join(cwd, 'node_modules'), join(root, 'node_modules'));
const preserved = [];
for (const file of [source + '.json', source + '.log', author.candidateFiles, ...[red840, red844].flatMap(red => [red + '.json', red + '.log', join(red, 'candidate.json')]),
  join(red840, startup), join(red844, upgrade), join(red840, 'ui/server/index.js'), join(red844, 'ui/server/index.js')]) {
  const copy = join(root, 'preserved-' + preserved.length); copyFileSync(file, copy); preserved.push({ original: file, copy, mtime_ms: statSync(file).mtimeMs });
}
const candidate = join(root, 'candidate.json'); writeFileSync(candidate, JSON.stringify({ source, files: manifest.files, tests, available_bytes_before: available,
  original840_assertions: 'Exact original source prefix except one explicit empty wss close dependency slot;new refusal assertion appended',
  original844_assertions: 'Exact unchanged original source prefix;single/combined refusal assertions appended', scope: 'W5 isolated exact846 full20 named assertions;current842 not used' }, null, 2) + '\n');
const env = { ...process.env, TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', W6_ARTIFACT_ROOT: join(root, 'owned'), W5_ARTIFACT_ROOT: join(root, 'owned'),
  TMPDIR: join(root, 'tmp'), PILOT_HOME: join(root, 'home'), PILOT_OUTPUT_DIR: join(root, 'out') };
delete env.NODE_OPTIONS; env.TMP = env.TEMP = env.TMPDIR;
for (const key of ['W6_ARTIFACT_ROOT', 'TMPDIR', 'PILOT_HOME', 'PILOT_OUTPUT_DIR']) mkdirSync(env[key]);
const args = author.command.slice(1), before = gate(), started = new Date().toISOString();
const result = spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const artifact = join(root, 'test.log'); writeFileSync(artifact, (result.stdout ?? '') + (result.stderr ?? ''));
const lines = (result.stdout ?? '').split('\n'), counts = {};
for (const line of lines) { const m = /^# (tests|pass|fail|cancelled|skipped) (\d+)$/.exec(line); if (m) counts[m[1]] = Number(m[2]); }
for (const p of preserved) { assert.ok(readFileSync(p.original).equals(readFileSync(p.copy))); assert.equal(statSync(p.original).mtimeMs, p.mtime_ms); }
const receipt = { run_id: 'W5-4650-web-846-a', author: 'W5 nonauthor reviewer', source, cwd: root, candidate, artifact,
  command: [process.execPath, ...args], started_at: started, finished_at: new Date().toISOString(), exit_code: result.status, signal: result.signal, counts,
  passing: lines.filter(l => /^ok /.test(l)), failing: lines.filter(l => /^not ok /.test(l)), preserved,
  drift: manifest.files.filter(f => !readFileSync(join(source, f)).equals(readFileSync(join(root, f)))),
  current_drift: manifest.files.filter(f => !existsSync(join(cwd, f)) || !readFileSync(join(cwd, f)).equals(readFileSync(join(root, f)))),
  original840_assertions_retained: true, original844_assertions_retained: true, available_bytes_before_run: before,
  scope: 'AST-extracted original startServer with controlled dependencies;native private loopback HTTP/ws peers,HTTP/ws cached close,1001,exact single and combined refusal,prior startup/knowledge controls. Not installed full Web process.',
  independent_disposition: 'PENDING_EXACT_FROZEN_REVIEW', whole_clause_pass: false, current_whole_dependency_closure_accepted: false, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(join(root, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt));
assert.equal(result.status, 0); assert.deepEqual(counts, { tests: 20, pass: 20, fail: 0, cancelled: 0, skipped: 0 }); assert.deepEqual(receipt.drift, []);
