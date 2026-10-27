import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

assert.ok(process.env.W6_ARTIFACT_ROOT);
const id = process.env.W6_LINUX_ID;
assert.match(id ?? '', /^[A-Za-z0-9_-]+$/);
const root = mkdtempSync(join(process.env.W6_ARTIFACT_ROOT, `linux-process-${id}-`));
const remote = `/data2/liyishan/pilotdeck-nonfrontend-20261022/W6/process-${id}`;
const files = ['ui/server/utils/processTree.js', 'ui/server/utils/processScope.cjs',
  'ui/server/utils/processGuardian.cjs', 'ui/server/utils/processIdentity.cjs',
  'ui/server/utils/catchLog.js', 'ui/server/utils/catchLog.cjs',
  'tests/nonfrontend-conformance/W6-remediation-linux-process.spec.mjs'];
const tar = join(root, 'candidate.tar');
const archive = spawnSync('tar', ['-cf', tar, ...files]);
assert.equal(archive.status, 0);
const ssh = (command, input) => spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', 'jinan40', command],
  { input, encoding: input ? undefined : 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
const admit = ssh(`mkdir -p /data2/liyishan/pilotdeck-nonfrontend-20261022/W6 && mkdir ${remote}`);
assert.equal(admit.status, 0);
const unpack = ssh(`tar -xf - -C ${remote}`, readFileSync(tar));
assert.equal(unpack.status, 0);
const observed = [];
for (const file of files) {
  const bytes = ssh(`cat ${remote}/${file}`);
  assert.equal(bytes.status, 0);
  assert.equal(bytes.stdout, readFileSync(file, 'utf8'));
  observed.push({ file, remoteBytesEqual: true });
}
writeFileSync(join(root, 'source-correspondence.json'), JSON.stringify({ remote, observed }, null, 2));
const result = ssh(`docker run --rm --name w6-process-${id} --network none --read-only --tmpfs /tmp:rw,size=128m --mount type=bind,src=${remote},dst=/w6,readonly --workdir /w6 --entrypoint node lantay-pilotdeck:wcb-openbmb-main-0d477d1-sync --test --test-timeout=15000 tests/nonfrontend-conformance/W6-remediation-linux-process.spec.mjs`);
writeFileSync(join(root, 'linux.log'), (result.stdout ?? '') + (result.stderr ?? ''));
process.stdout.write(result.stdout ?? ''); process.stderr.write(result.stderr ?? '');
assert.equal(result.error, undefined); assert.equal(result.signal, null);
console.log(JSON.stringify({ remote, sourceFiles: files.length, sourceCorrespondence: true,
  container: `w6-process-${id}`, exit: result.status, log: join(root, 'linux.log'), windows: 'user-excluded; not tested' }));
assert.equal(result.status, 0);
