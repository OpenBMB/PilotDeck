import { safeJsonParse } from '../../../lib/utils.js';
import type { ChatMessage, PendingPermissionRequest, PilotDeckPermissionSuggestion, PermissionGrantResult } from '../types/types.js';
import {
  PILOTDECK_SETTINGS_KEY,
  getPilotDeckSettings,
  safeLocalStorage,
  savePilotDeckPermissionSettings,
} from './chatStorage';

const reasons = ['risk', 'scope', 'uncertain', 'manual', 'timeout', 'unavailable', 'invalid'] as const;

export function reviewReason(request: PendingPermissionRequest) {
  const context = request.context;
  const reason = context && typeof context === 'object' && 'reviewReason' in context ? context.reviewReason : null;
  return reasons.find(value => value === reason);
}

export function buildPilotDeckToolPermissionEntry(toolName?: string, toolInput?: unknown) {
  if (!toolName) return null;
  const fileWriteToolName = normalizeFileWriteToolName(toolName);
  if (fileWriteToolName) return buildFileWritePermissionEntry(fileWriteToolName, toolInput);
  if (toolName !== 'Bash' && toolName !== 'bash') return toolName;

  const parsed = parseToolInputRecord(toolInput);
  const command = typeof parsed?.command === 'string' ? parsed.command.trim() : '';
  if (!command) return 'bash';

  const tokens = command.split(/\s+/);
  if (tokens.length === 0) return toolName;

  if (tokens[0] === 'git' && tokens[1]) {
    return `bash:${tokens[0]} ${tokens[1]}:*`;
  }
  return `bash:${tokens[0]}:*`;
}

function normalizeFileWriteToolName(toolName: string) {
  if (toolName === 'write_file' || toolName === 'Write') return 'write_file';
  if (toolName === 'edit_file' || toolName === 'Edit') return 'edit_file';
  return null;
}

function buildFileWritePermissionEntry(toolName: 'write_file' | 'edit_file', toolInput: unknown) {
  const parsed = parseToolInputRecord(toolInput);
  const filePath = typeof parsed?.file_path === 'string' ? parsed.file_path.trim() : '';
  if (!isAbsoluteFilePath(filePath)) return null;
  const parent = dirnameForPermission(filePath);
  if (!parent) return null;
  return `${toolName}:${parent.endsWith('/') || parent.endsWith('\\') ? `${parent}*` : `${parent}/*`}`;
}

function parseToolInputRecord(toolInput: unknown): Record<string, unknown> | null {
  if (toolInput && typeof toolInput === 'object' && !Array.isArray(toolInput)) {
    return toolInput as Record<string, unknown>;
  }
  return safeJsonParse(toolInput);
}

function isAbsoluteFilePath(filePath: string) {
  return filePath.startsWith('/') || /^[A-Za-z]:[\\/]/.test(filePath);
}

function dirnameForPermission(filePath: string) {
  const normalized = filePath.replace(/\\/g, '/').replace(/\/+$/, '') || '/';
  const driveMatch = /^([A-Za-z]:)(\/.*)?$/.exec(normalized);
  const value = driveMatch ? `${driveMatch[1]}${driveMatch[2] ?? '/'}` : normalized;
  const index = value.lastIndexOf('/');
  if (index < 0) return '';
  if (index === 0) return '/';
  if (/^[A-Za-z]:\/[^/]*$/.test(value)) return `${value.slice(0, 2)}/`;
  return value.slice(0, index);
}

export function formatToolInputForDisplay(input: unknown) {
  if (input === undefined || input === null) return '';
  if (typeof input === 'string') return input;
  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return String(input);
  }
}

// Backend `PilotDeckToolErrorCode` values that map to "user can fix this by
// granting a permission rule". Anything else (e.g. `tool_execution_failed`,
// `file_not_found`, `tool_timeout`) is a real failure unrelated to ACL state,
// and surfacing the "Add to Allowed Tools" CTA for those cases is actively
// misleading — clicking it adds the rule, but the next retry still fails
// because the original error was not about permissions.
const PERMISSION_ERROR_CODES = new Set<string>([
  'permission_denied',
  'permission_required',
  'permission_cancelled',
]);

export function isReadOnlyModeToolDeny(message: ChatMessage | null | undefined): boolean {
  if (!message?.toolResult?.isError) return false;
  const errorCode = typeof message.toolResult.errorCode === 'string'
    ? message.toolResult.errorCode
    : '';
  if (
    errorCode === 'plan_mode_violation' ||
    errorCode === 'plan_mode_denied' ||
    errorCode === 'ask_mode_violation' ||
    errorCode === 'ask_mode_denied'
  ) {
    return true;
  }
  const content = typeof message.toolResult.content === 'string'
    ? message.toolResult.content
    : '';
  return (
    /\[PLAN_MODE_VIOLATION\]/i.test(content) ||
    /plan mode denies side-effecting tool\b/i.test(content) ||
    /\[ASK_MODE_VIOLATION\]/i.test(content) ||
    /ask mode denies side-effecting tool\b/i.test(content)
  );
}

export const isPlanModeToolDeny = isReadOnlyModeToolDeny;

/** Structured runtime codes take precedence over words in a remote tool response. */
export function isToolPermissionError(message: ChatMessage | null | undefined): boolean {
  if (!message?.toolResult?.isError || isReadOnlyModeToolDeny(message)) return false;
  const code = message.toolResult.errorCode;
  if (code) return PERMISSION_ERROR_CODES.has(code);
  const content = String(message.toolResult.content || '').replace(/^\s*<tool_use_error>\s*/i, '').trim();
  return /^(?:Error:\s*)?(?:Permission\s+(?:denied|required|cancelled)\b|(?:Network (?:fetch|search)|Tool [^\n]+) requires permission\b)/i.test(content);
}

export function getPilotDeckPermissionSuggestion(
  message: ChatMessage | null | undefined,
  _provider: string,
): PilotDeckPermissionSuggestion | null {
  // migration every provider routes tool calls through the same gateway
  // PermissionContext, so the "Permission added" affordance is useful
  // regardless of which model is selected.
  if (!message || !isToolPermissionError(message)) return null;

  const toolName = message?.toolName;
  const entry = buildPilotDeckToolPermissionEntry(toolName, message.toolInput);
  if (!entry) return null;

  const settings = getPilotDeckSettings();
  const isAllowed = settings.allowedTools.includes(entry);
  return { toolName: toolName || 'UnknownTool', entry, isAllowed };
}

export function grantPilotDeckToolPermission(entry: string | null): PermissionGrantResult {
  if (!entry) return { success: false };

  const settings = getPilotDeckSettings();
  const alreadyAllowed = settings.allowedTools.includes(entry);
  const nextAllowed = alreadyAllowed ? settings.allowedTools : [...settings.allowedTools, entry];
  const nextAsk = settings.askTools.filter((tool) => tool !== entry);
  const nextDisallowed = settings.disallowedTools.filter((tool) => tool !== entry);
  const updatedSettings = {
    ...settings,
    allowedTools: nextAllowed,
    askTools: nextAsk,
    disallowedTools: nextDisallowed,
    lastUpdated: new Date().toISOString(),
  };

  safeLocalStorage.setItem(PILOTDECK_SETTINGS_KEY, JSON.stringify(updatedSettings));
  savePilotDeckPermissionSettings({
    allowedTools: nextAllowed,
    askTools: nextAsk,
    disallowedTools: nextDisallowed,
  }).catch((error) => {
    console.error('Failed to persist granted permission to backend:', error);
  });
  return { success: true, alreadyAllowed, updatedSettings };
}
