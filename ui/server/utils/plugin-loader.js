import { logUiServerCatch } from "./catchLog.js";
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawn } from 'child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { prepareCliSpawn } from './processSpawn.js';
import { assertPluginRuntimeOwner, markPluginRuntimeUnknown } from './plugin-runtime-owner.js';
import { resolvePilotHome } from './pilotPaths.js';

const PLUGINS_DIR = path.join(resolvePilotHome(), 'plugins');
const PLUGINS_CONFIG_PATH = path.join(resolvePilotHome(), 'plugins.json');
const PLUGINS_CONFIG_LOCK = `${PLUGINS_CONFIG_PATH}.lock.sqlite`;
const CONFIG_LOCK_TIMEOUT_MS = 30_000;
const require = createRequire(import.meta.url);

const REQUIRED_MANIFEST_FIELDS = ['name', 'displayName', 'entry'];

/** Strip embedded credentials from a repo URL before exposing it to the client. */
function sanitizeRepoUrl(raw) {
  try {
    const u = new URL(raw);
    u.username = '';
    u.password = '';
    return u.toString().replace(/\/$/, '');
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:19", __pilotdeckCaught);
    // Not a parseable URL (e.g. SSH shorthand) — strip user:pass@ segment
    return raw.replace(/\/\/[^@/]+@/, '//');
  }
}
const ALLOWED_TYPES = ['react', 'module'];
const ALLOWED_SLOTS = ['tab'];

export function getPluginsDir() {
  if (!fs.existsSync(PLUGINS_DIR)) {
    fs.mkdirSync(PLUGINS_DIR, { recursive: true });
  }
  return PLUGINS_DIR;
}

export function getPluginsConfig() {
  try {
    if (fs.existsSync(PLUGINS_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(PLUGINS_CONFIG_PATH, 'utf-8'));
    }
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:39", __pilotdeckCaught);
    // Corrupted config, start fresh
  }
  return {};
}

