import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const checkout = '/Users/a1/.codex/worktrees/standalone-alpha1-claen-1009/PilotDeck';
const artifacts = '/Users/a1/.codex/artifacts/pilotdeck-nonfrontend-20261022';
const w7 = join(artifacts, 'W7/remediation');
const payload = join(w7, 'env-authorization/payload');
const previous = join(w7, 'checkpoint-1434');
const text = path => readFileSync(path, 'utf8');
const comparisons = [];
const equal = (left, right, label) => {
  assert.ok(readFileSync(left).equals(readFileSync(right)), label);
  comparisons.push(label);
};
for (const variant of ['before', 'after']) {
  for (const file of ['session/projection/checkpoint/JsonFileSessionProjectionCheckpointStore.js',
    'session/projection/checkpoint/SessionProjectionCheckpointStore.js', 'session/diagnostics/catchLog.js']) {
    equal(join(payload, variant, 'dist/src', file), join(previous, variant, 'dist/src', file), `${variant}/${file}`);
  }
  const storage = text(join(previous, variant, 'dist/src/session/storage/ProjectSessionStorage.js'));
  const start = storage.indexOf('export function sanitizeSessionIdForPath(');
  const end = storage.indexOf('/** Reads through', start);
  assert.ok(start >= 0 && end > start);
  assert.equal(text(join(payload, variant, 'dist/src/session/storage/ProjectSessionStorage.js')), storage.slice(start, end));
  comparisons.push(`${variant}/original sanitizer extraction`);
}
equal(join(payload, 'W7-checkpoint-independent.spec.mjs'), join(previous, 'W7-checkpoint-independent.spec.mjs'), 'unchanged checkpoint assertions');
const original = text(join(artifacts, 'W6/remediation/a2a-continuation-original568.log'));
assert.equal(text(join(payload, 'original-schedule.log')), original.split('\n').find(line => line.includes('SessionProjectionCheckpointBinding.schedule')) + '\n');
comparisons.push('original W6 schedule identity');
for (const file of ['fixtures/build-module-runtime/server.mjs', 'install.sh', 'install.ps1',
  'tests/nonfrontend-conformance/W7-support-regressions.spec.mjs']) {
  equal(join(payload, 'support', file), join(checkout, file), `current support/${file}`);
}
const logroot = join(w7, 'env-authorization/linux-output-final');
for (const [name, pass, fail, exit] of [['checkpoint-before', 1, 0, 0], ['checkpoint-before-pid12345', 0, 1, 1],
  ['checkpoint-after', 5, 0, 0], ['support-linux', 4, 0, 0]]) {
  const log = text(join(logroot, name + '.log'));
  assert.match(log, new RegExp(`^# pass ${pass}$`, 'm'));
  assert.match(log, new RegExp(`^# fail ${fail}$`, 'm'));
  assert.equal(text(join(logroot, name + '.exit')).trim(), String(exit));
}
assert.match(text(join(logroot, 'checkpoint-before-pid12345.log')), /ENAMETOOLONG/);
assert.match(text(join(w7, 'env-authorization/W7-five-digit-pid.mjs')), /value: 12345/);
const provider = join(w7, 'provider-completion-1534');
const runner = text(join(provider, 'W7-provider-completion.mjs'));
assert.match(runner, /Array\.isArray\(result\.content\)/);
assert.match(runner, /assert\.equal\(sends \+ fixtureCalls, 0\)/);
assert.match(runner, /requestMaxRetries: 0, streamMaxRetries: 0/);
for (const [name, offline] of [['offline-result', true], ['real-result', false]]) {
  const result = JSON.parse(text(join(provider, name + '.log')));
  assert.equal(result.offline, offline); assert.equal(result.sends, offline ? 0 : 1);
  assert.equal(result.fixtureCalls, offline ? 1 : 0); assert.equal(result.httpStatus, 200);
  assert.equal(result.completeReturned, true); assert.equal(result.nonemptyDecodedText, true);
  assert.equal(result.contentField, 'content'); assert.equal(result.retries, 0);
  assert.equal(result.credentialsPersisted, false); assert.equal(result.rawResponsePersisted, false);
}
console.log(JSON.stringify({ reviewer: 'W6', kind: 'READ_ONLY_ORIGINAL_EVIDENCE_REVIEW',
  comparisons, count: comparisons.length, new_provider_sends: 0, new_linux_runs: 0,
  author_linux: { checkpoint: '5/5', support: '4/4', old_short_pid: '1/1', old_controlled_pid: '0/1' },
  provider_original_receipt: 'one HTTP200 native completion, canonical nonempty content',
  whole_clause_pass: false, windows: 'USER_EXCLUDED_NOT_TESTED' }));
