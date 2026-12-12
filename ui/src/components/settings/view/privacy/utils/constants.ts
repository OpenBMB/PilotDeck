import { FileInput, FilePenLine, FilePlus2, Files, FileSearch, Globe, Search, Send, SquareTerminal, Workflow, ListPlus, Code2 } from 'lucide-react';

export const decisions = ['allowedTools', 'askTools', 'disallowedTools'] as const;
export const groups = ['common', 'files', 'commands', 'network', 'other', 'configured'] as const;
export type Group = typeof groups[number];

export const tools = {
  read_file: { group: 'files', icon: FileInput },
  write_file: { group: 'files', icon: FilePlus2 },
  edit_file: { group: 'files', icon: FilePenLine },
  send_attachment: { group: 'files', icon: Send },
  glob: { group: 'files', icon: Files },
  grep: { group: 'files', icon: FileSearch },
  bash: { group: 'commands', icon: SquareTerminal },
  terminal: { group: 'commands', icon: SquareTerminal },
  web_search: { group: 'network', icon: Search },
  web_fetch: { group: 'network', icon: Globe },
  agent: { group: 'other', icon: Workflow },
  task_create: { group: 'other', icon: ListPlus },
  execute_code: { group: 'other', icon: Code2 },
} as const;

export const commonTools = ['write_file', 'edit_file', 'read_file', 'web_search', 'web_fetch', 'send_attachment'];
export const commandPresets = new Map([
  ['bash:git status:*', 'status'], ['bash:git diff:*', 'diff'], ['bash:git log:*', 'log'],
  ['bash:rm:*', 'remove'], ['bash:sudo:*', 'sudo'], ['bash:Remove-Item:*', 'removeItem'], ['bash:del /s:*', 'del'],
]);

export function isKnownTool(name: string): name is keyof typeof tools {
  return Object.hasOwn(tools, name);
}
