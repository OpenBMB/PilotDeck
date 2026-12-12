/** A projection of session indicators. Never include transcripts or tool arguments. */
export type CompanionProgress = {
  phase: 'starting' | 'analyzing' | 'searching' | 'browsing' | 'reading' | 'finding' | 'editing' | 'writing'
    | 'executing' | 'planning' | 'delegating' | 'compacting' | 'retrying' | 'image' | 'video' | 'tool';
  startedAt: number;
  updatedAt: number;
  checklist?: { done: number; total: number };
};
export type CompanionTask = {
  sessionId: string;
  title: string;
  status: 'approval' | 'question' | 'error' | 'completed' | 'running';
  progress?: CompanionProgress;
};
export type CompanionActivity = {
  scope: string;
  connected: boolean;
  tasks: CompanionTask[];
};
export type CompanionPanel = 'home' | 'activity' | 'compose' | 'peek';
export type CompanionResult = 'sent' | 'unavailable' | 'uncertain';
