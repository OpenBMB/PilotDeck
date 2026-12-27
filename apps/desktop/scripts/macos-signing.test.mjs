import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { accessSync, constants, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { timezoneSignIgnore } from './macos-signing/timezones.cjs';

test('only packaged TZif resources are left to the app resource seal', t => {
  const root = mkdtempSync(join(tmpdir(), 'pilotdeck-mac-sign-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const resources = join(root, 'Sample.app/Contents/Resources');
  assert.equal(timezoneSignIgnore(resources), undefined);
  const zones = 'python-runtime/python/lib/python3.12/site-packages/tzdata/zoneinfo';
  for (const name of ['Africa', 'Etc']) mkdirSync(join(resources, zones, name), { recursive: true });
  writeFileSync(join(resources, zones, 'Africa/Blantyre'), 'TZif2');
  writeFileSync(join(resources, zones, 'Etc/GMT+1'), 'TZif3');
  writeFileSync(join(resources, zones, 'Africa/Helper'), Buffer.from('cffaedfe', 'hex'));
  const pattern = new RegExp(timezoneSignIgnore(resources));
  const path = '/Sample.app/Contents/Resources/' + zones;
  for (const name of ['Africa/Blantyre', 'Etc/GMT+1']) assert.match(path + '/' + name, pattern);
  for (const name of ['Africa/Blantyre.so', 'Africa/Helper', 'Etc/GMT1', 'Etc/GMT+2']) assert.doesNotMatch(path + '/' + name, pattern);
  assert.doesNotMatch('/Sample.app/Contents/MacOS/Africa/Blantyre', pattern);
});

test('signing retries only missing timestamps and preserves the failure status and arguments', {
  skip: process.platform === 'win32',
}, () => {
  const wrapper = fileURLToPath(new URL('./macos-signing/codesign', import.meta.url));
  accessSync(wrapper, constants.X_OK);
  const attempt = mode => spawnSync('/bin/bash', ['-c', `
    source "$1"
    mode=$2
    calls=0
    sleep() { ((calls++)) || true; }
    mock() {
      [[ $# == 4 && "$1" == --sign && "$2" == "Test Identity" && "$3" == --timestamp && "$4" == "Test File" ]] || exit 91
      echo "called"
      if [[ "$mode" == identity ]]; then echo "unknown identity" >&2; return 17; fi
      if [[ "$mode" == recover && "$calls" == 1 ]]; then return 0; fi
      echo "Test File: A timestamp was expected but was not found." >&2
      return 42
    }
    sign_with_timestamp mock --sign "Test Identity" --timestamp "Test File"
  `, 'test', wrapper, mode], { encoding: 'utf8' });
  for (const [mode, count, status] of [['recover', 2, 0], ['permanent', 3, 42], ['identity', 1, 17]]) {
    const result = attempt(mode);
    assert.equal(result.status, status, result.stderr);
    assert.equal(result.stdout, 'called\n'.repeat(count));
  }
});