function writePluginsConfig(config) {
  const dir = path.dirname(PLUGINS_CONFIG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  const temporaryPath = `${PLUGINS_CONFIG_PATH}.${randomUUID()}.tmp`;
  let descriptor;
  let ownsTemporary = false;
  try {
    descriptor = fs.openSync(temporaryPath, 'wx', 0o600);
    ownsTemporary = true;
    fs.writeFileSync(descriptor, JSON.stringify(config, null, 2));
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;
    fs.renameSync(temporaryPath, PLUGINS_CONFIG_PATH);
    ownsTemporary = false;
  } finally {
    try { if (descriptor !== undefined) fs.closeSync(descriptor); }
    finally {
      try { if (ownsTemporary) fs.unlinkSync(temporaryPath); }
      catch (error) { if (error?.code !== 'ENOENT') throw error; }
    }
  }
}

function withPluginsConfigLock(operation) {
  const dir = path.dirname(PLUGINS_CONFIG_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const startedAt = Date.now();
  // SQLite releases the writer lock when a process exits, without stale-lock
  // deletion that could admit two live writers.
  const { DatabaseSync } = require('node:sqlite');
  const database = new DatabaseSync(PLUGINS_CONFIG_LOCK);
  let acquired = false;
  try {
    database.exec('PRAGMA busy_timeout = 0');
    while (!acquired) {
      try {
        database.exec('BEGIN IMMEDIATE');
        acquired = true;
      } catch (error) {
        if (error?.errcode !== 5 && error?.errcode !== 6) throw error;
        if (Date.now() - startedAt >= CONFIG_LOCK_TIMEOUT_MS) throw new Error('Timed out waiting for plugin configuration lock.');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      }
    }
    return operation();
  } finally {
    try { if (acquired) database.exec('ROLLBACK'); }
    finally { database.close(); }
  }
}

export function savePluginsConfig(config) {
  return withPluginsConfigLock(() => writePluginsConfig(config));
}

export function updatePluginsConfig(update) {
  if (typeof update !== 'function') throw new TypeError('Plugin configuration update must be a function.');
  return withPluginsConfigLock(() => {
    let config = {};
    try { config = JSON.parse(fs.readFileSync(PLUGINS_CONFIG_PATH, 'utf8')); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
    const next = update(config);
    if (!next || typeof next !== 'object' || Array.isArray(next)) throw new TypeError('Plugin configuration update must return an object.');
    writePluginsConfig(next);
    return next;
  });
}

export function validateManifest(manifest) {
  if (!manifest || typeof manifest !== 'object') {
    return { valid: false, error: 'Manifest must be a JSON object' };
  }

  for (const field of REQUIRED_MANIFEST_FIELDS) {
    if (!manifest[field] || typeof manifest[field] !== 'string') {
      return { valid: false, error: `Missing or invalid required field: ${field}` };
    }
  }

  // Sanitize name — only allow alphanumeric, hyphens, underscores
  if (!/^[a-zA-Z0-9_-]+$/.test(manifest.name)) {
    return { valid: false, error: 'Plugin name must only contain letters, numbers, hyphens, and underscores' };
  }

  if (manifest.type && !ALLOWED_TYPES.includes(manifest.type)) {
    return { valid: false, error: `Invalid plugin type: ${manifest.type}. Must be one of: ${ALLOWED_TYPES.join(', ')}` };
  }

  if (manifest.slot && !ALLOWED_SLOTS.includes(manifest.slot)) {
    return { valid: false, error: `Invalid plugin slot: ${manifest.slot}. Must be one of: ${ALLOWED_SLOTS.join(', ')}` };
  }

  // Validate entry is a relative path without traversal
  if (manifest.entry.includes('..') || path.isAbsolute(manifest.entry)) {
    return { valid: false, error: 'Entry must be a relative path without ".."' };
  }

  if (manifest.server !== undefined && manifest.server !== null) {
    if (typeof manifest.server !== 'string' || manifest.server.includes('..') || path.isAbsolute(manifest.server)) {
      return { valid: false, error: 'Server entry must be a relative path string without ".."' };
    }
  }

  if (manifest.permissions !== undefined) {
    if (!Array.isArray(manifest.permissions) || !manifest.permissions.every(p => typeof p === 'string')) {
      return { valid: false, error: 'Permissions must be an array of strings' };
    }
  }

  return { valid: true };
}

const BUILD_TIMEOUT_MS = 60_000;

/** Run `npm run build` if the plugin's package.json declares a build script. */
function runBuildIfNeeded(dir, packageJsonPath, onSuccess, onError) {
  try {
    const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
    if (!pkg.scripts?.build) {
      return onSuccess();
    }
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:106", __pilotdeckCaught);
    return onSuccess(); // Unreadable package.json — skip build
  }

  const buildSpawn = prepareCliSpawn('npm', ['run', 'build'], {
    cwd: dir,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
  });
  const buildProcess = spawn(buildSpawn.command, buildSpawn.args, buildSpawn.options);

  let stderr = '';
  let settled = false;

  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    buildProcess.removeAllListeners();
    buildProcess.kill();
    onError(new Error('npm run build timed out'));
  }, BUILD_TIMEOUT_MS);

  buildProcess.stderr.on('data', (data) => { stderr += data.toString(); });

  buildProcess.on('close', (code) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (code !== 0) {
      return onError(new Error(`npm run build failed (exit code ${code}): ${stderr.trim()}`));
    }
    onSuccess();
  });

  buildProcess.on('error', (err) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    onError(new Error(`Failed to spawn build: ${err.message}`));
  });
}

