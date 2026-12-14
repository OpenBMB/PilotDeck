/** A projection of session indicators. Only short, sanitized display labels may cross IPC. */
export type CompanionProgress = {
  phase: 'starting' | 'analyzing' | 'searching' | 'browsing' | 'reading' | 'finding' | 'editing' | 'writing'
    | 'executing' | 'planning' | 'delegating' | 'compacting' | 'retrying' | 'image' | 'video' | 'tool'
    | 'thinking' | 'replying' | 'skill' | 'opening' | 'interacting';
  target?: string;
  outcome?: 'done' | 'failed';
  durationMs?: number;
  startedAt: number;
  updatedAt: number;
  checklist?: { done: number; total: number };
};
export type CompanionTask = {
  sessionId: string;
  title: string;
  status: 'approval' | 'question' | 'error' | 'completed' | 'running';
  unreadId?: string;
  progress?: CompanionProgress;
};
export type CompanionRead = { sessionId: string; unreadId: string };
export type CompanionActivity = {
  scope: string;
  connected: boolean;
  tasks: CompanionTask[];
};
export type CompanionPanel = 'home' | 'activity' | 'compose' | 'peek';
export type CompanionResult = 'sent' | 'unavailable' | 'uncertain';
