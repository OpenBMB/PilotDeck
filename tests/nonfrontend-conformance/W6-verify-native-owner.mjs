import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = process.argv[2];
const input = JSON.parse(fs.readFileSync(path.join(root, 'inputs.json')));
const checks = [
  { name: 'types', argv: ['tests/nonfrontend-conformance/W6-plugin-deletion-types.mjs'] },
  { name: 'native-controls', argv: ['--import', 'tsx', '--test', '--test-concurrency=1', '--test-timeout=300000',
    'tests/nonfrontend-conformance/W8-native-delete-split.spec.mjs'] },
];
for (const check of checks) {
  const receipt = path.join(root, `${check.name}.json`);
  if (fs.existsSync(receipt)) throw Error('Existing check evidence must be preserved');
  const scenes = path.join(root, 'native-controls');
  if (check.name === 'native-controls') fs.mkdirSync(scenes);
  const env = { ...input.env, W8_NATIVE_ARTIFACT: scenes };
  const startedAt = new Date().toISOString();
  const child = spawn(input.executable, check.argv, { cwd: input.candidate, env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.pipe(fs.createWriteStream(path.join(root, `${check.name}.stdout.log`))); child.stdout.pipe(process.stdout);
  child.stderr.pipe(fs.createWriteStream(path.join(root, `${check.name}.stderr.log`))); child.stderr.pipe(process.stderr);
  const result = await new Promise(resolve => child.once('exit', (exit, signal) => resolve({ exit, signal })));
  fs.writeFileSync(receipt, JSON.stringify({ ...result, executable: input.executable, argv: check.argv,
    cwd: input.candidate, env, startedAt, endedAt: new Date().toISOString() }, null, 2));
  if (result.exit !== 0 || result.signal) { process.exitCode = 1; break; }
}
