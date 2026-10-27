import assert from 'node:assert/strict';
import { spawn, execFileSync } from './W5-archive-child-process-20261026.mjs';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';

const source = process.cwd();
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/native-owner-20261026-unified3c';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-entry-gates-independent-20261026';
const candidate = path.join(out, 'candidate');
function save(file, data) {
  assert.equal(fs.existsSync(file), false);
  const text = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
  execFileSync('apply_patch', [], { input: '*** Begin Patch\n*** Add File: ' + file + '\n'
    + text.trimEnd().split('\n').map(line => '+' + line).join('\n') + '\n*** End Patch\n' });
}
assert.equal(fs.existsSync(out), false);
fs.mkdirSync(out);
const manifest = JSON.parse(fs.readFileSync(path.join(author, 'inputs.json')));
const preserved = [...manifest.inputs.map(row => row.copy), ...['inputs.json', 'result.json', 'stdout.log', 'stderr.log']
  .map(file => path.join(author, file))].map(file => ({ file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs }));
execFileSync('cp', ['-cR', manifest.candidate, candidate]);
const selected = manifest.overlays.map(file => ({ file,
  author_equal: fs.readFileSync(path.join(manifest.candidate, file)).equals(fs.readFileSync(path.join(candidate, file))),
  current_equal: fs.readFileSync(path.join(source, file)).equals(fs.readFileSync(path.join(candidate, file))),
}));
assert.ok(selected.every(row => row.author_equal && row.current_equal));
const before = manifest.inputs.map(row => ({ file: row.file, bytes: fs.readFileSync(path.join(candidate, row.file)),
  mtime: fs.statSync(path.join(candidate, row.file), { bigint: true }).mtimeNs }));
const runtime = path.join(out, 'runtime');
for (const dir of ['home', 'tmp', 'scenes']) fs.mkdirSync(path.join(runtime, dir), { recursive: true });
const command = [process.execPath, '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=60000',
  '--test-name-pattern=actual SDK preparation/load owner (custom-entry|project-refresh)$',
  'tests/nonfrontend-conformance/W6-native-owner.spec.mjs'];
const env = { PATH: process.env.PATH, HOME: path.join(runtime, 'home'), TMPDIR: path.join(runtime, 'tmp'),
  W6_OWNER_ARTIFACT: path.join(runtime, 'scenes'), PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test', TSX_DISABLE_CACHE: '1' };
save(path.join(out, 'candidate.json'), { author, candidate, selected, files: before.length, command, env,
  dependency_boundary: manifest.dependencies, source_boundary: 'Exact author successor clone;13 declared overlays current-equal,remaining inherited sources are author provenance,not all-current closure.', whole_clause_pass: false });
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
const drift = before.filter(row => !row.bytes.equals(fs.readFileSync(path.join(candidate, row.file)))
  || row.mtime !== fs.statSync(path.join(candidate, row.file), { bigint: true }).mtimeNs).map(row => row.file);
const author_changed = preserved.filter(row => !row.bytes.equals(fs.readFileSync(row.file))
  || row.mtime !== fs.statSync(row.file, { bigint: true }).mtimeNs).map(row => row.file);
const observations = ['custom-entry', 'project-refresh'].map(mode => ({ mode,
  value: JSON.parse(fs.readFileSync(path.join(runtime, 'scenes', mode, 'observations.json'))) }));
const receipt = { run_id: 'W5-W6-ENTRY-GATES-INDEPENDENT-20261026', command, cwd: candidate, started_at,
  finished_at: new Date().toISOString(), ...result, timeout, natural_exit: !timeout && result.signal === null,
  counts, selected, files: before.length, drift, author_changed, observations,
  candidate: path.join(out, 'candidate.json'), artifact: path.join(out, 'test.log'), receipt: path.join(out, 'receipt.json'),
  author_controls_not_repeated: 8, production_edits: [], whole_clause_pass: false, parent_acceptance: 0,
  windows: 'USER_EXCLUDED_NOT_TESTED' };
save(path.join(out, 'receipt.json'), receipt);
console.log(JSON.stringify(receipt, null, 2));
process.exitCode = result.exit_code !== 0 || timeout || counts.pass !== 2 || counts.fail || drift.length || author_changed.length ? 1 : 0;
