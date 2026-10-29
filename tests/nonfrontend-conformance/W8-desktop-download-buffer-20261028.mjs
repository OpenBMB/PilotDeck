import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-download-buffer-20261028-r1';
const lock = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/w6-unified-runner.lock';
assert(!fs.existsSync(root));
const disk = fs.statfsSync(path.dirname(root)); assert(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const fd = fs.openSync(lock, 'wx', 0o600);
fs.writeFileSync(fd, JSON.stringify({owner: 'W8-desktop-download-buffer', pid: process.pid}));
const require = createRequire(path.join(repo, 'apps/desktop/package.json'));
const ts = createRequire(path.join(repo, 'package.json'))('typescript');
let timer, timedOut = false, result;
try {
  fs.mkdirSync(path.join(root, 'dist'), {recursive: true});
  const files = ['apps/desktop/src/updateDownload.ts', 'apps/desktop/src/catchLogging.ts', 'apps/desktop/package.json',
    'tests/nonfrontend-conformance/W8-desktop-download-buffer-20261028.cjs',
    'tests/nonfrontend-conformance/W8-desktop-download-buffer-20261028.mjs'];
  const inputs = files.map(file => {
    const snapshot = path.join(root, 'inputs', file), bytes = fs.readFileSync(path.join(repo, file));
    fs.mkdirSync(path.dirname(snapshot), {recursive: true}); fs.writeFileSync(snapshot, bytes);
    return {file, snapshot, text: bytes.toString()};
  });
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({files: inputs,
    dependencies: path.join(repo, 'apps/desktop/node_modules'),
    limit: 'Private transpile of selected original source closure; existing dependencies read-only, not recursively frozen. No shared build/dist writes.'}, null, 2));
  for (const row of inputs.filter(row => row.file.endsWith('.ts'))) {
    fs.writeFileSync(path.join(root, 'dist', path.basename(row.file).replace(/\.ts$/, '.js')),
      ts.transpileModule(row.text, {compilerOptions: {target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS, esModuleInterop: true}}).outputText);
  }
  fs.copyFileSync(path.join(root, 'inputs/tests/nonfrontend-conformance/W8-desktop-download-buffer-20261028.cjs'), path.join(root, 'main.cjs'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({name: 'w8-desktop-download-buffer', version: '1.0.0', main: 'main.cjs'}));
  fs.symlinkSync(path.join(repo, 'apps/desktop/node_modules'), path.join(root, 'node_modules'));
  const executable = require('electron'), env = {...process.env, W8_ELECTRON_ROOT: root};
  delete env.NODE_OPTIONS; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(executable, [root], {env, stdio: ['ignore', 'pipe', 'pipe']});
  for (const [stream, file] of [[child.stdout, 'stdout.log'], [child.stderr, 'stderr.log']]) {
    fs.writeFileSync(path.join(root, file), '');
    stream.on('data', bytes => fs.appendFileSync(path.join(root, file), bytes));
  }
  timer = setTimeout(() => {timedOut = true; child.kill('SIGKILL');}, 30000);
  result = await new Promise(resolve => {
    child.once('error', error => resolve({error: error.message}));
    child.once('close', (code, signal) => resolve({code, signal}));
  });
  clearTimeout(timer); assert.deepEqual(result, {code: 0, signal: null}); assert.equal(timedOut, false);
  const observation = JSON.parse(fs.readFileSync(path.join(root, 'observation.json')));
  assert.equal(observation.failure, null);
  assert.deepEqual(observation.timeline.map(row => row.type), ['listening', 'paused-buffer-held',
    'resumed-same-request-complete', 'cancel-releases-buffer-and-peer', 'same-executor-reused', 'complete']);
  const port = Number(new URL(observation.timeline[0].origin).port), probe = net.createServer();
  await new Promise((resolve, reject) => {probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve);});
  await new Promise(resolve => probe.close(resolve));
  const sourceStillEqual = inputs.every(row => fs.readFileSync(path.join(repo, row.file), 'utf8') === row.text);
  assert(sourceStillEqual);
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify({result, timedOut, failure: null, executable,
    argv: [root], sourceStillEqual, portRebound: true, assertions: {pass: 1, fail: 0}}, null, 2));
  console.log(JSON.stringify({result, timedOut, portRebound: true, observation}));
} catch (error) {
  if (fs.existsSync(root)) fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify({result, timedOut, failure: error.stack}, null, 2));
  throw error;
} finally {clearTimeout(timer); fs.closeSync(fd); fs.unlinkSync(lock);}
