import fs from 'fs';
import path from 'path';
import { resolvePilotHome } from '../utils/pilotPaths.js';
import { normalizePermissionEntry } from '../../shared/permissionEntries.js';

export { normalizePermissionEntry };

const DEFAULT_SETTINGS = {
  version: 2,
  mode: 'default',
  allowedTools: [],
  askTools: [],
  disallowedTools: [],
  skipPermissions: false,
};

export function getPermissionSettingsPath(env = process.env) {
  return path.join(resolvePilotHome(env), 'permissions.json');
}

export function normalizePermissionSettings(value) {
  const obj = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const mode = obj.mode === 'autoReview' || obj.mode === 'bypassPermissions' ? obj.mode
    : obj.mode === undefined && obj.skipPermissions === true ? 'bypassPermissions' : 'default';
  return {
    version: 2,
    mode,
    allowedTools: normalizeStringArray(obj.allowedTools),
    askTools: normalizeStringArray(obj.askTools),
    disallowedTools: normalizeStringArray(obj.disallowedTools),
    skipPermissions: mode === 'bypassPermissions',
    lastUpdated: typeof obj.lastUpdated === 'string' ? obj.lastUpdated : undefined,
  };
}

export function readPermissionSettings(env = process.env) {
  try {
    const raw = fs.readFileSync(getPermissionSettingsPath(env), 'utf8');
    return normalizePermissionSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writePermissionSettings(updates, env = process.env) {
  const current = readPermissionSettings(env);
  const next = normalizePermissionSettings({
    ...current,
    ...(updates || {}),
    ...(updates?.mode === undefined && typeof updates?.skipPermissions === 'boolean'
      ? { mode: updates.skipPermissions ? 'bypassPermissions' : 'default' }
      : {}),
    lastUpdated: new Date().toISOString(),
  });
  const filePath = getPermissionSettingsPath(env);
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  } catch (err) {
    console.error(`[permissionSettings] Failed to write ${filePath}:`, err);
    throw err;
  }
  return next;
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const item of value) {
    const normalized = normalizePermissionEntry(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}
