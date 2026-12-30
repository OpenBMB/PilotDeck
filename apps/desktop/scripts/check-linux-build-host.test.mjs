import assert from 'node:assert/strict';
import test from 'node:test';
import { checkLinuxBuildHost } from './check-linux-build-host.mjs';

const bullseye = {
  platform: 'linux',
  osRelease: 'ID=debian\nVERSION_ID="11"\nVERSION_CODENAME=bullseye\n',
  glibc: '2.31',
};

test('Linux releases require a matching x64 or arm64 toolchain', () => {
  for (const arch of ['x64', 'arm64']) {
    checkLinuxBuildHost(arch, { ...bullseye, arch });
    const other = arch === 'arm64' ? 'x64' : 'arm64';
    assert.throws(() => checkLinuxBuildHost(arch, { ...bullseye, arch: other }), /matching native Linux/);
    assert.throws(() => checkLinuxBuildHost(arch, { ...bullseye, arch, platform: 'darwin' }), /matching native Linux/);
  }
  assert.throws(() => checkLinuxBuildHost('arm', { ...bullseye, arch: 'arm' }), /matching native Linux/);
});

test('the DEB build checks the distribution and actual libc independently', () => {
  const verify = changes => checkLinuxBuildHost('x64', { ...bullseye, arch: 'x64', ...changes });
  verify({ osRelease: 'VERSION_ID=11\nID="debian"' });
  for (const glibc of ['2.35', '2.28', undefined]) {
    assert.throws(() => verify({ glibc }), /glibc 2\.31/);
  }
  for (const osRelease of ['ID=ubuntu\nVERSION_ID="22.04"', 'ID=debian\nVERSION_ID="12"', '']) {
    assert.throws(() => verify({ osRelease }), /Debian 11/);
  }
});
