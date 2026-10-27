import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = process.argv[2];
const input = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const checks = [
  { name: 'cleanup-original-retry', argv: ['--import', 'tsx', '--test', '--test-concurrency=1',
    'tests/nonfrontend-conformance/W8-c5-cleanup-retention.spec.ts'], env: { W8_NATIVE_ARTIFACT: path.join(root, 'cleanup-original-retry') } },
  { name: 'cleanup-successor', argv: ['--import', 'tsx', '--test', '--test-concurrency=1',
    'tests/nonfrontend-conformance/W5-plugin-cleanup-retention-20261026.spec.ts'], env: { W5_ARTIFACT_ROOT: path.join(root, 'cleanup-successor') } },
  { name: 'c4-runtime-port', argv: ['--import', 'tsx', '--test', '--test-concurrency=1',
    'tests/nonfrontend-conformance/W5-plugin-runtime-authority-bypass-20261026.spec.ts',
    'tests/nonfrontend-conformance/W5-plugin-runtime-authority-repaired-20261026.spec.ts'], env: { W5_ARTIFACT_ROOT: path.join(root, 'c4-runtime-port') } },
  { name: 'discovery-web', argv: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=120000',
    'tests/nonfrontend-conformance/W8-discovery-owner-web-20261026.spec.ts'], env: {
    W8_DISCOVERY_ARTIFACT: path.join(root, 'discovery-web'), HOME: path.join(root, 'discovery-web/home'),
    PILOT_HOME: path.join(root, 'discovery-web/pilot-home'),
  } },
];
for (const check of checks) {
  const receipt = path.join(root, `${check.name}.json`);
  if (fs.existsSync(receipt)) throw Error('Existing evidence must be preserved');
  fs.mkdirSync(path.join(root, check.name));
  const env = { ...input.env, ...check.env };
  fs.mkdirSync(env.HOME, { recursive: true });
  if (env.PILOT_HOME) fs.mkdirSync(env.PILOT_HOME, { recursive: true });
  const startedAt = new Date().toISOString();
  const child = spawn(input.executable, check.argv, { cwd: input.candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(fs.createWriteStream(path.join(root, `${check.name}.stdout.log`))); child.stdout.pipe(process.stdout);
  child.stderr.pipe(fs.createWriteStream(path.join(root, `${check.name}.stderr.log`))); child.stderr.pipe(process.stderr);
  const result = await new Promise(resolve => child.once('exit', (exit, signal) => resolve({ exit, signal })));
  const drift = input.inputs.filter(row => !fs.readFileSync(row.original).equals(fs.readFileSync(row.copy))).map(row => row.file);
  fs.writeFileSync(receipt, JSON.stringify({ ...result, executable: input.executable, argv: check.argv, env, cwd: input.candidate,
    startedAt, endedAt: new Date().toISOString(), drift }, null, 2));
  if (result.exit !== 0 || result.signal || drift.length) { process.exitCode = 1; break; }
}
