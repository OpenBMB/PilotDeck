import assert from 'node:assert/strict';
import { spawn } from './W5-archive-child-process-20261026.mjs';
import { mkdirSync, openSync, closeSync, readFileSync, writeFileSync, statSync } from './W5-archive-inputs-20261026.mjs';
import { join } from 'node:path';

const out = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W5/r70-successor-frozen-20261025-1715-c';
const manifest = JSON.parse(readFileSync(join(out, 'candidate.json'))), candidate = manifest.candidate;
const mode = process.argv[2];
const tests = mode === 'original' ? manifest.originalTests : mode === 'supplement' ? [manifest.extraTest] : manifest.w6Tests;
assert.ok(['original', 'supplement', 'w6'].includes(mode));
for (const dir of ['home', 'tmp', 'output']) mkdirSync(join(out, dir), { recursive: true });
const command = [process.execPath, '--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=30000', ...tests];
const logPath = join(out, mode + '.log'), receiptPath = join(out, mode + '-receipt.json');
const fd = openSync(logPath, 'wx');
const env = { ...process.env, HOME: join(out, 'home'), PILOT_HOME: join(out, 'home'), TMPDIR: join(out, 'tmp'),
  W5_ARTIFACT_ROOT: join(out, 'output'), TSX_DISABLE_CACHE: '1', PILOTDECK_TELEMETRY_ENABLED: '0', NO_COLOR: '1' };
delete env.NODE_OPTIONS;
const before = manifest.sources.map(row => ({ file: row.file, bytes: statSync(row.copy).size, mtime_ms: statSync(row.copy).mtimeMs }));
const started = new Date().toISOString(); let timedOut = false;
const child = spawn(command[0], command.slice(1), { cwd: candidate, env, stdio: ['ignore', fd, fd], detached: true });
const timeout = setTimeout(() => { timedOut = true; process.kill(-child.pid, 'SIGTERM'); }, 45000);
const result = await new Promise((done, reject) => { child.once('error', reject); child.once('close', (exit_code, signal) => done({ exit_code, signal })); });
clearTimeout(timeout); closeSync(fd);
const log = readFileSync(logPath, 'utf8');
const counts = Object.fromEntries(['tests','pass','fail','cancelled','skipped'].map(name => [name, Number(log.match(new RegExp('^# '+name+' (\\d+)$', 'm'))?.[1] ?? 0)]));
const drift = before.filter(row => statSync(join(candidate, row.file)).size !== row.bytes || statSync(join(candidate, row.file)).mtimeMs !== row.mtime_ms);
const receipt = { run_id: 'W5-R70-FROZEN-C-' + mode.toUpperCase() + '-20261025', command, cwd: candidate, started_at: started,
  finished_at: new Date().toISOString(), ...result, timedOut, natural_exit: !timedOut && result.signal === null,
  counts, artifact: logPath, receipt: receiptPath, candidate: join(out, 'candidate.json'), drift,
  force_exit: false, passing: log.split('\n').filter(line => /^ok \d+ - /.test(line)),
  failing: log.split('\n').filter(line => /^not ok \d+ - /.test(line)),
  whole_clause_pass: false, parent_acceptance: 0, windows: 'USER_EXCLUDED_NOT_TESTED' };
writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n'); console.log(JSON.stringify(receipt, null, 2));