export function scanPlugins() {
  const pluginsDir = getPluginsDir();
  const config = getPluginsConfig();
  const plugins = [];

  let entries;
  try {
    entries = fs.readdirSync(pluginsDir, { withFileTypes: true });
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:156", __pilotdeckCaught);
    return plugins;
  }

  const seenNames = new Set();

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    // Skip transient temp directories from in-progress installs
    if (entry.name.startsWith('.tmp-')) continue;

    const manifestPath = path.join(pluginsDir, entry.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;

    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      const validation = validateManifest(manifest);
      if (!validation.valid) {
        console.warn(`[Plugins] Skipping ${entry.name}: ${validation.error}`);
        continue;
      }

      // Skip duplicate manifest names
      if (seenNames.has(manifest.name)) {
        console.warn(`[Plugins] Skipping ${entry.name}: duplicate plugin name "${manifest.name}"`);
        continue;
      }
      seenNames.add(manifest.name);

      // Try to read git remote URL
      let repoUrl = null;
      try {
        const gitConfigPath = path.join(pluginsDir, entry.name, '.git', 'config');
        if (fs.existsSync(gitConfigPath)) {
          const gitConfig = fs.readFileSync(gitConfigPath, 'utf-8');
          const match = gitConfig.match(/url\s*=\s*(.+)/);
          if (match) {
            repoUrl = match[1].trim().replace(/\.git$/, '');
            // Convert SSH URLs to HTTPS
            if (repoUrl.startsWith('git@')) {
              repoUrl = repoUrl.replace(/^git@([^:]+):/, 'https://$1/');
            }
            // Strip embedded credentials (e.g. https://user:pass@host/...)
            repoUrl = sanitizeRepoUrl(repoUrl);
          }
        }
      } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:202", __pilotdeckCaught); /* ignore */ }

      plugins.push({
        name: manifest.name,
        displayName: manifest.displayName,
        version: manifest.version || '0.0.0',
        description: manifest.description || '',
        author: manifest.author || '',
        icon: manifest.icon || 'Puzzle',
        type: manifest.type || 'module',
        slot: manifest.slot || 'tab',
        entry: manifest.entry,
        server: manifest.server || null,
        permissions: manifest.permissions || [],
        enabled: config[manifest.name]?.enabled !== false, // enabled by default
        dirName: entry.name,
        repoUrl,
      });
    } catch (err) {
      console.warn(`[Plugins] Failed to read manifest for ${entry.name}:`, err.message);
    }
  }

  return plugins;
}

export function getPluginDir(name) {
  const plugins = scanPlugins();
  const plugin = plugins.find(p => p.name === name);
  if (!plugin) return null;
  return path.join(getPluginsDir(), plugin.dirName);
}

