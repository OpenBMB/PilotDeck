#!/usr/bin/env node
/**
 * Fix node-pty spawn-helper permissions on macOS
 *
 * This script fixes a known issue with node-pty where the spawn-helper
 * binary is shipped without execute permissions, causing "posix_spawnp failed" errors.
 *
 * @see https://github.com/microsoft/node-pty/issues/850
 * @module scripts/fix-node-pty
 */

import { promises as fs } from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

const SAFE_ERROR_FIELD_MAX_LENGTH = 64;

function normalizeErrorField(value) {
  if (typeof value !== 'string' || value.length === 0) return 'unavailable';
  const normalized = value.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, SAFE_ERROR_FIELD_MAX_LENGTH);
  return normalized.length > 0 ? normalized : 'unavailable';
}

function readSafeErrorField(error, key) {
  try {
    return normalizeErrorField(error?.[key]);
  } catch {
    return 'unavailable';
  }
}

function safeErrorDetails(error) {
  const details = { name: readSafeErrorField(error, 'name') };
  const code = readSafeErrorField(error, 'code');
  if (code !== 'unavailable') details.code = code;
  return details;
}

/**
 * Locate `node-pty`'s installation directory.
 *
 * With npm workspaces the package may be hoisted to the repo root
 * (`/PolitDeck/node_modules/node-pty`) instead of `ui/node_modules/node-pty`.
 * We resolve it via the Node module resolver so postinstall keeps working
 * in both layouts. Falls back to the legacy non-hoisted path.
 */
function resolveNodePtyDir() {
  try {
    const pkgJsonPath = require.resolve('node-pty/package.json');
    return path.dirname(pkgJsonPath);
  } catch (error) {
    console.debug('[postinstall] node-pty package resolution fell back to the legacy path', {
      ...safeErrorDetails(error),
    });
    return path.join(__dirname, '..', 'node_modules', 'node-pty');
  }
}

/**
 * Fixes the spawn-helper binary permissions for node-pty on macOS.
 *
 * The node-pty package ships the spawn-helper binary without execute permissions
 * (644 instead of 755), which causes "posix_spawnp failed" errors when trying
 * to spawn terminal processes.
 *
 * This function:
 * 1. Checks if running on macOS (darwin)
 * 2. Locates spawn-helper binaries for both arm64 and x64 architectures
 * 3. Sets execute permissions (755) on each binary found
 *
 * @async
 * @function fixSpawnHelper
 * @returns {Promise<void>} Resolves when permissions are fixed or skipped
 * @example
 * // Run as postinstall script
 * await fixSpawnHelper();
 */
async function fixSpawnHelper() {
  const nodeModulesPath = path.join(resolveNodePtyDir(), 'prebuilds');

  // Only run on macOS
  if (process.platform !== 'darwin') {
    return;
  }

  const darwinDirs = ['darwin-arm64', 'darwin-x64'];

  for (const dir of darwinDirs) {
    const spawnHelperPath = path.join(nodeModulesPath, dir, 'spawn-helper');

    try {
      // Check if file exists
      await fs.access(spawnHelperPath);

      // Make it executable (755)
      await fs.chmod(spawnHelperPath, 0o755);
      console.log(`[postinstall] Fixed permissions for ${spawnHelperPath}`);
    } catch (err) {
      // File doesn't exist or other error - ignore
      if (readSafeErrorField(err, 'code') === 'ENOENT') {
        console.debug(`[postinstall] node-pty spawn-helper is absent at ${spawnHelperPath}`);
      } else {
        console.warn(`[postinstall] Warning: Could not fix ${spawnHelperPath}`, safeErrorDetails(err));
      }
    }
  }
}

fixSpawnHelper().catch((error) => {
  console.error('[postinstall] Failed to fix node-pty spawn-helper', safeErrorDetails(error));
});
