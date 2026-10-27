import { logUiServerCatch } from "../utils/catchLog.js";
import fs from 'fs';
import fsPromises from 'fs/promises';
import path from 'path';
import {
  getPilotDeckConfigPath,
  readPilotDeckConfigFile,
  serializePilotDeckConfigResponse,
} from './pilotdeckConfig.js';
import { reloadPilotDeckConfig } from './pilotdeckConfigReloader.js';

// Watches ~/.pilotdeck/pilotdeck.yaml for external edits (vim, Cursor, other IDEs)
// and triggers the same reload path the UI uses on save, so *any* edit takes
// effect live. After the UI atomically commits its own write it calls
// suppressNextWatchEvent() before fs.watch can dispatch the resulting event,
// avoiding a redundant second reload without hiding failed/conflicting saves.

let watchers = [];
let debounceTimer = null;
let suppressCount = 0;
const suppressionTimers = new Set();
let lastSignature = '';
let onEventHandler = null;
let watcherGeneration = 0;
let watcherRefresh = 0;

function signatureForFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    return `${stat.size}:${stat.mtimeMs}`;
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:27", __pilotdeckCaught);
    return 'missing';
  }
}

export function suppressNextWatchEvent() {
  const generation = watcherGeneration;
  suppressCount += 1;
  const timer = setTimeout(() => {
    if (!suppressionTimers.delete(timer) || generation !== watcherGeneration) return;
    suppressCount = Math.max(0, suppressCount - 1);
  }, 1500);
  suppressionTimers.add(timer);
}

async function handleChange(configPath, generation = watcherGeneration) {
  if (generation !== watcherGeneration) return;
  if (suppressCount > 0) return;
  const signature = signatureForFile(configPath);
  if (signature === lastSignature) return;
  lastSignature = signature;

  let record;
  try {
    record = readPilotDeckConfigFile();
  } catch (error) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:48", error);
    onEventHandler?.({
      source: 'watcher',
      path: configPath,
      error: error instanceof Error ? error.message : String(error),
      validation: {
        valid: false,
        errors: [error instanceof Error ? error.message : String(error)],
        warnings: [],
      },
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (record.parseError) {
    onEventHandler?.({
      source: 'watcher',
      ...serializePilotDeckConfigResponse(record),
      timestamp: new Date().toISOString(),
    });
    return;
  }

  const response = serializePilotDeckConfigResponse(record);

  if (!response.validation.valid) {
    onEventHandler?.({
      source: 'watcher',
      ...response,
      timestamp: new Date().toISOString(),
    });
    return;
  }

  let reloadResult = null;
  try {
    reloadResult = await reloadPilotDeckConfig(record.config);
  } catch (error) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:86", error);
    if (generation !== watcherGeneration) return;
    onEventHandler?.({
      source: 'watcher',
      ...response,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    });
    return;
  }

  if (generation !== watcherGeneration) return;
  onEventHandler?.({
    source: 'watcher',
    ...serializePilotDeckConfigResponse(record, reloadResult),
    timestamp: new Date().toISOString(),
  });
}

function closeWatchers() {
  for (const activeWatcher of watchers) {
    try {
      activeWatcher.close();
    } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:107", __pilotdeckCaught);
      // noop
    }
  }
  watchers = [];
}

async function resolveWatchedConfigPath(configPath) {
  try {
    return await fsPromises.realpath(configPath);
  } catch (error) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:117", error);
    if (error?.code !== 'ENOENT') throw error;
    try {
      const stat = await fsPromises.lstat(configPath);
      if (stat.isSymbolicLink()) {
        const target = await fsPromises.readlink(configPath);
        return path.resolve(path.dirname(configPath), target);
      }
    } catch (linkError) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:125", linkError);
      if (linkError?.code !== 'ENOENT') throw linkError;
    }
    return path.resolve(configPath);
  }
}

async function installWatchers(configPath, generation = watcherGeneration) {
  const refresh = ++watcherRefresh;
  const resolvedPath = await resolveWatchedConfigPath(configPath);
  if (generation !== watcherGeneration || refresh !== watcherRefresh) return false;
  const paths = [...new Set([path.resolve(configPath), resolvedPath])];
  const nextWatchers = [];

  try {
    for (const watchedPath of paths) {
      const watchedDir = path.dirname(watchedPath);
      const watchedBase = path.basename(watchedPath);
      const activeWatcher = fs.watch(watchedDir, { persistent: false }, (_eventType, filename) => {
        if (generation !== watcherGeneration) return;
        if (filename && filename !== watchedBase) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void installWatchers(configPath, generation)
            .then((installed) => installed ? handleChange(configPath, generation) : undefined)
            .catch((error) => {
              console.warn('[pilotdeck-config-watcher] failed to refresh watcher:', error?.message || error);
            });
        }, 250);
      });
      activeWatcher.on('error', (error) => {
        console.warn('[pilotdeck-config-watcher] watch error:', error?.message || error);
      });
      nextWatchers.push(activeWatcher);
    }
  } catch (error) {
      logUiServerCatch("ui.ui/server/services/pilotdeckConfigWatcher.js:158", error);
    for (const activeWatcher of nextWatchers) activeWatcher.close();
    throw error;
  }

  closeWatchers();
  watchers = nextWatchers;
  console.log(`[pilotdeck-config-watcher] watching ${paths.join(', ')}`);
  return true;
}

export async function startPilotDeckConfigWatcher({ onEvent } = {}) {
  stopPilotDeckConfigWatcher();
  const generation = watcherGeneration;
  onEventHandler = typeof onEvent === 'function' ? onEvent : null;

  const configPath = getPilotDeckConfigPath();
  const configDir = path.dirname(configPath);
  try {
    await fsPromises.mkdir(configDir, { recursive: true });
  } catch (error) {
    console.warn('[pilotdeck-config-watcher] failed to ensure config dir:', error?.message || error);
    return;
  }

  lastSignature = signatureForFile(configPath);

  try {
    if (generation !== watcherGeneration) return;
    await installWatchers(configPath, generation);
  } catch (error) {
    console.warn('[pilotdeck-config-watcher] failed to start:', error?.message || error);
  }
}

export function stopPilotDeckConfigWatcher() {
  watcherGeneration++;
  for (const timer of suppressionTimers) clearTimeout(timer);
  suppressionTimers.clear();
  suppressCount = 0;
  onEventHandler = null;
  closeWatchers();
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}