export function capturePluginDeletionTarget(name) {
  assertPluginRuntimeOwner();
  const selected = getPluginDir(name);
  if (!selected) return null;
  const managedRoot = fs.realpathSync(getPluginsDir());
  const pluginPath = fs.realpathSync(selected);
  const original = fs.lstatSync(pluginPath, { bigint: true });
  if (path.dirname(pluginPath) !== managedRoot || fs.lstatSync(selected).isSymbolicLink() || !original.isDirectory()) {
    throw Object.assign(new Error('Plugin deletion requires an original direct managed directory.'), { code: 'result_unknown' });
  }
  const rootIdentity = fs.statSync(managedRoot, { bigint: true });
  const readOriginalConfig = () => {
    try { return fs.readFileSync(PLUGINS_CONFIG_PATH); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  };
  const originalConfig = withPluginsConfigLock(readOriginalConfig);
  const assertRoot = () => {
    const current = fs.statSync(managedRoot, { bigint: true });
    if (fs.realpathSync(getPluginsDir()) !== managedRoot || current.dev !== rootIdentity.dev || current.ino !== rootIdentity.ino) {
      throw new Error('Original plugin managed root changed.');
    }
  };
  const assertOriginal = () => {
    assertRoot();
    const current = fs.lstatSync(pluginPath, { bigint: true });
    if (!current.isDirectory() || current.dev !== original.dev || current.ino !== original.ino
      || fs.realpathSync(selected) !== pluginPath) throw new Error('Original plugin directory changed.');
    const manifest = JSON.parse(fs.readFileSync(path.join(pluginPath, 'manifest.json'), 'utf8'));
    if (manifest.name !== name) throw new Error('Original plugin manifest name changed.');
  };
  const assertDeleted = () => {
    assertRoot();
    try { fs.lstatSync(pluginPath); throw new Error('Plugin source still exists.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    return withPluginsConfigLock(() => {
      const config = JSON.parse(fs.readFileSync(PLUGINS_CONFIG_PATH, 'utf8'));
      if (Object.hasOwn(config, name)) throw new Error('Plugin configuration still exists.');
    });
  };
  assertOriginal();
  const assertUnchanged = () => {
    assertOriginal();
    withPluginsConfigLock(() => {
      const current = readOriginalConfig();
      if (originalConfig === null ? current !== null : current === null || !originalConfig.equals(current)) {
        throw new Error('Original plugin configuration changed.');
      }
    });
  };
  return Object.freeze({ managedRoot, pluginPath, pluginName: name, assertOriginal, assertDeleted, assertUnchanged,
    device: String(original.dev), inode: String(original.ino),
    commit() {
      assertPluginRuntimeOwner();
      assertOriginal();
      fs.rmSync(pluginPath, { recursive: true });
      updatePluginsConfig(config => { delete config[name]; return config; });
      assertDeleted();
    },
  });
}

export function resolvePluginAssetPath(name, assetPath) {
  const pluginDir = getPluginDir(name);
  if (!pluginDir) return null;

  const resolved = path.resolve(pluginDir, assetPath);

  // Prevent path traversal — canonicalize via realpath to defeat symlink bypasses
  if (!fs.existsSync(resolved)) return null;

  const realResolved = fs.realpathSync(resolved);
  const realPluginDir = fs.realpathSync(pluginDir);
  if (!realResolved.startsWith(realPluginDir + path.sep) && realResolved !== realPluginDir) {
    return null;
  }

  return realResolved;
}

export function installPluginFromGit(url) {
  assertPluginRuntimeOwner();
  return new Promise((resolve, reject) => {
    if (typeof url !== 'string' || !url.trim()) {
      return reject(new Error('Invalid URL: must be a non-empty string'));
    }
    if (url.startsWith('-')) {
      return reject(new Error('Invalid URL: must not start with "-"'));
    }

    // Extract repo name from URL for directory name
    const urlClean = url.replace(/\.git$/, '').replace(/\/$/, '');
    const repoName = urlClean.split('/').pop();

    if (!repoName || !/^[a-zA-Z0-9_.-]+$/.test(repoName)) {
      return reject(new Error('Could not determine a valid directory name from the URL'));
    }

    const pluginsDir = getPluginsDir();
    const targetDir = path.resolve(pluginsDir, repoName);

    // Ensure the resolved target directory stays within the plugins directory
    if (!targetDir.startsWith(pluginsDir + path.sep)) {
      return reject(new Error('Invalid plugin directory path'));
    }

    if (fs.existsSync(targetDir)) {
      return reject(new Error(`Plugin directory "${repoName}" already exists`));
    }

    // Clone into a temp directory so scanPlugins() never sees a partially-installed plugin
    const tempDir = fs.mkdtempSync(path.join(pluginsDir, `.tmp-${repoName}-`));

    const cleanupTemp = () => {
      try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:286", __pilotdeckCaught);}
    };

    const finalize = (manifest) => {
      try {
        fs.renameSync(tempDir, targetDir);
      } catch (err) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:292", err);
        cleanupTemp();
        return reject(new Error(`Failed to move plugin into place: ${err.message}`));
      }
      resolve(manifest);
    };

    const gitProcess = spawn('git', ['clone', '--depth', '1', '--', url, tempDir], {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: process.platform === 'win32',
    });

    let stderr = '';
    gitProcess.stderr.on('data', (data) => { stderr += data.toString(); });

    gitProcess.on('close', (code) => {
      if (code !== 0) {
        cleanupTemp();
        return reject(new Error(`git clone failed (exit code ${code}): ${stderr.trim()}`));
      }

      // Validate manifest exists
      const manifestPath = path.join(tempDir, 'manifest.json');
      if (!fs.existsSync(manifestPath)) {
        cleanupTemp();
        return reject(new Error('Cloned repository does not contain a manifest.json'));
      }

      let manifest;
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:323", __pilotdeckCaught);
        cleanupTemp();
        return reject(new Error('manifest.json is not valid JSON'));
      }

      const validation = validateManifest(manifest);
      if (!validation.valid) {
        cleanupTemp();
        return reject(new Error(`Invalid manifest: ${validation.error}`));
      }

      // Reject if another installed plugin already uses this name
      const existing = scanPlugins().find(p => p.name === manifest.name);
      if (existing) {
        cleanupTemp();
        return reject(new Error(`A plugin named "${manifest.name}" is already installed (in "${existing.dirName}")`));
      }

      // Run npm install if package.json exists.
      // --ignore-scripts prevents postinstall hooks from executing arbitrary code.
      const packageJsonPath = path.join(tempDir, 'package.json');
      if (fs.existsSync(packageJsonPath)) {
        const npmSpawn = prepareCliSpawn('npm', ['install', '--ignore-scripts'], {
          cwd: tempDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: true,
        });
        const npmProcess = spawn(npmSpawn.command, npmSpawn.args, npmSpawn.options);

        npmProcess.on('close', (npmCode) => {
          if (npmCode !== 0) {
            cleanupTemp();
            return reject(new Error(`npm install for ${repoName} failed (exit code ${npmCode})`));
          }
          runBuildIfNeeded(tempDir, packageJsonPath, () => finalize(manifest), (err) => { cleanupTemp(); reject(err); });
        });

        npmProcess.on('error', (err) => {
          cleanupTemp();
          reject(err);
        });
      } else {
        finalize(manifest);
      }
    });

    gitProcess.on('error', (err) => {
      cleanupTemp();
      reject(new Error(`Failed to spawn git: ${err.message}`));
    });
  });
}

