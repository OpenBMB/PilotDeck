import assert from 'node:assert/strict';
import fs from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const original = join(artifacts, 'W4/remediation/R38-environment-1515');
const reviewed = join(artifacts, 'W7/remediation/catalog-1534/candidate');
const root = join(artifacts, 'W6/remediation/review-W7-catalog-1534-641');
const remote = '/data2/liyishan/pilotdeck-nonfrontend-20261022/W6/review-W7-catalog-1534-641';
const node = '/data2/liyishan/pilotdeck-linux-debug-1015/node-v22.23.1-linux-x64/bin/node';
const fixture = 'tests/session/A-phase1-read-admission.spec.ts';
const manifest = JSON.parse(fs.readFileSync(join(original, 'candidate.json')));
const substitutions = [
  ['assert.deepEqual(await listProjectSessions(options), []);', 'await assert.rejects(listProjectSessions(options), /history is invalid or unavailable/);'],
  ['assert.deepEqual(await listAllSessions({ pilotHome: root }), []);', 'await assert.rejects(listAllSessions({ pilotHome: root }), /history is invalid or unavailable/);'],
  ['assert.deepEqual(await searchSessionsByTitle({ ...options, query: "original" }), []);', 'await assert.rejects(searchSessionsByTitle({ ...options, query: "original" }), /history is invalid or unavailable/);'],
];
let expected = fs.readFileSync(join(original, 'candidate', fixture), 'utf8');
for (const [before, after] of substitutions) {
  assert.equal(expected.split(before).length, 2);
  expected = expected.replace(before, after);
}
assert.equal(fs.readFileSync(join(reviewed, fixture), 'utf8'), expected);
fs.mkdirSync(root);
const candidate = join(root, 'candidate');
fs.mkdirSync(candidate);
for (const file of manifest.files) {
  const bytes = fs.readFileSync(join(reviewed, file));
  if (file !== fixture) assert.ok(bytes.equals(fs.readFileSync(join(original, 'candidate', file))), file);
  fs.mkdirSync(join(candidate, file, '..'), { recursive: true });
  fs.copyFileSync(join(reviewed, file), join(candidate, file));
}
const tar = join(root, 'candidate.tar');
assert.equal(spawnSync('tar', ['-cf', tar, '-C', candidate, ...manifest.files]).status, 0);
const ssh = (command, input) => {
  const result = spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'jinan40', command],
    { input, timeout: 60000, maxBuffer: 32 * 1024 * 1024 });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  return result;
};
assert.equal(ssh(`mkdir -p /data2/liyishan/pilotdeck-nonfrontend-20261022/W6 && mkdir ${remote} && mkdir ${remote}/candidate ${remote}/tmp ${remote}/home`).status, 0);
assert.equal(ssh(`tar -xf - -C ${remote}/candidate`, fs.readFileSync(tar)).status, 0);
const returned = ssh(`tar -cf - -C ${remote}/candidate .`);
assert.equal(returned.status, 0);
fs.mkdirSync(join(root, 'returned'));
assert.equal(spawnSync('tar', ['-xf', '-', '-C', join(root, 'returned')], { input: returned.stdout }).status, 0);
for (const file of manifest.files) assert.ok(fs.readFileSync(join(root, 'returned', file)).equals(fs.readFileSync(join(reviewed, file))), file);
assert.equal(ssh(`ln -s /data2/liyishan/PilotDeck-OpenBMB/node_modules ${remote}/candidate/node_modules`).status, 0);
const startedAt = new Date().toISOString();
const command = `cd ${remote}/candidate && env -u NODE_OPTIONS TMPDIR=${remote}/tmp PILOT_HOME=${remote}/home TSX_DISABLE_CACHE=1 PILOTDECK_TELEMETRY_ENABLED=0 ${node} --import tsx --test --test-concurrency=1 --test-timeout=20000 ${fixture}`;
const result = ssh(command);
const log = result.stdout.toString() + result.stderr.toString();
fs.writeFileSync(join(root, 'linux.log'), log);
const evidence = { review: 'W7-CATALOG-FIXTURE-1534', original, reviewed, candidate, remote,
  originalFiles: manifest.files.length, unchangedPeerFiles: manifest.files.length - 1,
  exactAssertionSubstitutions: 3, allOtherTestBytesPreserved: true, allRemoteFilesBytesEqual: true,
  command, startedAt, finishedAt: new Date().toISOString(), exit: result.status,
  profile: 'jinan40 Linux x64; existing Node22.23.1 and dependencies read-only; isolated home/tmp; tsx cache disabled',
  originalLinuxResult: 'R38-linux-selected: 39 pass / 1 fail; retained separately',
  authorDarwinResult: 'W7 catalog-1534: 2/2; separate profile',
  sourceOrPeerEdits: false, unrelatedCasesRun: false, independentWholeClauseAcceptance: false,
  windows: 'user excluded; untested', log: join(root, 'linux.log') };
fs.writeFileSync(join(root, 'verification.json'), JSON.stringify(evidence, null, 2));
process.stdout.write(log);
console.log(JSON.stringify(evidence));
assert.equal(result.status, 0);
assert.match(log, /# tests 2\b/);
assert.match(log, /# pass 2\b/);
assert.match(log, /# fail 0\b/);
assert.match(log, /# skipped 0\b/);
const inventory = ssh(`find ${remote}/tmp ${remote}/home -mindepth 1 -print`);
assert.equal(inventory.status, 0);
assert.equal(inventory.stdout.toString(), '');
