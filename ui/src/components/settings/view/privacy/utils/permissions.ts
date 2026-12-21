import { normalizePermissionEntry } from '../../../../../../shared/permissionEntries.js';
import type { Decision, Draft, Rules, Scope } from '../types';
import { commandPresets, commonTools, decisions, isKnownTool, tools, type Group } from './constants';

export function configuredEntries(rules: Rules) {
  return [...new Set(decisions.flatMap(key => rules[key] ?? []))];
}

export function toolGroup(name: string): Group {
  return isKnownTool(name) ? tools[name].group : name.startsWith('mcp__') ? 'mcp' : 'system';
}

// Filtering selects rules first, then restores their parent tool once.
export function groupRules(configured: string[], group: Group, matches?: (entry: string) => boolean, available = Object.keys(tools)) {
  const all = new Set([...available, ...configured, ...(available.includes('bash') ? commandPresets.keys() : [])]);
  const entries = matches ? [...all].filter(matches)
    : group === 'configured' ? configured
    : group === 'common' ? [...commonTools.filter(name => all.has(name)), ...configured.filter(entry => commonTools.includes(entry.split(':')[0]))]
    : [...all].filter(entry => toolGroup(entry.split(':')[0]) === group);
  const groups = new Map<string, string[]>();
  for (const entry of entries) {
    const name = entry.split(':')[0];
    const children = groups.get(name) ?? [];
    if (entry !== name) children.push(entry);
    groups.set(name, children);
  }
  return [...groups];
}

export function decisionFor(rules: Rules, entry: string): Decision {
  if (rules.disallowedTools.includes(entry)) return 'disallowedTools';
  if (rules.askTools.includes(entry)) return 'askTools';
  if (rules.reviewTools?.includes(entry)) return 'reviewTools';
  return rules.allowedTools.includes(entry) ? 'allowedTools' : 'default';
}

export function changeRule(rules: Rules, entry: string, decision: Decision, previous = entry): Rules {
  const update = (key: keyof Rules) => {
    const rest = (rules[key] ?? []).filter(item => item !== previous && item !== entry);
    if (decision === key) rest.push(entry);
    return rest;
  };
  const reviewTools = update('reviewTools');
  return { allowedTools: update('allowedTools'),
    ...(reviewTools.length || rules.reviewTools?.length ? { reviewTools } : {}), askTools: update('askTools'), disallowedTools: update('disallowedTools') };
}

// Row defaults describe the usual workspace operation. A concrete invocation
// (external file, shell arguments, policy constraints) still goes through the runtime.
const readOnly = new Set(['read_file', 'send_attachment', 'glob', 'grep', 'task_list', 'task_output', 'task_wait',
  'cron_get', 'cron_list', 'ask_user_question', 'enter_plan_mode', 'exit_plan_mode', 'get_current_time',
  'read_skill', 'structured_output', 'todo_write']);

export function inheritedDecision(entry: string, rules: Rules, global: Rules, autoReview: boolean, fullAccess: boolean) {
  if (fullAccess) return 'allowedTools';
  const [name] = entry.split(':');
  // Unconfigured subrows are command presets. Look up prefixes from the
  // longest to the shortest, preferring this project only on equal scope.
  const candidates = [entry];
  if (entry !== name) {
    const parts = entry.slice(name.length + 1).replace(/:\*$/, '').split(' ');
    while (parts.length > 1) {
      parts.pop();
      candidates.push(name + ':' + parts.join(' ') + ':*');
    }
    candidates.push(name);
  }
  for (const candidate of candidates) {
    for (const source of [rules, global]) {
      const policy = decisionFor(source, candidate);
      if (policy !== 'default') return policy;
    }
  }
  if (readOnly.has(name)) return 'allowedTools';
  if (name === 'bash' || name === 'terminal' || name === 'execute_code' || !isKnownTool(name)) return 'dynamic';
  return autoReview ? 'reviewTools' : 'prompt';
}

export const isCommand = (tool: string) => tool === 'bash' || tool === 'terminal' || tool === 'task_create';
export const isFile = (tool: string) => ['read_file', 'write_file', 'edit_file', 'send_attachment', 'edit_notebook', 'save_generated_image', 'save_generated_video'].includes(tool);

export function draftFor(entry: string): Draft {
  const [name, ...parts] = entry.split(':');
  const tool = isKnownTool(name) ? name : 'custom';
  const custom = tool === 'custom' ? name : '';
  const pattern = parts.join(':').trim();
  if (tool === 'web_fetch' && pattern.startsWith('domain:')) return { tool, scope: 'domain', target: pattern.slice(7), custom };
  if (tool === 'agent' && pattern.startsWith('type:')) return { tool, scope: 'type', target: pattern.slice(5), custom };
  if (isCommand(tool) && /^sha256:[a-f0-9]{64}$/.test(pattern)) return { tool, scope: 'fingerprint', target: pattern.slice(7), custom };
  if (isCommand(tool) && pattern.endsWith(':*')) return { tool, scope: 'prefix', target: pattern.slice(0, -2), custom };
  if (isFile(tool) && pattern.endsWith('/*') && !pattern.slice(0, -2).includes('*')) {
    return { tool, scope: 'folder', target: pattern.slice(0, -1), custom };
  }
  let scope: Scope = pattern ? 'pattern' : 'tool';
  if (pattern && !pattern.includes('*')) {
    if (isCommand(tool)) scope = 'exact';
    if (isFile(tool)) scope = 'single';
  }
  return { tool, scope, target: pattern, custom };
}

export function entryFor({ tool, scope, target, custom }: Draft): string {
  const name = tool === 'custom' ? custom.trim() : tool;
  const value = target.trim();
  if (scope === 'tool') return name;
  if (scope === 'type' || scope === 'domain') return name + ':' + scope + ':' + value.toLowerCase();
  if (scope === 'fingerprint') return name + ':sha256:' + value;
  if (scope === 'prefix') return name + ':' + value + ':*';
  if (scope === 'folder') return name + ':' + value.replace(/[\\/]+$/, '') + '/*';
  return name + ':' + value;
}

// Only offer scoped entries that the runtime can actually enforce.
export function draftError(draft: Draft): string | null {
  const { tool, scope, target, custom } = draft;
  const value = target.trim();
  if (tool === 'custom') {
    const name = custom.trim();
    if (!name) return 'required';
    if (!/^[\w.*-]+$/.test(name) || isKnownTool(name) || normalizePermissionEntry(name) !== name) return 'invalidTool';
  }
  if (scope === 'tool') return null;
  if (!value) return 'required';
  if (tool === 'web_fetch' && scope === 'domain') {
    if (!/^[a-z0-9.-]+$/i.test(value) || value.includes('..') || value.length > 253) return 'domain';
    try { return new URL('https://' + value).hostname === value.toLowerCase() ? null : 'domain'; }
    catch { return 'domain'; }
  }
  if (tool === 'agent' && scope === 'type') return /^[\w-]+$/.test(value) ? null : 'type';
  if (!isFile(tool) && !isCommand(tool)) return 'unsupported';
  if (scope !== 'pattern' && value.includes('*')) return 'wildcard';
  if (isFile(tool) && !/^(?:\/|[A-Za-z]:[\\/]|\\\\|\*)/.test(value)) return 'absolute';
  return null;
}
