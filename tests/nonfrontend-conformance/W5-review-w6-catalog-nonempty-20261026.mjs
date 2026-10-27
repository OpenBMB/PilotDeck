import assert from 'node:assert/strict';
import { spawn, execFileSync } from './W5-archive-child-process-20261026.mjs';
import fs from './W5-archive-inputs-20261026.mjs';
import path from 'node:path';

const workspace = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
assert.equal(process.cwd(), workspace);
const author = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/native-owner-20261026-unified4d-final';
const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/w6-catalog-nonempty-independent-20261026';
const candidate = path.join(out, 'candidate');
const wrapper = 'tests/nonfrontend-conformance/W5-w6-catalog-nonempty-worker-20261026.mjs';
const manifest = JSON.parse(fs.readFileSync(path.join(author, 'inputs.json')));
function snapshot(file) { return { file, bytes: fs.readFileSync(file), mtime: fs.statSync(file, { bigint: true }).mtimeNs }; }
function changed(rows) { return rows.filter(row => !row.bytes.equals(fs.readFileSync(row.file))
  || row.mtime !== fs.statSync(row.file, { bigint: true }).mtimeNs).map(row => row.file); }
assert.ok(fs.statfsSync(workspace).bavail * fs.statfsSync(workspace).bsize >= 10 * 1024 ** 3);
assert.equal(fs.existsSync(out), false);
const preserved = [...manifest.inputs.map(row => row.copy), ...fs.readdirSync(author).map(file => path.join(author, file))
  .filter(file => fs.statSync(file).isFile())].map(snapshot);
fs.mkdirSync(out);
execFileSync('cp', ['-cR', manifest.candidate, candidate]);
assert.ok(manifest.inputs.every(row => fs.readFileSync(row.copy).equals(fs.readFileSync(path.join(candidate, row.file)))));
fs.copyFileSync(path.join(workspace, wrapper), path.join(candidate, wrapper), fs.constants.COPYFILE_EXCL);
const before = manifest.inputs.map(row => snapshot(path.join(candidate, row.file)));
const runtime = path.join(out, 'runtime');
for (const name of ['home', 'tmp', 'scene']) fs.mkdirSync(path.join(runtime, name), { recursive: true });
const env = { PATH: process.env.PATH, HOME: path.join(runtime, 'home'), TMPDIR: path.join(runtime, 'tmp'),
  W6_OWNER_SCENE: path.join(runtime, 'scene'), TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_DISABLED: '1', NODE_ENV: 'test' };
const command = [manifest.executable, '--import', 'tsx', wrapper, 'catalog'];
const boundary = { author, candidate, command, env, frozen_inputs: manifest.inputs.length, wrapper,
  changes: 'W5 bootstrap seeds exactly one native plugin command before original worker starts runtime; original W6 worker and production bytes unchanged',
  source_boundary: 'Exact historical unified4d only; excludes current C4/runtime/integration. Original catalog schedule reused with stronger nonempty name assertion.',
  dependencies: manifest.dependencies, whole_clause_pass: false };
fs.writeFileSync(path.join(out, 'candidate.json'), JSON.stringify(boundary, null, 2) + '\n', { flag: 'wx' });
const log = fs.openSync(path.join(out, 'test.log'), 'wx');
const child = spawn(command[0], command.slice(1), { cwd: candidate, env,
  stdio: ['ignore', log, log, 'ipc'], detached: true });
const messages = []; child.on('message', value => messages.push(value));
let timeout = false;
const started_at = new Date().toISOString();
const timer = setTimeout(() => { timeout = true; process.kill(-child.pid, 'SIGTERM'); }, 30000);
const result = await new Promise((resolve, reject) => { child.once('error', reject);
  child.once('close', (exit_code, signal) => resolve({ exit_code, signal })); });
clearTimeout(timer); fs.closeSync(log);
const drift = changed(before), author_changed = changed(preserved);
const verified = messages.find(value => value.event === 'verified');
const receipt = { run_id: 'W5-W6-CATALOG-NONEMPTY-INDEPENDENT-20261026', ...boundary, started_at,
  finished_at: new Date().toISOString(), ...result, timeout, natural_exit: !timeout && result.signal === null,
  observations: verified, drift, author_changed, production_edits: [], type_reruns: 0, old_matrix_reruns: 0,
  independent_acceptance: !!verified?.w5_nonempty_exact_command_assertion && result.exit_code === 0 && !timeout,
  current_combined_assembly_accepted: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
fs.writeFileSync(path.join(out, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(receipt));
assert.equal(result.exit_code, 0); assert.equal(result.signal, null); assert.equal(timeout, false);
assert.equal(verified?.w5_nonempty_exact_command_assertion, true);
assert.deepEqual(drift, []); assert.deepEqual(author_changed, []);
