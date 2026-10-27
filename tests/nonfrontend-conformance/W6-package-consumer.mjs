import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.env.W6_ARTIFACT_ROOT;
const snapshot = process.cwd();
const stage = join(root, 'current-protocol-package');
const packs = join(root, 'current-packs');
const consumer = join(root, 'current-consumer');
await mkdir(packs);
await mkdir(consumer);
await writeFile(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
const receipts = [];
function run(command, args, cwd) {
  const startedAt = new Date().toISOString();
  const result = spawnSync(command, args, { cwd, env: process.env, encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024 });
  const receipt = { command, args, cwd, startedAt, finishedAt: new Date().toISOString(), exit: result.status,
    signal: result.signal, error: result.error?.message, stdout: result.stdout, stderr: result.stderr };
  receipts.push(receipt);
  console.log(JSON.stringify(receipt));
  if (result.status !== 0) throw new Error('Package step failed: ' + command);
  return result.stdout;
}
try {
  run(process.execPath, ['scripts/prepare-protocol-package.mjs', snapshot, stage], snapshot);
  const sdk = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', packs], join(snapshot, 'packages/sdk')))[0];
  const protocol = JSON.parse(run('npm', ['pack', '--ignore-scripts', '--json', '--pack-destination', packs], stage))[0];
  run('npm', ['install', '--ignore-scripts', '--offline', '--no-audit', '--no-fund', '--package-lock=false',
    join(packs, sdk.filename), join(packs, protocol.filename)], consumer);
  const metadata = JSON.parse(await readFile(join(consumer, 'node_modules/@pilotdeck/protocols/package.json'), 'utf8'));
  console.log(JSON.stringify({ consumer, installed: metadata.name, version: metadata.version,
    source: snapshot, buildLimit: 'Current isolated emit; root old-test type errors retained in root-build receipt. No root build invoked.' }));
} finally {
  await writeFile(join(root, 'current-package-steps.json'), JSON.stringify(receipts, null, 2));
}
