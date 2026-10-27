import { spawn } from 'node:child_process';
import { mkdir, appendFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W7';
await mkdir(artifacts, { recursive: true });
const command = ['--test', '--test-concurrency=1', 'tests/nonfrontend-conformance/W7-support-regressions.spec.mjs'];
const startedAt = new Date().toISOString();
const child = spawn(process.execPath, command, {
  cwd: root, env: { PATH: process.env.PATH, W7_ARTIFACT_ROOT: artifacts }, stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', chunk => { output += chunk; });
child.stderr.on('data', chunk => { output += chunk; });
const result = await new Promise((done, reject) => {
  child.once('error', reject);
  child.once('close', (exit, signal) => done({ exit, signal }));
});
const log = join(artifacts, 'support-regressions.log');
await writeFile(log, output);
await appendFile(join(root, 'docs/plan/nonfrontend-conformance/W7/runs.jsonl'), JSON.stringify({
  id: 'W7-support-regressions-01', candidate: 'e30d6bd77340af4a4d5dabc92392d879ecaf1ece',
  startedAt, finishedAt: new Date().toISOString(), cwd: root,
  command: [process.execPath, ...command], ...result, log,
  profile: 'Node22 macOS arm64; worker=1; dynamic port; isolated artifacts; wrapper extracted without executing installer; fixture subprocess only',
  acceptance: result.exit === 0 ? 'Named checks passed only' : 'FAIL preserved; inspect log and findings',
}) + '\n');
process.stdout.write(output);
process.exitCode = result.exit;