export function updatePluginFromGit(name) {
  assertPluginRuntimeOwner();
  return new Promise((resolve, reject) => {
    const pluginDir = getPluginDir(name);
    if (!pluginDir) {
      return reject(new Error(`Plugin "${name}" not found`));
    }

    // Only fast-forward to avoid silent divergence
    const gitProcess = spawn('git', ['pull', '--ff-only', '--'], {
      cwd: pluginDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: process.platform === 'win32',
    });

    let stderr = '';
    gitProcess.stderr.on('data', (data) => { stderr += data.toString(); });

    gitProcess.on('close', (code) => {
      if (code !== 0) {
        return reject(new Error(`git pull failed (exit code ${code}): ${stderr.trim()}`));
      }

      // Re-validate manifest after update
      const manifestPath = path.join(pluginDir, 'manifest.json');
      let manifest;
      try {
        manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:403", __pilotdeckCaught);
        return reject(new Error('manifest.json is not valid JSON after update'));
      }

      const validation = validateManifest(manifest);
      if (!validation.valid) {
        return reject(new Error(`Invalid manifest after update: ${validation.error}`));
      }

      // Re-run npm install if package.json exists
      const packageJsonPath = path.join(pluginDir, 'package.json');
      if (fs.existsSync(packageJsonPath)) {
        const npmSpawn = prepareCliSpawn('npm', ['install', '--ignore-scripts'], {
          cwd: pluginDir,
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: true,
        });
        const npmProcess = spawn(npmSpawn.command, npmSpawn.args, npmSpawn.options);
        npmProcess.on('close', (npmCode) => {
          if (npmCode !== 0) {
            return reject(new Error(`npm install for ${name} failed (exit code ${npmCode})`));
          }
          runBuildIfNeeded(pluginDir, packageJsonPath, () => resolve(manifest), (err) => reject(err));
        });
        npmProcess.on('error', (err) => reject(err));
      } else {
        resolve(manifest);
      }
    });

    gitProcess.on('error', (err) => {
      reject(new Error(`Failed to spawn git: ${err.message}`));
    });
  });
}

export async function uninstallPlugin(name) {
  assertPluginRuntimeOwner();
  const pluginDir = getPluginDir(name);
  if (!pluginDir) {
    throw new Error(`Plugin "${name}" not found`);
  }

  // On Windows, file handles may be released slightly after process exit.
  // Retry a few times with a short delay before giving up.
  const MAX_RETRIES = 5;
  const RETRY_DELAY_MS = 500;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      fs.rmSync(pluginDir, { recursive: true, force: true });
      break;
    } catch (err) {
      logUiServerCatch("ui.ui/server/utils/plugin-loader.js:453", err);
      if (err.code === 'EBUSY' && attempt < MAX_RETRIES) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      } else {
        throw err;
      }
    }
  }

  // Remove from config
  try {
    updatePluginsConfig(config => {
      delete config[name];
      return config;
    });
  } catch (error) {
    throw Object.assign(new Error(markPluginRuntimeUnknown({ name, stage: 'uninstall-config', error })), { code: 'result_unknown' });
  }
}
