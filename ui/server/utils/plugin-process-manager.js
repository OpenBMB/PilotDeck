import { logUiServerCatch } from "./catchLog.js";
import { spawn } from 'child_process';
import path from 'path';
import fs from 'node:fs';
import { scanPlugins, getPluginsConfig, getPluginDir } from './plugin-loader.js';
import { assertPluginRuntimeOwner, withPluginRuntimeOperation, drainPluginRuntimeOwner, getPluginRuntimeOwnership, markPluginRuntimeUnknown } from './plugin-runtime-owner.js';

// Map<pluginName, { process, port }>
const runningPlugins = new Map();
// Map<pluginName, Promise<port>> — in-flight start operations
const startingPlugins = new Map();
let stopAllPromise = null;
const MAX_READY_LINE_CHARS = 64 * 1024;

/**
 * Start a plugin's server subprocess.
 * The plugin's server entry must print a JSON line with { ready: true, port: <number> }
 * to stdout within 10 seconds.
 */
export function startPluginServer(name, pluginDir, serverEntry) {
  try { assertPluginRuntimeOwner(); } catch (error) { return Promise.reject(error); }
  if (stopAllPromise) return Promise.reject(new Error('Plugin host is stopping'));
  if (startingPlugins.has(name)) return startingPlugins.get(name);
  if (runningPlugins.has(name)) {
    const entry = runningPlugins.get(name);
    return entry.stopping ? Promise.reject(new Error('Plugin is stopping')) : Promise.resolve(entry.port);
  }
  let canonicalPluginDir;
  try { canonicalPluginDir = fs.realpathSync(pluginDir); } catch (error) { return Promise.reject(error); }

  const startPromise = new Promise((resolve, reject) => {

    const serverPath = path.join(pluginDir, serverEntry);

    // Restricted env — only essentials, no host secrets
    const pluginProcess = spawn('node', [serverPath], {
      cwd: pluginDir,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        NODE_ENV: process.env.NODE_ENV || 'production',
        PLUGIN_NAME: name,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: process.platform === 'win32',
    });

    let resolved = false;
    let stdout = '';
    let discardLine = false;
    const entry = { process: pluginProcess, pluginDir: canonicalPluginDir, port: null, stopping: false, stopPromise: null,
      cancelStart() {
        if (resolved) return;
        resolved = true;
        clearTimeout(timeout);
        reject(new Error('Plugin startup cancelled by stop'));
      } };
    runningPlugins.set(name, entry);

    const timeout = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        stopOwnedPluginServer(name).then(
          () => reject(new Error('Plugin server did not report ready within 10 seconds')),
          error => {
            markPluginRuntimeUnknown({ name, stage: 'startup-timeout-drain', error });
            reject(error);
          },
        );
      }
    }, 10000);

    pluginProcess.stdout.on('data', (data) => {
      if (resolved || entry.stopping) return;
      const chunk = data.toString();
      let offset = 0;
      while (offset < chunk.length) {
        const newline = chunk.indexOf('\n', offset);
        const end = newline === -1 ? chunk.length : newline;
        if (!discardLine) {
          if (stdout.length + end - offset > MAX_READY_LINE_CHARS) {
            stdout = '';
            discardLine = true;
          } else stdout += chunk.slice(offset, end);
        }
        if (newline === -1) return;
        const line = stdout;
        stdout = '';
        const discarded = discardLine;
        discardLine = false;
        offset = newline + 1;
        if (discarded || !line.trim()) continue;
        try {
          const msg = JSON.parse(line.trim());
          if (msg.ready && typeof msg.port === 'number') {
            clearTimeout(timeout);
            resolved = true;
            entry.port = msg.port;

            pluginProcess.on('exit', () => {
              if (runningPlugins.get(name) === entry) runningPlugins.delete(name);
            });

            console.log(`[Plugins] Server started for "${name}" on port ${msg.port}`);
            resolve(msg.port);
            return;
          }
        } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-process-manager.js:74", __pilotdeckCaught);
          // A complete non-readiness line is not retained.
        }
      }
    });

    pluginProcess.stderr.on('data', (data) => {
      console.warn(`[Plugin:${name}] ${data.toString().trim()}`);
    });

    pluginProcess.on('error', (err) => {
      clearTimeout(timeout);
      // A failed OS spawn emits error/close, but never exit.
      if (!pluginProcess.pid && runningPlugins.get(name) === entry) runningPlugins.delete(name);
      if (!resolved) {
        resolved = true;
        reject(new Error(`Failed to start plugin server: ${err.message}`));
      }
    });

    pluginProcess.on('exit', (code) => {
      clearTimeout(timeout);
      if (runningPlugins.get(name) === entry) runningPlugins.delete(name);
      if (!resolved) {
        resolved = true;
        reject(new Error(`Plugin server exited with code ${code} before reporting ready`));
      }
    });
  }).finally(() => {
    startingPlugins.delete(name);
  });

  startingPlugins.set(name, startPromise);
  return startPromise;
}

