import {
  mkdtempSync,
  mkdirSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import fs from 'node:fs';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileSymlinkOrSkip } from '../test-support/symlink.js';

let watcherModule;
let tempDir;

afterEach(() => {
  watcherModule?.stopPilotDeckConfigWatcher();
  watcherModule = null;
  delete process.env.PILOTDECK_CONFIG_PATH;
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  tempDir = null;
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('pilotdeck config watcher', () => {
  it.for(['after a UI save', 'without native watchers'])('delivers a single external edit %s', async (scenario) => {
    tempDir = mkdtempSync(join(tmpdir(), 'pilotdeck-config-watcher-'));
    const configPath = join(tempDir, 'pilotdeck.yaml');
    process.env.PILOTDECK_CONFIG_PATH = configPath;
    writeFileSync(configPath, 'schemaVersion: 1\ncustomEnv:\n  VALUE: before\n');
    // Emit exactly one stat notification. A second filesystem change should
    // never be required for the watcher to deliver this edit.
    let poll;
    vi.spyOn(fs, 'watchFile').mockImplementation((_path, _options, notify) => { poll = notify; });
    vi.spyOn(fs, 'unwatchFile').mockImplementation(() => {});
    vi.spyOn(fs, 'watch').mockImplementation(() => {
      if (scenario === 'without native watchers') throw new Error('watch unavailable');
      return Object.assign(new EventEmitter(), { close: vi.fn() });
    });
    const onEvent = vi.fn();
    const reloadPilotDeckConfig = vi.fn(async () => ({ reloaded: true }));
    vi.doMock('./pilotdeckConfigReloader.js', () => ({ reloadPilotDeckConfig }));
    watcherModule = await import('./pilotdeckConfigWatcher.js');
    const { updatePilotDeckConfig } = await import('./pilotdeckConfig.js');
    await watcherModule.startPilotDeckConfigWatcher({ onEvent });
    if (scenario === 'after a UI save') {
      await updatePilotDeckConfig(config => { config.customEnv.VALUE = 'local'; }, {
        paths: [['customEnv']], settleMs: 0, onWriteCommitted: watcherModule.suppressNextWatchEvent,
      });
      poll();
      await new Promise(resolve => setTimeout(resolve, 400));
      expect(reloadPilotDeckConfig).not.toHaveBeenCalled();
    }
    writeFileSync(configPath, 'schemaVersion: 1\ncustomEnv:\n  VALUE: external\n');
    poll();
    await vi.waitFor(() => expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ config: expect.objectContaining({ customEnv: { VALUE: 'external' } }) }),
    ));
    expect(reloadPilotDeckConfig).toHaveBeenCalledOnce();
  });

  it.for(['directory', 'file', 'missed native event'])('reloads when a config through a %s link is atomically replaced', async (type, context) => {
    if (type === 'missed native event') {
      vi.spyOn(fs, 'watch').mockImplementation(() => Object.assign(new EventEmitter(), { close: vi.fn() }));
    }
    tempDir = mkdtempSync(join(tmpdir(), 'pilotdeck-config-watcher-'));
    const linkDir = join(tempDir, 'link');
    const targetDir = join(tempDir, 'managed');
    mkdirSync(targetDir);
    const configPath = join(linkDir, 'pilotdeck.yaml');
    const targetPath = join(targetDir, 'pilotdeck.yaml');
    writeFileSync(targetPath, 'schemaVersion: 1\ncustomEnv:\n  VALUE: before\n', 'utf8');
    if (type === 'file') {
      mkdirSync(linkDir);
      if (!fileSymlinkOrSkip(context, targetPath, configPath)) return;
    } else symlinkSync(targetDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');
    process.env.PILOTDECK_CONFIG_PATH = configPath;

    const reloadPilotDeckConfig = vi.fn(async () => ({ reloaded: true }));
    vi.doMock('./pilotdeckConfigReloader.js', () => ({ reloadPilotDeckConfig }));
    watcherModule = await import('./pilotdeckConfigWatcher.js');

    const event = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out waiting for config event')), 3000);
      void watcherModule.startPilotDeckConfigWatcher({
        onEvent: (payload) => {
          clearTimeout(timeout);
          resolve(payload);
        },
      }).then(() => {
        const replacement = join(targetDir, '.pilotdeck.yaml.external.tmp');
        writeFileSync(replacement, 'schemaVersion: 1\ncustomEnv:\n  VALUE: after\n', 'utf8');
        renameSync(replacement, targetPath);
      }).catch(reject);
    });

    await expect(event).resolves.toMatchObject({
      source: 'watcher',
      config: { customEnv: { VALUE: 'after' } },
    });
    expect(reloadPilotDeckConfig).toHaveBeenCalledOnce();
    watcherModule.stopPilotDeckConfigWatcher();
    writeFileSync(targetPath, 'schemaVersion: 1\ncustomEnv:\n  VALUE: stopped\n', 'utf8');
    if (type === 'missed native event') {
      await new Promise(resolve => setTimeout(resolve, 1300));
      expect(reloadPilotDeckConfig).toHaveBeenCalledOnce();
    }
  });
});
