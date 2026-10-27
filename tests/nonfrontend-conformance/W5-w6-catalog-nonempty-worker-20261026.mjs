import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const target = path.join(process.env.W6_OWNER_SCENE, 'pilot-home/plugins/demo');
const originalWrite = fs.writeFileSync;
let seedCount = 0;
fs.writeFileSync = function(file, ...args) {
  const result = originalWrite.call(this, file, ...args);
  if (String(file) === path.join(target, 'plugin.json')) {
    seedCount++;
    fs.mkdirSync(path.join(target, 'commands'), { recursive: true });
    originalWrite(path.join(target, 'commands/original.md'), '---\ndescription: Original retained catalog command\n---\nORIGINAL_RETAINED_CATALOG');
    fs.writeFileSync = originalWrite;
  }
  return result;
};
const originalSend = process.send.bind(process);
process.send = function(value, ...args) {
  if (value?.event === 'verified') {
    assert.equal(seedCount, 1);
    const catalogs = value.before.stillBoundScopes.filter(scope => scope.kind === 'catalog');
    assert.equal(catalogs.length, 1);
    assert.deepEqual(catalogs[0].contributions.commands, ['demo:original']);
    assert.equal(catalogs[0].readiness, 'active');
    assert.equal(catalogs[0].replacementBoundary, 'next-catalog-request');
    assert.ok(Number.isSafeInteger(catalogs[0].pluginRevision));
    value.w5_nonempty_exact_command_assertion = true;
  }
  return originalSend(value, ...args);
};
try { await import('./W6-native-owner-worker.mjs'); }
finally { fs.writeFileSync = originalWrite; }