/**
 * Stop a plugin's server subprocess.
 * Returns a Promise that resolves when the process has fully exited.
 */
export function stopPluginServer(name) {
  try { assertPluginRuntimeOwner(); } catch (error) { return Promise.reject(error); }
  return stopOwnedPluginServer(name);
}

export function capturePluginServerDeletion(name, pluginPath) {
  assertPluginRuntimeOwner();
  const original = runningPlugins.get(name);
  if (original && original.pluginDir !== path.resolve(pluginPath)) throw new Error('Plugin subprocess target does not match its original directory.');
  let stopped = false;
  const assertStopped = () => {
    assertPluginRuntimeOwner();
    if (!stopped || runningPlugins.has(name) || startingPlugins.has(name)
      || (original && original.process.exitCode === null && original.process.signalCode === null)) {
      throw new Error('Original plugin subprocess exit is unconfirmed.');
    }
  };
  return Object.freeze({
    async stop() {
      assertPluginRuntimeOwner();
      const current = runningPlugins.get(name);
      if (current && current !== original) throw new Error('Plugin subprocess owner changed.');
      if (original && current === original) await stopOwnedPluginServer(name, original);
      const pending = startingPlugins.get(name);
      if (pending) await pending.catch(() => {});
      stopped = true;
      assertStopped();
    },
    assertStopped,
  });
}

function stopOwnedPluginServer(name, entry = runningPlugins.get(name)) {
  if (!entry) return Promise.resolve();

  if (entry.stopPromise) return entry.stopPromise;
  entry.stopping = true;
  entry.cancelStart();
  entry.stopPromise = new Promise((resolve, reject) => {
    let forceKillTimer;
    let confirmationTimer;
    let exited = false;
    const cleanup = () => {
      exited = true;
      clearTimeout(forceKillTimer);
      clearTimeout(confirmationTimer);
      if (runningPlugins.get(name) === entry) runningPlugins.delete(name);
      resolve();
    };

    entry.process.once('exit', cleanup);

    // Force kill after 5 seconds if still running
    forceKillTimer = setTimeout(() => {
      if (runningPlugins.get(name) === entry) {
        confirmationTimer = setTimeout(() => {
          const error = Object.assign(new Error('Plugin exit could not be confirmed'), { code: 'result_unknown' });
          markPluginRuntimeUnknown({ name, stage: 'stop-exit-confirmation', error });
          reject(error);
        }, 5000);
        entry.process.kill('SIGKILL');
        if (exited) clearTimeout(confirmationTimer);
      }
    }, 5000);
    entry.process.kill('SIGTERM');

    console.log(`[Plugins] Server stopped for "${name}"`);
  });
  return entry.stopPromise;
}

/**
 * Get the port a running plugin server is listening on.
 */
export function getPluginPort(name) {
  try {
    const ownership = getPluginRuntimeOwnership();
    if (ownership.state !== 'active' || !ownership.local) return null;
  } catch (error) {
    logUiServerCatch('ui.server.plugin.runtime_port_refused', error);
    return null;
  }
  const entry = runningPlugins.get(name);
  return entry && !entry.stopping ? entry.port : null;
}

/**
 * Check if a plugin's server is running.
 */
export function isPluginRunning(name) {
  return runningPlugins.has(name);
}

/**
 * Stop all running plugin servers (called on host shutdown).
 */
export function stopAllPlugins() {
  if (stopAllPromise) return stopAllPromise;
  stopAllPromise = drainPluginRuntimeOwner(async () => {
    await Promise.all([...runningPlugins.keys()].map(name => stopOwnedPluginServer(name)));
  }).finally(() => { stopAllPromise = null; });
  return stopAllPromise;
}

/**
 * Start servers for all enabled plugins that have a server entry.
 * Called once on host server boot.
 */
export async function startEnabledPluginServers({ signal } = {}) {
  const plugins = scanPlugins();
  for (const plugin of plugins) {
    if (signal?.aborted) return;
    if (!plugin.server) continue;
    try {
      await withPluginRuntimeOperation(plugin.name, async () => {
        if (signal?.aborted) return;
        if (getPluginsConfig()[plugin.name]?.enabled === false) return;
        const pluginDir = getPluginDir(plugin.name);
        if (pluginDir) await startPluginServer(plugin.name, pluginDir, plugin.server);
      });
    } catch (err) {
      console.error(`[Plugins] Failed to start server for "${plugin.name}":`, err.message);
    }
  }
}
