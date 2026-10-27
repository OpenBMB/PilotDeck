import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022/W6/remediation';
const report = path.resolve('docs/plan/nonfrontend-conformance/W6/remediation/disk-cleanup-20261026.json');
const relative = [
  'tsx-501',
  'channel-native-session-20261024-registered/runtime/tsx-501',
  'channel-native-session-20261024/runtime/tsx-501',
  'w5-review-sdk-lsp-20261023/tmp/tsx-501',
  'channel-native-session-20261024-json/runtime/tsx-501',
  'channel-native-session-20261024-sidecar/runtime/tsx-501',
  'telemetry-native-session-20261024/runtime/tsx-501',
  'startup-original-permission-20261024/runtime/tsx-501',
  ...[938, 939, 940, 941, 942].map(id => `sdk-public-installed-${id}/.owned-tmp/node-compile-cache`),
  'w5-review-sdk-lsp-20261023/tmp/node-compile-cache',
  'sdk-installed-native-chain-20261025/tmp/node-compile-cache',
  'sdk-original-timeout-successor-20261025/tmp/node-compile-cache',
];
const capacity = () => { const s = fs.statfsSync(root); const bytes = Number(s.bavail) * Number(s.bsize); return { bytes, GiB: bytes / 1024 ** 3 }; };
const paths = relative.map(file => path.join(root, file));
const protectedReferences = [];
const symlinks = [];
const metadataNames = /(?:inputs|manifest|candidate|receipt|sources|handoff|result|verification|correspondence).*\.json$|\.jsonl$/;
const skip = new Set(['node_modules', '.git', 'PilotDeck', 'candidate', 'snapshot', 'src', 'tests', 'ui', 'packages', 'dist', 'assets', 'scripts', 'skills', 'products']);
function scan(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      const target = path.resolve(directory, fs.readlinkSync(file));
      if (paths.some(p => target === p || target.startsWith(p + '/'))) symlinks.push({ file, target });
    } else if (entry.isDirectory()) {
      if (!skip.has(entry.name) && !/^repair\d+$/.test(entry.name)) scan(file);
    } else if (entry.isFile() && metadataNames.test(entry.name)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const p of paths) if (text.includes(p)) protectedReferences.push({ file, target: p });
    }
  }
}
scan('/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022');
const processes = spawnSync('ps', ['-axo', 'pid,command'], { encoding: 'utf8' }).stdout.split('\n');
const activeRunners = processes.filter(line => /\bnode\b/.test(line) && /--test|W[1-8]-.*(?:runner|integration|producer|review)/.test(line) && !line.includes('W6-clean-private-caches'));
assert.deepEqual(activeRunners, []);
const candidates = paths.map(directory => {
  const kind = path.basename(directory) === 'tsx-501' ? 'tsx-transform-cache' : 'node-compile-cache';
  assert.ok(fs.lstatSync(directory).isDirectory());
  let files = 0, bytes = 0, allocatedBytes = 0;
  function inspect(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name), stat = fs.lstatSync(file);
      assert.equal(stat.isSymbolicLink(), false);
      if (entry.isDirectory()) { assert.equal(kind, 'node-compile-cache'); assert.match(entry.name, /^v22\.23\.3-arm64-/); inspect(file); }
      else {
        assert.ok(stat.isFile()); assert.equal(stat.nlink, 1); files++; bytes += stat.size; allocatedBytes += stat.blocks * 512;
        if (kind === 'tsx-transform-cache') {
          const value = JSON.parse(fs.readFileSync(file, 'utf8'));
          assert.equal(typeof value.code, 'string'); assert.ok(Object.hasOwn(value, 'map'));
          assert.ok(Object.keys(value).every(key => ['code', 'warnings', 'map'].includes(key)));
        } else assert.match(entry.name, /^[a-f0-9]{8}$/);
      }
    }
  }
  inspect(directory);
  const opened = spawnSync('lsof', ['+D', directory], { encoding: 'utf8' });
  assert.equal(opened.status, 1, opened.stdout + opened.stderr); assert.equal(opened.stdout, '');
  return { path: directory, kind, files, bytes, allocatedBytes,
    references: protectedReferences.filter(row => row.target === directory),
    symlinks: symlinks.filter(row => row.target === directory || row.target.startsWith(directory + '/')) };
});
assert.ok(candidates.every(row => !row.references.length && !row.symlinks.length));
assert.equal(fs.existsSync(report), false);
const before = capacity();
const receipt = { before, after: null, candidates, activeRunners, action: 'AUDITED_NOT_DELETED',
  preserved: ['all frozen candidates and source snapshots', 'all formal reports/logs/receipts and failure evidence', 'all dependencies, shared builds and user changes', 'all noncache runtime/tmp contents', 'all other waves and remote resources'],
  oldRegenerableInventory: { listed: 263, currentlyPresent: 0 },
  goalMutated: false, crossChatMessageSent: false };
fs.writeFileSync(report, JSON.stringify(receipt, null, 2));
if (process.argv.includes('--delete')) {
  for (const row of candidates) { fs.rmSync(row.path, { recursive: true }); row.deleted = !fs.existsSync(row.path); }
  receipt.after = capacity(); receipt.action = 'DELETED_VERIFIED_PRIVATE_COMPILER_CACHES';
  receipt.availableDeltaBytes = receipt.after.bytes - receipt.before.bytes;
  receipt.removedAllocatedBytes = candidates.reduce((n, row) => n + row.allocatedBytes, 0);
  receipt.gate10GiBRestored = receipt.after.GiB >= 10;
  fs.writeFileSync(report, JSON.stringify(receipt, null, 2));
}
console.log(JSON.stringify({ report, action: receipt.action, paths: candidates.length, before, after: receipt.after,
  removedAllocatedBytes: receipt.removedAllocatedBytes, availableDeltaBytes: receipt.availableDeltaBytes,
  gate10GiBRestored: receipt.gate10GiBRestored }));
