// @vitest-environment node
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { describe, expect, it, vi } from 'vitest';
import { createUpdateController, selectUpdateAssets, validateUpdateInfo, verifyDownloadedFile, type Release } from '../../../apps/desktop/src/updates';
import { compareVersions } from './releaseService.js';
const asset = (platform = 'darwin', arch = 'arm64') => ({ name: `PilotDeck-${platform}-${arch}${platform === 'darwin' ? '.zip' : '-setup.exe'}`,
  platform, arch, size: 5, sha256: 'a'.repeat(64), sha512: 'A'.repeat(86) + '==' });
const releaseFor = (platform = 'darwin', arch = 'arm64'): Release => ({ version: '2026.907.1', tagName: 'v2026.09.07-r2', assets: [asset(platform, arch),
  { ...asset(platform, arch), name: `latest-${arch}${platform === 'darwin' ? '-mac' : ''}.yml` }] });
const infoFor = (release: Release) => ({ version: release.version, files: release.assets.filter(a => !a.name.endsWith('.yml')).map(a => ({ url: a.name, sha512: a.sha512!, size: a.size })) });
function setup(overrides: Record<string, unknown> = {}) {
  const release = releaseFor();
  const cancel = vi.fn();
  const updater = Object.assign(new EventEmitter(), {
    setFeedURL: vi.fn(), quitAndInstall: vi.fn(), checkForUpdates: vi.fn(async () => ({ isUpdateAvailable: true, updateInfo: infoFor(release), cancellationToken: { cancel } })),
    downloadUpdate: vi.fn(async () => ['/tmp/pilotdeck-auto-update-test-missing.zip']),
  });
  const prepareToInstall = vi.fn();
  const recoverRuntime = vi.fn();
  const verifyFile = vi.fn();
  const latestRelease = vi.fn(async () => release);
  const controller = createUpdateController({ updater: updater as unknown as Parameters<typeof createUpdateController>[0]["updater"], repository: 'OpenBMB/PilotDeck', platform: 'darwin', arch: 'arm64',
    version: '2026.907.0', packaged: true, compareVersions, latestRelease, downloadAvailable: async () => true, prepareToInstall, recoverRuntime, verifyFile, ...overrides });
  return { controller, updater, cancel, release, latestRelease, prepareToInstall, recoverRuntime, verifyFile };
}
describe('automatic update policy', () => {
  it.each([['darwin', 'x64', ''], ['win32', 'arm64', ''], ['linux', 'x64', 'rpm'], ['linux', 'arm64', 'rpm']])(
    'never migrates a retired %s %s %s installation to another target', async (platform, arch, linuxPackageType) => {
      const release: Release = { ...releaseFor(), assets: [
        ...releaseFor().assets, ...releaseFor('win32', 'x64').assets,
        ...['x64', 'arm64'].map(cpu => ({ ...asset('linux', cpu), name: 'PilotDeck-linux-' + cpu + '.deb' })),
      ] };
      const { controller, updater } = setup({ platform, arch, linuxPackageType, latestRelease: async () => release });
      expect(await controller.check()).toMatchObject({ hasUpdate: true, canDownload: false, reason: 'noCompatibleInstaller' });
      controller.start(); await controller.wait();
      expect(updater.checkForUpdates).not.toHaveBeenCalled();
      expect(updater.downloadUpdate).not.toHaveBeenCalled();
      expect(updater.quitAndInstall).not.toHaveBeenCalled();
    },
  );
  it('requires explicit differential capability and a compatible checksummed map', async () => {
    for (const mode of ['enabled', 'legacy', 'disabled', 'local-disabled', 'wrong-arch', 'invalid-hash', 'missing-map']) {
      const { controller, updater, release } = setup({ disableDifferentialUpdates: mode === 'local-disabled' });
      release.differentialUpdates = mode === 'legacy' ? undefined : mode !== 'disabled';
      const map = { ...release.assets[0], name: `${release.assets[0].name}.blockmap` };
      if (mode === 'wrong-arch') map.arch = 'x64';
      if (mode === 'invalid-hash') map.sha512 = 'invalid';
      if (mode !== 'missing-map') release.assets.push(map);
      // A blockmap is a helper, never a second installable file in UpdateInfo.
      updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true,
        updateInfo: { version: release.version, files: [{ url: release.assets[0].name, sha512: release.assets[0].sha512!, size: release.assets[0].size }] },
        cancellationToken: { cancel: vi.fn() } });
      controller.start(); await controller.wait();
      expect(updater.disableDifferentialDownload, mode).toBe(mode !== 'enabled');
      expect(updater.quitAndInstall, mode).toHaveBeenCalledTimes(1);
    }
  });
  it('forces full downloads after a failed differential route, keeping the version pinned', async () => {
    const { controller, updater, release } = setup({ downloadBases: async () => ['https://first.example/', 'https://second.example/'] });
    release.differentialUpdates = true;
    release.assets.push({ ...release.assets[0], name: `${release.assets[0].name}.blockmap` });
    updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true,
      updateInfo: { version: release.version, files: [{ url: release.assets[0].name, sha512: release.assets[0].sha512!, size: release.assets[0].size }] },
      cancellationToken: { cancel: vi.fn() } });
    const attempts: boolean[] = [];
    updater.downloadUpdate.mockImplementation(async () => {
      attempts.push(updater.disableDifferentialDownload);
      if (attempts.length === 1) throw new Error('connection failed');
      return ['/tmp/pilotdeck-auto-update-test-missing.zip'];
    });
    controller.start(); await controller.wait();
    expect(attempts).toEqual([false, true]);
    expect(updater.quitAndInstall).toHaveBeenCalledOnce();
    const providers = updater.setFeedURL.mock.calls.map(([provider]) => provider);
    expect(providers[0].updateInfo).toEqual(providers[1].updateInfo);
  });
  it.each([['darwin', 'arm64'], ['darwin', 'x64'], ['win32', 'x64'], ['win32', 'arm64']])('requires the exact %s %s payload without requiring a legacy feed', (platform, arch) => {
    const release = releaseFor(platform, arch);
    expect(selectUpdateAssets(release, platform, arch)?.asset).toEqual(asset(platform, arch));
    expect(selectUpdateAssets(release, platform, 'other')).toBeNull();
    expect(selectUpdateAssets({ ...release, assets: release.assets.slice(0, 1) }, platform, arch)?.asset).toEqual(asset(platform, arch));
  });
  it.each(['x64', 'arm64'])('keeps Windows %s updates on their own architecture feed', async (arch) => {
    const own = releaseFor('win32', arch);
    const other = releaseFor('win32', arch === 'arm64' ? 'x64' : 'arm64');
    const release = { ...own, assets: [...own.assets, ...other.assets] };
    const info = infoFor(own);
    expect(selectUpdateAssets(release, 'win32', arch)).toEqual({ asset: own.assets[0], feed: `latest-${arch}.yml` });
    expect(validateUpdateInfo(info, release, 'win32', arch)).toEqual(own.assets[0]);
    expect(() => validateUpdateInfo(infoFor(other), release, 'win32', arch)).toThrow('invalidUpdateMetadata');
    expect(() => validateUpdateInfo(infoFor(release), release, 'win32', arch)).toThrow('invalidUpdateMetadata');
    expect(selectUpdateAssets(other, 'win32', arch)).toBeNull();
    const { controller, updater } = setup({ platform: 'win32', arch, latestRelease: async () => release });
    updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: info, cancellationToken: { cancel: vi.fn() } });
    controller.start(); await controller.wait();
    expect(updater.setFeedURL).toHaveBeenCalledWith(expect.objectContaining({ provider: 'custom', updateInfo: expect.objectContaining({ files: info.files }) }));
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(updater.autoRunAppAfterInstall).toBe(false);
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
  it.each(['x64', 'arm64'])('keeps DEB and RPM updates separate on Linux %s', async (arch) => {
    const deb = { ...asset('linux', arch), name: `PilotDeck-linux-${arch}.deb` };
    const rpm = { ...deb, name: `PilotDeck-linux-${arch}.rpm` };
    const release: Release = { version: '2026.907.1', tagName: 'v2026.09.07-r2', assets: [deb, rpm,
      { ...deb, name: `latest-linux${arch === 'arm64' ? '-arm64' : ''}.yml` },
      { ...rpm, name: `latest-rpm-linux${arch === 'arm64' ? '-arm64' : ''}.yml` }] };
    for (const type of ['deb', 'rpm']) {
      const expected = type === 'rpm' ? rpm : deb;
      const selected = selectUpdateAssets(release, 'linux', arch, type)!;
      expect(selected.asset).toEqual(expected);
      expect(selected.feed).toBe(`latest${type === 'rpm' ? '-rpm' : ''}-linux${arch === 'arm64' ? '-arm64' : ''}.yml`);
      expect(validateUpdateInfo({ version: release.version, files: [{ url: expected.name, sha512: expected.sha512, size: expected.size }] }, release, 'linux', arch, type)).toEqual(expected);
      const wrong = type === 'rpm' ? deb : rpm;
      expect(() => validateUpdateInfo({ version: release.version, files: [{ url: wrong.name, sha512: wrong.sha512, size: wrong.size }] }, release, 'linux', arch, type)).toThrow('invalidUpdateMetadata');
      expect(() => validateUpdateInfo({ version: release.version, files: [expected, wrong].map(a => ({ url: a.name, sha512: a.sha512, size: a.size })) }, release, 'linux', arch, type)).toThrow('invalidUpdateMetadata');
      expect(selectUpdateAssets({ ...release, assets: release.assets.filter(a => a.name !== expected.name) }, 'linux', arch, type)).toBeNull();
      const { controller, updater } = setup({ platform: 'linux', arch, linuxPackageType: type, latestRelease: async () => release });
      updater.checkForUpdates.mockResolvedValue({ isUpdateAvailable: true, updateInfo: { version: release.version, files: [{ url: expected.name, sha512: expected.sha512, size: expected.size }] }, cancellationToken: { cancel: vi.fn() } });
      controller.start(); await controller.wait();
      expect(updater.setFeedURL).toHaveBeenCalledWith(expect.objectContaining({ provider: 'custom', updateInfo: expect.objectContaining({ files: [{ url: expected.name, sha512: expected.sha512, size: expected.size }] }) }));
      expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
    }
    expect(selectUpdateAssets(release, 'linux', arch, 'unknown')).toBeNull();
  });
  it('refuses dev runtimes, equal versions, downgrades and missing packages', async () => {
    for (const overrides of [{ packaged: false }, { version: '2026.907.1' }, { version: '2026.908.0' }, { latestRelease: async () => ({ ...releaseFor(), assets: [] }) }]) {
      const { controller, updater } = setup(overrides);
      expect((await controller.check()).canDownload).toBe(false);
      controller.start(); await controller.wait(); expect(updater.downloadUpdate).not.toHaveBeenCalled();
    }
  });
  it('validates metadata version, architecture, checksums, sizes and relative file names', () => {
    const release = releaseFor(); const info = infoFor(release);
    expect(validateUpdateInfo(info, release, 'darwin', 'arm64')).toEqual(release.assets[0]);
    for (const changes of [{ version: '2026.907.2' }, { files: [{ ...info.files[0], url: 'https://other/file.zip' }] },
      { files: [{ ...info.files[0], sha512: 'wrong' }] }, { files: [{ ...info.files[0], size: 6 }] }, { packages: { x64: { path: 'other' } } }]) {
      expect(() => validateUpdateInfo({ ...info, ...changes }, release, 'darwin', 'arm64')).toThrow('invalidUpdateMetadata');
    }
    expect(() => validateUpdateInfo(info, release, 'darwin', 'x64')).toThrow();
  });
});
describe('automatic update lifecycle', () => {
  it('keeps the new version visible while unavailable and rechecks readiness before starting', async () => {
    const downloadAvailable = vi.fn().mockResolvedValue(false);
    const { controller, updater, release } = setup({ downloadAvailable });
    expect(await controller.check()).toMatchObject({ latest: release, hasUpdate: true, canDownload: false, reason: 'downloadUnavailable', checkUnavailable: false });
    controller.start(); await controller.wait();
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'downloadUnavailable' });
    downloadAvailable.mockResolvedValue(true);
    expect(await controller.check()).toMatchObject({ canDownload: true, reason: null });
    downloadAvailable.mockResolvedValue(false);
    controller.start(); await controller.wait();
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
    downloadAvailable.mockResolvedValue(true);
    controller.start(); await controller.wait();
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
  it('cancels an in-flight readiness check without starting a download', async () => {
    const downloadAvailable = vi.fn((_release, _asset, signal) => new Promise<boolean>(resolve => signal.addEventListener('abort', () => resolve(false), { once: true })));
    const { controller, updater } = setup({ downloadAvailable });
    controller.start();
    await vi.waitFor(() => expect(downloadAvailable).toHaveBeenCalled());
    controller.cancel(); await controller.wait();
    expect(controller.status().state).toBe('cancelled');
    expect(updater.downloadUpdate).not.toHaveBeenCalled();
  });
  const bases = ['https://preferred.invalid/release/', 'https://origin.invalid/release/'];
  it('remembers the route only after verification and before preparing installation', async () => {
    const downloadSucceeded = vi.fn(), downloadFailed = vi.fn();
    const { controller, updater, verifyFile, prepareToInstall } = setup({ downloadBases: async () => bases, downloadSucceeded, downloadFailed });
    verifyFile.mockRejectedValueOnce(new Error('checksumMismatch'));
    controller.start(); await controller.wait();
    expect(downloadFailed).toHaveBeenCalledExactlyOnceWith(bases[0], releaseFor());
    expect(downloadSucceeded).toHaveBeenCalledExactlyOnceWith(bases[1], releaseFor());
    expect(downloadSucceeded.mock.invocationCallOrder[0]).toBeGreaterThan(verifyFile.mock.invocationCallOrder[1]);
    expect(downloadSucceeded.mock.invocationCallOrder[0]).toBeLessThan(prepareToInstall.mock.invocationCallOrder[0]);
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
  it('does not let cache write failure interrupt installation', async () => {
    const { controller, updater } = setup({ downloadBases: async () => bases,
      downloadSucceeded: () => { throw new Error('disk read only'); } });
    controller.start(); await controller.wait();
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
    expect(controller.status().state).toBe('installing');
  });
  it('switches after feed, payload and checksum failures while pinning the release', async () => {
    for (const stage of ['feed', 'download', 'verify']) {
      const { controller, updater, verifyFile, latestRelease, prepareToInstall } = setup({ downloadBases: async () => bases });
      if (stage === 'feed') updater.checkForUpdates.mockRejectedValueOnce(new Error('offline'));
      if (stage === 'download') updater.downloadUpdate.mockRejectedValueOnce(new Error('offline'));
      if (stage === 'verify') verifyFile.mockRejectedValueOnce(new Error('checksumMismatch'));
      controller.start(); await controller.wait();
      expect(controller.status().state).toBe('installing');
      expect(updater.setFeedURL.mock.calls.map(([config]) => config.url)).toEqual(bases.slice(0, 2));
      expect(latestRelease).toHaveBeenCalledTimes(1);
      expect(prepareToInstall).toHaveBeenCalledTimes(1);
      expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
    }
  });
  it('rejects mismatched feed metadata and continues on a different route', async () => {
    const { controller, updater } = setup({ downloadBases: async () => bases });
    updater.checkForUpdates.mockResolvedValueOnce({ isUpdateAvailable: true, updateInfo: { ...infoFor(releaseFor()), version: '2026.908.0' }, cancellationToken: { cancel: vi.fn() } });
    controller.start(); await controller.wait();
    expect(updater.setFeedURL).toHaveBeenCalledTimes(2);
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(controller.status().state).toBe('installing');
  });
  it('fails only after both rounds exhaust every route', async () => {
    const { controller, updater, prepareToInstall } = setup({ downloadBases: async () => bases });
    updater.downloadUpdate.mockRejectedValue(new Error('private hostname'));
    controller.start(); await controller.wait();
    expect(updater.setFeedURL.mock.calls.map(([config]) => config.url)).toEqual([...bases, ...bases]);
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'updateFailed' });
    expect(JSON.stringify(controller.status())).not.toContain('hostname');
    expect(prepareToInstall).not.toHaveBeenCalled();
  });
  it('does not fail over after the user cancels a failing download', async () => {
    const downloadSucceeded = vi.fn(), downloadFailed = vi.fn();
    const { controller, updater } = setup({ downloadBases: async () => bases, downloadSucceeded, downloadFailed });
    let reject!: (error: Error) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise((_, fail) => { reject = fail; }));
    controller.start(); await vi.waitFor(() => expect(reject).toBeTypeOf('function'));
    controller.cancel(); reject(new Error('cancelled'));
    await controller.wait();
    expect(updater.setFeedURL).toHaveBeenCalledTimes(1);
    expect(controller.status().state).toBe('cancelled');
    expect(downloadSucceeded).not.toHaveBeenCalled();
    expect(downloadFailed).not.toHaveBeenCalled();
  });
  it('waits for Resume before switching away from a paused failed transport', async () => {
    const { controller, updater } = setup({ downloadBases: async () => bases });
    let reject!: (error: Error) => void;
    updater.downloadUpdate.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail; }));
    controller.start(); await vi.waitFor(() => expect(reject).toBeTypeOf('function'));
    controller.pause(); reject(new Error('socket closed'));
    await new Promise(resolve => setImmediate(resolve));
    expect(controller.status().state).toBe('paused');
    expect(updater.setFeedURL).toHaveBeenCalledTimes(1);
    controller.resume(); await controller.wait();
    expect(updater.setFeedURL).toHaveBeenCalledTimes(2);
    expect(controller.status().state).toBe('installing');
  });
  it('cancels a stalled route and retries, excluding paused time', async () => {
    vi.useFakeTimers();
    try {
      const downloadControl = { pause: vi.fn(), resume: vi.fn(), receivedBytes: () => 999999 };
      const { controller, updater, cancel } = setup({ downloadBases: async () => bases, downloadControl });
      updater.downloadUpdate.mockImplementationOnce(() => new Promise((_, reject) => {
        cancel.mockImplementationOnce(() => reject(new Error('cancelled')));
      }));
      controller.start(); await vi.advanceTimersByTimeAsync(0);
      expect(controller.status().state).toBe('downloading');
      updater.emit('download-progress', { transferred: 5000000, percent: 99 });
      controller.pause(); await vi.advanceTimersByTimeAsync(60000);
      expect(cancel).not.toHaveBeenCalled();
      controller.resume(); await vi.advanceTimersByTimeAsync(31000);
      await controller.wait();
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(updater.setFeedURL).toHaveBeenCalledTimes(2);
      expect(controller.status().state).toBe('installing');
    } finally { vi.useRealTimers(); }
  });
  it('allows continuing slow progress on the final round', async () => {
    vi.useFakeTimers();
    try {
      let received = 5000000;
      const downloadControl = { pause: vi.fn(), resume: vi.fn(), receivedBytes: () => received };
      const { controller, updater, cancel } = setup({ downloadBases: async () => bases.slice(0, 2), downloadControl });
      let resolve!: (files: string[]) => void;
      updater.downloadUpdate.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline'))
        .mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      controller.start(); await vi.advanceTimersByTimeAsync(0);
      expect(updater.setFeedURL).toHaveBeenCalledTimes(3);
      for (let i = 1; i <= 6; i++) {
        received++;
        await vi.advanceTimersByTimeAsync(10000);
      }
      expect(cancel).not.toHaveBeenCalled();
      expect(controller.status().transferred).toBe(0);
      resolve(['/tmp/file']); await controller.wait();
      expect(controller.status().state).toBe('installing');
    } finally { vi.useRealTimers(); }
  });
  it('does not cancel healthy chunked downloads with no UI progress events', async () => {
    vi.useFakeTimers();
    try {
      let received = 12345678;
      const downloadControl = { pause: vi.fn(), resume: vi.fn(), receivedBytes: () => received };
      const { controller, updater, cancel } = setup({ downloadBases: async () => bases, downloadControl });
      let resolve!: (files: string[]) => void;
      updater.downloadUpdate.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      controller.start(); await vi.advanceTimersByTimeAsync(0);
      for (let i = 0; i < 9; i++) {
        received += 1024 * 1024;
        await vi.advanceTimersByTimeAsync(10000);
      }
      expect(controller.status()).toMatchObject({ state: 'downloading', transferred: 0 });
      expect(cancel).not.toHaveBeenCalled();
      expect(updater.setFeedURL).toHaveBeenCalledTimes(1);
      resolve(['/tmp/file']); await controller.wait();
      expect(controller.status().state).toBe('installing');
    } finally { vi.useRealTimers(); }
  });
  it('does not infer stalls when an adapter has no transport telemetry', async () => {
    vi.useFakeTimers();
    try {
      const { controller, updater, cancel } = setup({ downloadBases: async () => bases });
      let resolve!: (files: string[]) => void;
      updater.downloadUpdate.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      controller.start(); await vi.advanceTimersByTimeAsync(90000);
      expect(cancel).not.toHaveBeenCalled();
      resolve(['/tmp/file']); await controller.wait();
      expect(controller.status().state).toBe('installing');
    } finally { vi.useRealTimers(); }
  });
  it('keeps a paused download locked and resumes without another check or download', async () => {
    const downloadControl = { pause: vi.fn(), resume: vi.fn() };
    const { controller, updater, prepareToInstall } = setup({ downloadControl });
    let resolve!: (files: string[]) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise(r => { resolve = r; }));
    controller.start(); await vi.waitFor(() => expect(controller.status().state).toBe('downloading'));
    updater.emit('download-progress', { percent: 42, total: 100, transferred: 42, bytesPerSecond: 20 });
    expect(controller.pause()).toMatchObject({ state: 'paused', progress: .42, transferred: 42, total: 100, bytesPerSecond: 0 });
    expect(downloadControl.pause).toHaveBeenCalledTimes(1);
    updater.emit('download-progress', { percent: 60, total: 100, transferred: 60 });
    expect(controller.status().progress).toBe(.42);
    controller.start(); await controller.check();
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    resolve(['/tmp/file']); await new Promise(r => setImmediate(r));
    expect(prepareToInstall).not.toHaveBeenCalled();
    expect(controller.resume()).toMatchObject({ state: 'downloading', progress: .42 });
    await controller.wait();
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
  it('cancels a completed but paused payload without verifying or installing', async () => {
    const { controller, updater, cancel, verifyFile, prepareToInstall } = setup();
    let resolve!: (files: string[]) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise(r => { resolve = r; }));
    controller.start(); await vi.waitFor(() => expect(controller.status().state).toBe('downloading'));
    controller.pause(); resolve(['/tmp/file']); await new Promise(r => setImmediate(r));
    expect(controller.cancel().state).toBe('cancelling');
    await controller.wait();
    expect(controller.status().state).toBe('cancelled');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(verifyFile).not.toHaveBeenCalled(); expect(prepareToInstall).not.toHaveBeenCalled();
  });
  it('rejects pause/resume outside downloading and preserves installation policy', async () => {
    const { controller, updater } = setup();
    expect(controller.pause().state).toBe('idle'); expect(controller.resume().state).toBe('idle');
    controller.start(); await controller.wait();
    expect(controller.pause().state).toBe('installing'); expect(controller.resume().state).toBe('installing');
    expect(controller.cancel().state).toBe('installing');
    expect(updater.quitAndInstall).toHaveBeenCalledTimes(1);
  });
  it('excludes paused time from the next download speed sample', async () => {
    const { controller, updater } = setup();
    let resolve!: (files: string[]) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise(r => { resolve = r; }));
    controller.start(); await vi.waitFor(() => expect(controller.status().state).toBe('downloading'));
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    updater.emit('download-progress', { percent: 20, total: 1000, transferred: 200 });
    controller.pause(); now.mockReturnValue(60000); controller.resume(); now.mockReturnValue(61000);
    updater.emit('download-progress', { percent: 40, total: 1000, transferred: 400 });
    expect(controller.status().bytesPerSecond).toBe(200);
    now.mockRestore(); controller.cancel(); resolve(['/tmp/file']); await controller.wait();
  });
  it('one click downloads, verifies, stops services then installs and relaunches', async () => {
    const { controller, updater, prepareToInstall, verifyFile } = setup();
    expect(controller.start().state).toBe('checking'); await controller.wait();
    expect(controller.status().state).toBe('installing');
    expect(updater.setFeedURL).toHaveBeenCalledWith(expect.objectContaining({ url: 'https://github.com/OpenBMB/PilotDeck/releases/download/v2026.09.07-r2/', provider: 'custom' }));
    expect(verifyFile.mock.invocationCallOrder[0]).toBeLessThan(prepareToInstall.mock.invocationCallOrder[0]);
    expect(prepareToInstall.mock.invocationCallOrder[0]).toBeLessThan(updater.quitAndInstall.mock.invocationCallOrder[0]);
    expect(updater.quitAndInstall).toHaveBeenCalledWith(true, true);
    expect(updater).toMatchObject({ autoDownload: false, autoInstallOnAppQuit: false, allowDowngrade: false, autoRunAppAfterInstall: true });
  });
  it('locks concurrent starts and cancellation during discovery never installs', async () => {
    let resolve!: (release: Release) => void;
    const { controller, updater, latestRelease } = setup({ latestRelease: vi.fn(() => new Promise(r => { resolve = r; })) });
    controller.start(); controller.start(); controller.cancel(); await vi.waitFor(() => expect(resolve).toBeTypeOf("function")); resolve(releaseFor()); await controller.wait();
    expect(controller.status().state).toBe('cancelled'); expect(updater.downloadUpdate).not.toHaveBeenCalled();
  });
  it('freezes proxy configuration while downloading, including concurrent checks', async () => {
    const prepareNetwork = vi.fn();
    const { controller, updater } = setup({ prepareNetwork });
    let resolve!: (files: string[]) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise(r => { resolve = r; }));
    controller.start(); await vi.waitFor(() => expect(controller.status().state).toBe('downloading'));
    await controller.check(); await controller.check();
    expect(prepareNetwork).toHaveBeenCalledTimes(1);
    controller.cancel(); resolve(['/tmp/file']); await controller.wait();
    await controller.check();
    expect(prepareNetwork).toHaveBeenCalledTimes(2);
  });
  it('does not discover or download when proxy initialization fails', async () => {
    const { controller, updater, latestRelease } = setup({ prepareNetwork: async () => { throw new Error('proxy failed'); } });
    expect(await controller.check()).toMatchObject({ checkUnavailable: true, reason: 'checkFailed' });
    controller.start(); await controller.wait();
    expect(latestRelease).not.toHaveBeenCalled(); expect(updater.downloadUpdate).not.toHaveBeenCalled();
  });
  it('cancels download through the updater token and never stops services', async () => {
    const { controller, updater, cancel, prepareToInstall } = setup();
    let resolve!: (files: string[]) => void;
    updater.downloadUpdate.mockImplementation(() => new Promise(r => { resolve = r; }));
    controller.start(); await vi.waitFor(() => expect(controller.status().state).toBe('downloading'));
    updater.emit('download-progress', { percent: 42 }); expect(controller.status().progress).toBe(.42);
    controller.cancel(); resolve(['/tmp/file']); await controller.wait();
    expect(cancel).toHaveBeenCalled(); expect(prepareToInstall).not.toHaveBeenCalled(); expect(controller.status().state).toBe('cancelled');
  });
  it('does not stop the runtime after download or checksum failure', async () => {
    for (const failVerify of [false, true]) {
      const { controller, updater, verifyFile, prepareToInstall } = setup();
      if (failVerify) verifyFile.mockRejectedValue(new Error('checksumMismatch'));
      else updater.downloadUpdate.mockRejectedValue(new Error('network'));
      controller.start(); await controller.wait();
      expect(controller.status().state).toBe('failed'); expect(prepareToInstall).not.toHaveBeenCalled(); expect(updater.quitAndInstall).not.toHaveBeenCalled();
    }
  });
  it('clears a previous download failure after a successful fresh check without downloading', async () => {
    const { controller, updater, latestRelease } = setup();
    updater.downloadUpdate.mockRejectedValueOnce(new Error('network'));
    controller.start(); await controller.wait();
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'updateFailed' });
    expect(await controller.check()).toMatchObject({ hasUpdate: true, canDownload: true, checkUnavailable: false });
    expect(controller.status()).toEqual({ state: 'idle', progress: 0 });
    expect(latestRelease).toHaveBeenCalledTimes(2); expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
    controller.start(); await controller.wait(); expect(updater.downloadUpdate).toHaveBeenCalledTimes(2);
  });
  it('preserves a download failure if the fresh check also fails', async () => {
    const { controller, updater, latestRelease } = setup();
    updater.downloadUpdate.mockRejectedValueOnce(new Error('network'));
    controller.start(); await controller.wait();
    latestRelease.mockRejectedValueOnce(new Error('offline'));
    expect(await controller.check()).toMatchObject({ canDownload: false, checkUnavailable: true, reason: 'checkFailed' });
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'updateFailed' });
    expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });
  it('restores services after a native install error and requires app restart before retry', async () => {
    const { controller, updater, recoverRuntime } = setup();
    controller.start(); await controller.wait(); updater.emit('error', new Error('signature rejected'));
    await vi.waitFor(() => expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' }));
    expect(await controller.check()).toMatchObject({ hasUpdate: true, canDownload: false, reason: 'installFailed' });
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' });
    expect(recoverRuntime).toHaveBeenCalledTimes(1); controller.start(); expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });
  it('recovers when runtime shutdown fails', async () => {
    const { controller, updater, recoverRuntime } = setup({ prepareToInstall: async () => { throw new Error('stop failed'); } });
    controller.start(); await controller.wait(); expect(recoverRuntime).toHaveBeenCalled(); expect(updater.quitAndInstall).not.toHaveBeenCalled();
  });
  it.each([false, true])('serializes native errors with runtime shutdown (stop fails: %s)', async stopFails => {
    const { controller, updater, prepareToInstall, recoverRuntime } = setup();
    const events: string[] = [];
    prepareToInstall.mockImplementation(async () => {
      events.push('stopping');
      updater.emit('error', new Error('native update rejected'));
      await new Promise(resolve => setImmediate(resolve));
      events.push('settled');
      if (stopFails) throw new Error('cleanup failed');
    });
    recoverRuntime.mockImplementation(async () => { events.push('recover'); });
    controller.start();
    await controller.wait();
    expect(events).toEqual(['stopping', 'settled', 'recover']);
    expect(updater.quitAndInstall).not.toHaveBeenCalled();
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' });
  });
  it('recovers once when the installer both reports and throws the same error', async () => {
    const { controller, updater, recoverRuntime } = setup();
    updater.quitAndInstall.mockImplementation(() => {
      const error = new Error('native installer failed');
      updater.emit('error', error);
      throw error;
    });
    controller.start();
    await controller.wait();
    expect(recoverRuntime).toHaveBeenCalledOnce();
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' });
  });
  it('disables the cached download action during asynchronous recovery', async () => {
    const { controller, updater, recoverRuntime } = setup();
    let finish!: () => void;
    const recovery = new Promise<void>(resolve => { finish = resolve; });
    recoverRuntime.mockReturnValue(recovery);
    controller.start();
    await controller.wait();
    updater.emit('error', new Error('native installer failed'));
    const check = await controller.check();
    finish();
    await controller.wait();
    expect(check).toMatchObject({ canDownload: false, reason: 'installFailed' });
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' });
  });
  it('keeps restart-required failure visible when runtime recovery also fails', async () => {
    const { controller, updater } = setup({
      prepareToInstall: async () => { throw new Error('stop failed'); },
      recoverRuntime: async () => { throw new Error('restart failed'); },
    });
    controller.start(); await controller.wait();
    expect(controller.status()).toMatchObject({ state: 'failed', reason: 'installFailed' });
    controller.start(); expect(updater.downloadUpdate).toHaveBeenCalledTimes(1);
  });
  it('revalidates bytes on disk, including a modified cached update', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'pilotdeck-auto-test-'));
    try {
      const file = path.join(directory, 'update.zip'); const body = Buffer.from('valid'); await writeFile(file, body);
      const expected = { ...asset(), sha256: createHash('sha256').update(body).digest('hex') };
      await expect(verifyDownloadedFile(file, expected)).resolves.toBeUndefined();
      await writeFile(file, 'wrong'); await expect(verifyDownloadedFile(file, expected)).rejects.toThrow('checksumMismatch');
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
