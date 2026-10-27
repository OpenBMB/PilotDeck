import { spawn } from 'node:child_process';
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W7';
await mkdir(artifacts, { recursive: true });
const checks = [
  { id: 'W7-compact-01', bin: process.execPath, args: ['--test', '--test-concurrency=1', '--test-timeout=30000', 'tools/agent-loop-parity/compact-snapshot.test.mjs'] },
  { id: 'W7-trace-01', bin: 'python3', args: ['-B', 'tools/agent-loop-parity/test_trace.py', '-v'] },
];
let failed = false;
for (const check of checks) {
  const startedAt = new Date().toISOString();
  const child = spawn(check.bin, check.args, {
    cwd: root, env: { PATH: process.env.PATH, PYTHONDONTWRITEBYTECODE: '1', TMPDIR: artifacts },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const timer = setTimeout(() => child.kill('SIGKILL'), 30000);
  const result = await new Promise(done => {
    child.once('error', error => done({ exit: null, error: String(error) }));
    child.once('close', (exit, signal) => done({ exit, signal }));
  });
  clearTimeout(timer);
  failed ||= result.exit !== 0;
  const log = join(artifacts, `${check.id}.log`);
  await writeFile(log, output);
  const record = { id: check.id, candidate: 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece',
    startedAt, finishedAt: new Date().toISOString(), cwd: root, command: [check.bin, ...check.args],
    ...result, log, runtime: check.bin === process.execPath ? process.version : 'python3 (version recorded in evidence)',
    profile: 'macOS; sequential; no build/install/provider; synthetic comparator/extractor unit boundary',
    acceptance: result.exit === 0 ? 'Named unit boundary only' : 'FAIL retained' };
  await appendFile(join(root, 'docs/plan/nonfrontend-conformance/W7/runs.jsonl'), JSON.stringify(record) + '\n');
  process.stdout.write(JSON.stringify(record) + '\n' + output);
}
process.exitCode = failed ? 1 : 0;
