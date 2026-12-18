import { safeJsonParse } from '../../../lib/utils.js';
import type { ChatMessage, PendingPermissionRequest, PilotDeckPermissionSuggestion } from '../types/types.js';
import { getPilotDeckSettings } from './chatStorage';

export function proposedRules(request: PendingPermissionRequest): string[] {
  const context = request.context;
  const rules = context && typeof context === 'object' && 'proposedRules' in context ? context.proposedRules : null;
  return Array.isArray(rules) && rules.every(value => typeof value === 'string' && value.trim()) ? rules : [];
}

const reasons = ['risk', 'scope', 'uncertain', 'manual', 'timeout', 'unavailable', 'invalid'] as const;

export function reviewReason(request: PendingPermissionRequest) {
  const context = request.context;
  const reason = context && typeof context === 'object' && 'reviewReason' in context ? context.reviewReason : null;
  return reasons.find(value => value === reason);
}

export function buildPilotDeckToolPermissionEntry(toolName?: string, toolInput?: unknown) {
  if (!toolName) return null;
  // Legacy failed calls have no pending gateway request. Keep their
  // session-only retry limited to an exact, unambiguous input.
  const parsed = parseToolInputRecord(toolInput);
  const name = ({ Bash: 'bash', Edit: 'edit_file', Write: 'write_file', Read: 'read_file', WebFetch: 'web_fetch' } as Record<string, string>)[toolName] ?? toolName;
  if (name === 'bash' || name === 'terminal' || name === 'task_create') {
    const command = typeof parsed?.command === 'string' ? parsed.command.trim() : '';
    if (parsed?.terminal_id || !/^[\w./-]+(?: [\w./-]+)*$/.test(command)) return null;
    return name + ':' + command;
  }
  if (['read_file', 'edit_file', 'write_file', 'send_attachment'].includes(name)) {
    const file = parsed?.file_path;
    return typeof file === 'string' && /^(\/|[A-Za-z]:[\\/])/.test(file) && !file.includes('*')
      ? name + ':' + file : null;
  }
  if (name === 'web_fetch') {
    try {
      const url = new URL(String(parsed?.url));
      return /^https?:$/.test(url.protocol) ? 'web_fetch:domain:' + url.hostname : null;
    } catch { return null; }
  }
  return name;
}

function parseToolInputRecord(toolInput: unknown): Record<string, unknown> | null {
  if (toolInput && typeof toolInput === 'object' && !Array.isArray(toolInput)) {
    return toolInput as Record<string, unknown>;
  }
  return safeJsonParse(toolInput);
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
