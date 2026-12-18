import {
  BookOpen, Braces, CalendarClock, CalendarDays, CalendarOff, CalendarPlus, CalendarSearch,
  CalendarX, CircleStop, ClipboardCheck, ClipboardList, Clock, Code2, Download,
  FileInput, FilePenLine, FilePlus2, FileSearch, FileText, Files, Globe,
  Hourglass, Image, ImageDown, ImagePlus, List, ListChecks, ListPlus,
  MessageCircleQuestion, NotebookPen, Play, Search, Send, SquareTerminal, Video,
  Workflow,
} from 'lucide-react';

export const decisions = ['allowedTools', 'reviewTools', 'askTools', 'disallowedTools'] as const;
export const groups = ['common', 'files', 'commands', 'network', 'other', 'configured'] as const;
export const moreGroups = ['agents', 'media', 'cron', 'mcp', 'system'] as const;
export type Group = typeof groups[number] | typeof moreGroups[number];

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
  agent: { group: 'agents', icon: Workflow },
  task_create: { group: 'agents', icon: ListPlus },
  edit_notebook: { group: 'files', icon: NotebookPen },
  generate_image: { group: 'media', icon: ImagePlus },
  edit_image: { group: 'media', icon: Image },
  save_generated_image: { group: 'media', icon: ImageDown },
  generate_video: { group: 'media', icon: Video },
  save_generated_video: { group: 'media', icon: Download },
  task_list: { group: 'agents', icon: List },
  task_output: { group: 'agents', icon: FileText },
  task_wait: { group: 'agents', icon: Hourglass },
  task_stop: { group: 'agents', icon: CircleStop },
  cron_create: { group: 'cron', icon: CalendarPlus },
  cron_get: { group: 'cron', icon: CalendarSearch },
  cron_list: { group: 'cron', icon: CalendarDays },
  cron_stop: { group: 'cron', icon: CalendarOff },
  cron_delete: { group: 'cron', icon: CalendarX },
  cron_run_now: { group: 'cron', icon: Play },
  cron_update: { group: 'cron', icon: CalendarClock },
  ask_user_question: { group: 'system', icon: MessageCircleQuestion },
  enter_plan_mode: { group: 'system', icon: ClipboardList },
  exit_plan_mode: { group: 'system', icon: ClipboardCheck },
  get_current_time: { group: 'system', icon: Clock },
  read_skill: { group: 'system', icon: BookOpen },
  structured_output: { group: 'system', icon: Braces },
  todo_write: { group: 'system', icon: ListChecks },
  execute_code: { group: 'system', icon: Code2 },
} as const;

export const commonTools = ['write_file', 'edit_file', 'read_file', 'web_search', 'web_fetch', 'send_attachment'];
export const commandPresets = new Map([
  ['bash:git status:*', 'status'], ['bash:git diff:*', 'diff'], ['bash:git log:*', 'log'],
  ['bash:rm:*', 'remove'], ['bash:sudo:*', 'sudo'], ['bash:Remove-Item:*', 'removeItem'], ['bash:del /s:*', 'del'],
]);

export function isKnownTool(name: string): name is keyof typeof tools {
  return Object.hasOwn(tools, name);
}
