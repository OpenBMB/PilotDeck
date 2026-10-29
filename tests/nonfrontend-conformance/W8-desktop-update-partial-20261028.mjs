import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import net from 'node:net';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W8/remediation/desktop-update-partial-20261028-r1';
const lock = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation/w6-unified-runner.lock';
assert(!fs.existsSync(root));
const disk = fs.statfsSync(path.dirname(root)); assert(disk.bavail * disk.bsize >= 10 * 1024 ** 3);
const fd = fs.openSync(lock, 'wx', 0o600);
fs.writeFileSync(fd, JSON.stringify({owner: 'W8-desktop-update-partial', pid: process.pid}));
const require = createRequire(path.join(repo, 'apps/desktop/package.json'));
const ts = createRequire(path.join(repo, 'package.json'))('typescript');
let child, timer, timedOut = false, failure = null, result;
try {
  fs.mkdirSync(path.join(root, 'dist'), {recursive: true});
  const files = ['apps/desktop/src/updateNetwork.ts', 'apps/desktop/package.json',
    'tests/nonfrontend-conformance/W8-desktop-update-partial-20261028.cjs',
    'tests/nonfrontend-conformance/W8-desktop-update-partial-20261028.mjs'];
  const inputs = files.map(file => {
    const target = path.join(root, 'inputs', file), bytes = fs.readFileSync(path.join(repo, file));
    fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, bytes);
    return {file, snapshot: target, text: bytes.toString()};
  });
  fs.writeFileSync(path.join(root, 'inputs.json'), JSON.stringify({files: inputs,
    dependencies: path.join(repo, 'apps/desktop/node_modules'),
    limit: 'Selected source transpiled privately before execution; no production build/dist edits. Existing external dependencies are read-only and not recursively frozen.'}, null, 2));
  const source = inputs.find(row => row.file.endsWith('updateNetwork.ts')).text;
  fs.writeFileSync(path.join(root, 'dist/updateNetwork.js'), ts.transpileModule(source, {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  }}).outputText);
  fs.copyFileSync(path.join(root, 'inputs/tests/nonfrontend-conformance/W8-desktop-update-partial-20261028.cjs'), path.join(root, 'main.cjs'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({name: 'w8-desktop-update-partial', version: '1.0.0', main: 'main.cjs'}));
  fs.symlinkSync(path.join(repo, 'apps/desktop/node_modules'), path.join(root, 'node_modules'));
  const executable = require('electron'), env = {...process.env, W8_ELECTRON_ROOT: root};
  delete env.NODE_OPTIONS; delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(executable, [root], {env, stdio: ['ignore', 'pipe', 'pipe']});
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
  assert.deepEqual(observation.timeline.map(row => row.type), ['listening', 'partial-body-held', 'partial-body-rejected',
    'subsequent-complete-response', 'active-body-aborted-peer-closed', 'preaborted-no-request', 'complete']);
  const port = Number(new URL(observation.timeline[0].origin).port);
  const probe = net.createServer();
  await new Promise((resolve, reject) => {probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve);});
  await new Promise(resolve => probe.close(resolve));
  const sourceStillEqual = inputs.every(row => fs.readFileSync(path.join(repo, row.file)).toString() === row.text);
  assert(sourceStillEqual);
  fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify({result, timedOut, failure,
    executable, argv: [root], sourceStillEqual, portRebound: true,
    assertions: {pass: 1, fail: 0}, observation: path.join(root, 'observation.json')}, null, 2));
  console.log(JSON.stringify({result, timedOut, portRebound: true, observation}));
} catch (error) {
  failure = error.stack;
  if (fs.existsSync(root)) fs.writeFileSync(path.join(root, 'receipt.json'), JSON.stringify({result, timedOut, failure}, null, 2));
  throw error;
} finally {clearTimeout(timer); fs.closeSync(fd); fs.unlinkSync(lock);}
