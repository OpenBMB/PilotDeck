import assert from 'node:assert/strict';
import { spawn, execFileSync } from './W5-archive-child-process-20261026.mjs';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';

const source = process.cwd();
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/native-owner-20261026-unified4d-final';
const rebuild = process.argv[2] === 'sdk-rebuild-clear';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/'
  + (rebuild ? 'w6-sdk-rebuild-clear-independent-20261026-b' : 'w6-active-resources-independent-20261026');
const candidate = path.join(out, 'candidate');
const modes = rebuild ? ['sdk-rebuild-clear'] : ['catalog', 'active-tool', 'active-mcp', 'active-router', 'mcp-cleanup-failure'];
function save(file, data) {
  assert.equal(fs.existsSync(file), false);
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + file + '\n'
    + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
}
function snapshot(file) {
  return { file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs };
}
function changed(rows) {
  return rows.filter(row => !row.bytes.equals(fs.readFileSync(row.file))
    || row.mtime !== fs.statSync(row.file, { bigint: true }).mtimeNs).map(row => row.file);
}
assert.ok(fs.statfsSync(source).bavail * fs.statfsSync(source).bsize >= 10 * 1024 ** 3);
assert.equal(fs.existsSync(out), false);
const manifest = JSON.parse(fs.readFileSync(path.join(author, 'inputs.json')));
const authorFiles = [...manifest.inputs.map(row => row.copy), ...fs.readdirSync(author)
  .map(file => path.join(author, file)).filter(file => fs.statSync(file).isFile())];
const preserved = authorFiles.map(snapshot);
fs.mkdirSync(out);
execFileSync('cp', ['-cR', manifest.candidate, candidate]);
const correspondence = manifest.inputs.map(row => ({ file: row.file,
  author_equal: fs.readFileSync(row.copy).equals(fs.readFileSync(path.join(candidate, row.file))) }));
assert.ok(correspondence.every(row => row.author_equal));
const selected = manifest.inputs.filter(row => row.owner === 'W6 current finite C3/C6 delta').map(row => ({
  file: row.file, current_equal: fs.readFileSync(path.join(source, row.file)).equals(fs.readFileSync(path.join(candidate, row.file))) }));
if (!rebuild) assert.ok(selected.every(row => row.current_equal));
const runtimeFile = 'src/extension/plugins/runtime/PluginRuntime.ts';
const runtimeBoundary = {
  file: runtimeFile,
  frozenCleanupSuccessorEqual: fs.readFileSync(path.join(candidate, runtimeFile)).equals(fs.readFileSync(
    '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/plugin-cleanup-successor-c-20261026/candidate/' + runtimeFile)),
  currentC4Equal: fs.readFileSync(path.join(candidate, runtimeFile)).equals(fs.readFileSync(path.join(source, runtimeFile))),
};
assert.equal(runtimeBoundary.frozenCleanupSuccessorEqual, true);
assert.equal(runtimeBoundary.currentC4Equal, false);
const before = manifest.inputs.map(row => snapshot(path.join(candidate, row.file)));
const runtime = path.join(out, 'runtime');
for (const dir of ['home', 'tmp', 'scenes']) fs.mkdirSync(path.join(runtime, dir), { recursive: true });
const command = [manifest.executable, '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000',
  '--test-name-pattern=actual SDK preparation/load owner (' + modes.join('|') + ')$',
  'tests/nonfrontend-conformance/W6-native-owner.spec.mjs'];
const env = { PATH: process.env.PATH, HOME: path.join(runtime, 'home'), TMPDIR: path.join(runtime, 'tmp'),
  W6_OWNER_ARTIFACT: path.join(runtime, 'scenes'), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1' };
save(path.join(out, 'candidate.json'), { author, candidate, selected, correspondence, runtimeBoundary, command, env,
  dependency_boundary: manifest.dependencies, source_boundary: rebuild
    ? 'Exact historical frozen W6 union only; selected current correspondence recorded without claiming current assembly acceptance.'
    : 'Exact frozen W6 union; selected W6 overlays current-equal. Old W5 cleanup successor Runtime excludes current C4 author changes.',
  whole_clause_pass: false });
const stdout = fs.openSync(path.join(out, 'test.log'), 'wx');
const started_at = new Date().toISOString();
const child = spawn(command[0], command.slice(1), { cwd: candidate, env, stdio: ['ignore', stdout, stdout], detached: true });
let timeout = false;
const timer = setTimeout(() => { timeout = true; process.kill(-child.pid, 'SIGTERM'); }, 55000);
const result = await new Promise((resolve, reject) => {
  child.once('error', reject);
  child.once('close', (exit_code, signal) => resolve({ exit_code, signal }));
});
clearTimeout(timer); fs.closeSync(stdout);
const log = fs.readFileSync(path.join(out, 'test.log'), 'utf8');
const counts = Object.fromEntries(['tests', 'pass', 'fail', 'cancelled', 'skipped'].map(name => [name,
  Number(log.match(new RegExp('^# ' + name + ' (\\d+)$', 'm'))?.[1] ?? 0)]));
const observations = modes.map(mode => ({ mode, value: fs.existsSync(path.join(runtime, 'scenes', mode, 'observations.json'))
  ? JSON.parse(fs.readFileSync(path.join(runtime, 'scenes', mode, 'observations.json'))) : null }));
const drift = changed(before);
const author_changed = changed(preserved);
const receipt = { run_id: rebuild ? 'W5-W6-SDK-REBUILD-CLEAR-INDEPENDENT-20261026' : 'W5-W6-ACTIVE-RESOURCES-INDEPENDENT-20261026', command, cwd: candidate, started_at,
  finished_at: new Date().toISOString(), ...result, timeout, natural_exit: !timeout && result.signal === null,
  counts, selected, files: before.length, drift, author_changed, runtimeBoundary, observations,
  candidate: path.join(out, 'candidate.json'), artifact: path.join(out, 'test.log'), receipt: path.join(out, 'receipt.json'),
  author_controls_not_repeated: 10, web_reruns: 0, type_reruns: 0, production_edits: [], whole_clause_pass: false,
  parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
save(path.join(out, 'receipt.json'), receipt);
console.log(JSON.stringify({ ...receipt, observations: observations.map(row => ({ mode: row.mode, effects: row.value?.effects })) }, null, 2));
process.exitCode = result.exit_code !== 0 || timeout || counts.pass !== modes.length || counts.fail || drift.length || author_changed.length ? 1 : 0;
