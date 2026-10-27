import { logUiServerCatch } from "../utils/catchLog.js";
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'node:crypto';
import { resolvePilotHome } from '../utils/pilotPaths.js';

const DEFAULT_SETTINGS = {
  version: 1,
  allowedTools: [],
  askTools: [],
  disallowedTools: [],
  skipPermissions: false,
};

const TOOL_NAME_ALIASES = new Map([
  ['Read', 'read_file'],
  ['Write', 'write_file'],
  ['Edit', 'edit_file'],
  ['NotebookEdit', 'edit_notebook'],
  ['MultiEdit', 'edit_file'],
  ['Glob', 'glob'],
  ['Grep', 'grep'],
  ['Bash', 'bash'],
  ['Task', 'agent'],
  ['TodoWrite', 'todo_write'],
  ['WebFetch', 'web_fetch'],
  ['WebSearch', 'web_search'],
]);

export function getPermissionSettingsPath(env = process.env) {
  return path.join(resolvePilotHome(env), 'permissions.json');
}

export function normalizePermissionEntry(entry) {
  const trimmed = typeof entry === 'string' ? entry.trim() : '';
  if (!trimmed) return '';
  const bashMatch = /^Bash\((.*)\)$/.exec(trimmed);
  if (bashMatch) {
    const pattern = bashMatch[1]?.trim();
    return pattern ? `bash:${pattern}` : 'bash';
  }
  return TOOL_NAME_ALIASES.get(trimmed) || trimmed;
}

export function normalizePermissionSettings(value) {
  const obj = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return {
    version: 1,
    allowedTools: normalizeStringArray(obj.allowedTools),
    askTools: normalizeStringArray(obj.askTools),
    disallowedTools: normalizeStringArray(obj.disallowedTools),
    skipPermissions: obj.skipPermissions === true,
    lastUpdated: typeof obj.lastUpdated === 'string' ? obj.lastUpdated : undefined,
  };
}

export function readPermissionSettings(env = process.env) {
  try {
    const raw = fs.readFileSync(getPermissionSettingsPath(env), 'utf8');
    return normalizePermissionSettings(JSON.parse(raw));
  } catch (__pilotdeckCaught) {
      logUiServerCatch("ui.ui/server/services/permissionSettings.js:59", __pilotdeckCaught);
    return {
      ...DEFAULT_SETTINGS,
      allowedTools: [...DEFAULT_SETTINGS.allowedTools],
      askTools: [...DEFAULT_SETTINGS.askTools],
      disallowedTools: [...DEFAULT_SETTINGS.disallowedTools],
    };
  }
}

export function writePermissionSettings(updates, env = process.env) {
  const current = readPermissionSettings(env);
  const next = normalizePermissionSettings({
    ...current,
    ...(updates || {}),
    lastUpdated: new Date().toISOString(),
  });
  const filePath = getPermissionSettingsPath(env);
  let temporaryPath;
  let descriptor;
  let ownsTemporary = false;
  let failure;
  try {
    const writePath = resolvePermissionWritePath(filePath);
    fs.mkdirSync(path.dirname(writePath), { recursive: true });
    let mode = 0o600;
    try { mode = fs.statSync(writePath).mode & 0o777; }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
    temporaryPath = path.join(path.dirname(writePath), `.${path.basename(writePath)}.${randomUUID()}.tmp`);
    descriptor = fs.openSync(temporaryPath, 'wx', mode);
    ownsTemporary = true;
    fs.writeFileSync(descriptor, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    fs.fsyncSync(descriptor);
    const closing = descriptor;
    descriptor = undefined;
    fs.closeSync(closing);
    fs.renameSync(temporaryPath, writePath);
    ownsTemporary = false;
  } catch (err) {
    console.error(`[permissionSettings] Failed to write ${filePath}:`, err);
    failure = { error: err };
  } finally {
    const cleanupErrors = [];
    if (descriptor !== undefined) {
      try { fs.closeSync(descriptor); } catch (error) { cleanupErrors.push(error); }
    }
    if (ownsTemporary) {
      try { fs.unlinkSync(temporaryPath); }
      catch (error) { if (error?.code !== 'ENOENT') cleanupErrors.push(error); }
    }
    if (cleanupErrors.length) throw new AggregateError(
      failure ? [failure.error, ...cleanupErrors] : cleanupErrors,
      'Failed to clean up permission settings write.',
      failure ? { cause: failure.error } : undefined,
    );
  }
  if (failure) throw failure.error;
  return next;
}

function resolvePermissionWritePath(filePath) {
  let current = filePath;
  for (let depth = 0; depth < 32; depth++) {
    let info;
    try { info = fs.lstatSync(current); }
    catch (error) { if (error?.code === 'ENOENT') return current; throw error; }
    if (!info.isSymbolicLink()) return fs.realpathSync(current);
    current = path.resolve(path.dirname(current), fs.readlinkSync(current));
  }
  throw new Error('Permission settings symbolic link chain is too deep.');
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
