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
    ...(obj.projectRules && typeof obj.projectRules === 'object' && !Array.isArray(obj.projectRules) ? {
      projectRules: Object.fromEntries(Object.entries(obj.projectRules).flatMap(([key, value]) =>
        key && value && typeof value === 'object' && !Array.isArray(value) ? [[key, {
          allowedTools: normalizeStringArray(value.allowedTools),
          askTools: normalizeStringArray(value.askTools),
          disallowedTools: normalizeStringArray(value.disallowedTools),
        }]] : [])),
    } : {}),
    allowedTools: normalizeStringArray(obj.allowedTools),
    askTools: normalizeStringArray(obj.askTools),
    disallowedTools: normalizeStringArray(obj.disallowedTools),
    skipPermissions: mode === 'bypassPermissions',
    lastUpdated: typeof obj.lastUpdated === 'string' ? obj.lastUpdated : undefined,
  };
}

export function readPermissionSettings(env = process.env, strict = false) {
  try {
    const raw = fs.readFileSync(getPermissionSettingsPath(env), 'utf8');
    const parsed = JSON.parse(raw);
    if (strict && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('Invalid permission settings');
    return normalizePermissionSettings(parsed);
  } catch (error) {
    if (strict && error.code !== 'ENOENT') throw error;
    return { ...DEFAULT_SETTINGS };
  }
}

// An Always allow decision can add a project grant while the editor is open.
// Apply only entries changed in this editor, preserving other live decisions.
function mergeProjectEdits(current, previous, next) {
  const keys = ['allowedTools', 'askTools', 'disallowedTools'];
  const changed = new Set();
  for (const key of keys) {
    const before = new Set(previous?.[key]);
    const after = new Set(next[key]);
    for (const rule of before) if (!after.has(rule)) changed.add(rule);
    for (const rule of after) if (!before.has(rule)) changed.add(rule);
  }
  return Object.fromEntries(keys.map(key => [key, [
    ...(current?.[key] ?? []).filter(rule => !changed.has(rule)),
    ...next[key].filter(rule => changed.has(rule)),
  ]]));
}

export function writePermissionSettings(updates, env = process.env) {
  const current = readPermissionSettings(env, true);
  if (typeof updates?.projectKey === 'string' && updates.projectKey) {
    const { projectKey, allowedTools, askTools, disallowedTools } = updates;
    if (![allowedTools, askTools, disallowedTools].every(Array.isArray)) throw new Error('Missing project rules');
    const next = { allowedTools, askTools, disallowedTools };
    const rules = Object.hasOwn(updates, 'previousProjectRules')
      ? mergeProjectEdits(current.projectRules?.[projectKey], updates.previousProjectRules, next) : next;
    const projectRules = { ...current.projectRules, [projectKey]: rules };
    if (Object.values(rules).every(entries => !entries.length)) delete projectRules[projectKey];
    updates = { projectRules };
  }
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
