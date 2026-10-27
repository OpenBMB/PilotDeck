import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const storage = '/Users/a1/Desktop/claw/openbmb/PilotDeck/.git/lfs';
const report = path.resolve('docs/plan/nonfrontend-conformance/W6/remediation/lfs-partial-cleanup-20261026.json');
const verified = JSON.parse(fs.readFileSync('docs/plan/nonfrontend-conformance/W6/remediation/lfs-partial-remote-check-20261026.json'));
assert.equal(verified.httpStatus, 200);
assert.ok(verified.objects.every(row => row.remoteAvailable));
assert.equal(fs.existsSync(report), false);
const running = spawnSync('pgrep', ['-alf', 'git-lfs'], { encoding: 'utf8' });
assert.equal(running.status, 1, running.stdout);
const partialRoot = path.join(storage, 'incomplete');
const rows = fs.readdirSync(partialRoot).map(name => {
  assert.match(name, /^[a-f0-9]{64}[0-9]+$/);
  const oid = name.slice(0, 64), partial = path.join(partialRoot, name);
  const complete = path.join(storage, 'objects', oid.slice(0, 2), oid.slice(2, 4), oid);
  const stat = fs.lstatSync(partial), original = fs.statSync(complete);
  assert.ok(stat.isFile() && stat.nlink === 1);
  assert.ok(original.isFile() && original.size > stat.size);
  assert.ok(verified.objects.some(row => row.oid === oid && row.size === original.size && row.remoteAvailable));
  const data = fs.readFileSync(partial), fd = fs.openSync(complete, 'r'), prefix = Buffer.alloc(data.length);
  try { assert.equal(fs.readSync(fd, prefix, 0, prefix.length, 0), prefix.length); } finally { fs.closeSync(fd); }
  assert.ok(data.equals(prefix), 'Partial must equal the retained complete object prefix');
  const open = spawnSync('lsof', [partial], { encoding: 'utf8' });
  assert.equal(open.status, 1, open.stdout + open.stderr);
  return { partial, complete, bytes: stat.size, allocatedBytes: stat.blocks * 512,
    completeBytes: original.size, completeMtimeMs: original.mtimeMs, remoteAvailable: true, prefixEquals: true };
});
const capacity = () => { const s = fs.statfsSync(storage); const bytes = Number(s.bavail) * Number(s.bsize); return { bytes, GiB: bytes / 1024 ** 3 }; };
const before = capacity();
const receipt = { before, rows, action: 'AUDITED_NOT_DELETED', sharedAcrossWorktrees: true,
  completeObjectsPruned: false, goalMutated: false, crossChatMessageSent: false };
fs.writeFileSync(report, JSON.stringify(receipt, null, 2));
for (const row of rows) {
  fs.unlinkSync(row.partial);
  const retained = fs.statSync(row.complete);
  assert.equal(retained.size, row.completeBytes); assert.equal(retained.mtimeMs, row.completeMtimeMs);
  row.deleted = !fs.existsSync(row.partial);
}
receipt.action = 'DELETED_REDUNDANT_INCOMPLETE_DOWNLOADS_ONLY';
receipt.after = capacity(); receipt.availableDeltaBytes = receipt.after.bytes - before.bytes;
receipt.removedAllocatedBytes = rows.reduce((n, row) => n + row.allocatedBytes, 0);
fs.writeFileSync(report, JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({ report, before, after: receipt.after, paths: rows.length,
  removedAllocatedBytes: receipt.removedAllocatedBytes, availableDeltaBytes: receipt.availableDeltaBytes }));
