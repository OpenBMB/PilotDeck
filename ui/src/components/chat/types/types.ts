import type {
  Project,
  ProjectSession,
  SessionProvider,
  SessionMessagesUpdateTarget,
} from '../../../types/app';
import type { ContentReference } from '../../../types/contentReference';

export type Provider = SessionProvider;

export type PermissionMode = 'default' | 'autoReview' | 'bypassPermissions' | 'plan';
export type ChatRunMode = 'agent' | 'plan' | 'ask';
export type SessionRuntimeState = 'synchronizing' | 'running' | 'inactive';

export interface ChatImage {
  data: string;
  name: string;
  path?: string;
  mimeType?: string;
  size?: number;
}

export interface ChatAttachment {
  kind?: 'file' | 'document-selection' | 'content-reference';
  name: string;
  path?: string;
  size?: number;
  mimeType?: string;
  fileName?: string;
  filePath?: string;
  source?: 'pdf' | 'office-pdf';
  pageNumbers?: number[];
  selectedText?: string;
  surroundingText?: string;
  occurrenceIndex?: number | null;
  createdAt?: string;
  truncated?: boolean;
  contentReference?: ContentReference;
  /** Stable identity for a transient browser upload, not a workspace path. */
  uploadId?: string;
  attachmentId?: string;
  /** Display-only preview; uploadedAttachments supplies the model's image. */
  previewData?: string;
}

export interface ChatFileArtifact {
  id: string;
  name: string;
  path: string;
  operation: 'created' | 'updated';
  source: 'tool' | 'workspace_diff';
  status: 'complete' | 'incomplete';
  size: number;
  sha256: string;
  mimeType?: string;
  createdAt: string;
}

export interface ToolResult {
  content?: unknown;
  isError?: boolean;
  /**
   * `PilotDeckToolErrorCode` from the backend (e.g. `permission_denied`,
   * `permission_required`, `tool_execution_failed`, `file_not_found`).
   * Optional because legacy / replayed messages may not carry it. Used by
   * `getPilotDeckPermissionSuggestion` to gate the "Add to Allowed Tools"
   * affordance so it only fires for genuine permission failures.
   */
  errorCode?: string;
  autoApproved?: boolean;
  timestamp?: string | number | Date;
  toolUseResult?: unknown;
  /**
   * Inline images returned by the tool (e.g. `read_file` on a PNG/JPG, PDF
   * page renders). Each entry's `data` is a ready-to-render data URL. These
   * render alongside the tool row instead of in a stray user-side bubble.
   */
  images?: ChatImage[];
  [key: string]: unknown;
}

export interface SubagentChildTool {
  toolId: string;
  toolName: string;
  toolInput: unknown;
  toolResult?: ToolResult | null;
  timestamp: Date;
}

export interface ChatMessage {
  /** Actual generating model stored with this response. */
  model?: string;
  id?: string;
  renderKey?: string;
  entryId?: string;
  type: string;
  content?: string;
  timestamp: string | number | Date;
  images?: ChatImage[];
  attachments?: ChatAttachment[];
  artifacts?: ChatFileArtifact[];
  reasoning?: string;
  isThinking?: boolean;
  isStreaming?: boolean;
  isInteractivePrompt?: boolean;
  isToolUse?: boolean;
  toolName?: string;
  toolInput?: unknown;
  fileInputProgress?: { receivedBytes: number; filePath?: string };
  toolResult?: ToolResult | null;
  toolId?: string;
  toolCallId?: string;
  taskStatus?: string;
  taskId?: string;
  outputFile?: string;
  taskResult?: string;
  isSubagentContainer?: boolean;
  subagentId?: string;
  isTaskNotification?: boolean;
  isInterruptedNotice?: boolean;
  isAgentNotice?: boolean;
  isAgentActivity?: boolean;
  isAgentActivitySummary?: boolean;
  isCompactBoundary?: boolean;
  activityId?: string;
  runId?: string;
  parentRunId?: string;
  turnId?: string;
  compactionId?: string;
  compactState?: 'running' | 'completed' | 'failed' | 'cancelled';
  compactTrigger?: string;
  preTokens?: number;
  postTokens?: number;
  messagesSummarized?: number;
  compactLevel?: number;
  compactStage?: string;
  compactStageLabel?: string;
  compactFailure?: string;
  compactCooldownSeconds?: number;
  title?: string;
  detail?: string;
  phase?: string;
  state?: string;
  severity?: string;
  startedAt?: string;
  endedAt?: string | null;
  durationMs?: number | null;
  turnTiming?: { startedAt: string; completedAt: string; finishReason?: string };
  toolCallCount?: number;
  toolErrorCount?: number;
  ragSearchCount?: number;
  webFetchCount?: number;
  editedFileCount?: number;
  exploredFileCount?: number;
  viewedImageCount?: number;
  generatedImageCount?: number;
  editedImageCount?: number;
  generatedVideoCount?: number;
  openedPageCount?: number;
  browserActionCount?: number;
  loadedSkillCount?: number;
  commandCount?: number;
  subagentCount?: number;
  compactCount?: number;
  thinkingCount?: number;
  otherToolCount?: number;
  keySteps?: unknown[];
  subagentState?: {
    childTools: SubagentChildTool[];
    currentToolIndex: number;
    isComplete: boolean;
    isFailed?: boolean;
  };
  [key: string]: unknown;
}

export interface CompactProgress {
  compaction_id?: string;
  level: number;
  stage: string;
  label: string;
  state: 'started' | 'running' | 'failed' | 'completed';
  pre_tokens?: number;
  reason?: string;
}

export interface ClaudeWorkStatus {
  text: string;
  tokens: number;
  can_interrupt: boolean;
  compactProgress?: CompactProgress | null;
}

export interface RetryProgress {
  attempt: number;
  maxAttempts: number;
  delayMs?: number;
  reason?: string;
  provider?: string;
  model?: string;
}

export interface PilotDeckWorkStatus {
  text: string;
  tokens: number;
  can_interrupt: boolean;
  compactProgress?: CompactProgress | null;
  retryProgress?: RetryProgress | null;
}

export interface PilotDeckSettings {
  projectRules?: Record<string, { allowedTools: string[]; reviewTools?: string[]; askTools: string[]; disallowedTools: string[] }>;
  allowedTools: string[];
  reviewTools?: string[];
  askTools: string[];
  disallowedTools: string[];
  skipPermissions: boolean;
  mode?: Exclude<PermissionMode, 'plan'>;
  projectSortOrder: string;
  lastUpdated?: string;
  [key: string]: unknown;
}

export interface PilotDeckPermissionSuggestion {
  toolName: string;
  entry: string;
  isAllowed: boolean;
}

export interface PermissionGrantResult {
  success: boolean;
  alreadyAllowed?: boolean;
  updatedSettings?: PilotDeckSettings;
  completion?: Promise<PermissionGrantResult>;
}

export type SessionPermissionGrantResult = PermissionGrantResult & {
  pending?: boolean;
};

export interface PendingPermissionRequest {
  requestId: string;
  toolName: string;
  input?: unknown;
  context?: unknown;
  sessionId?: string | null;
  receivedAt?: Date;
  /**
   * True when this request originated from a gateway elicitation channel
   * (e.g. `ask_user_question`) rather than the permission bus. The decision
   * needs to round-trip through `elicitation-response` instead of the
   */
  isElicitation?: boolean;
}

export interface QuestionOption {
  label: string;
  description?: string;
}

export interface Question {
  question: string;
  header?: string;
  options: QuestionOption[];
  multiSelect?: boolean;
}

export interface ChatInterfaceProps {
  /** Retained, hidden conversations must not consume global composer events. */
  active?: boolean;
  sessionScope?: 'chat' | 'task';
  historyRevision?: string;
  emptyState?: React.ReactNode;
  selectedProject: Project | null;
  selectedSession: ProjectSession | null;
  ws: WebSocket | null;
  sendMessage: (message: unknown) => boolean;
  subscribe?: (handler: (message: any) => void) => () => void;
  onFileOpen?: (filePath: string, diffInfo?: any) => void;
  onInputFocusChange?: (focused: boolean) => void;
  onSessionActive?: (sessionId?: string | null) => void;
  onSessionInactive?: (sessionId?: string | null) => void;
  onSessionProcessing?: (sessionId?: string | null) => void;
  onSessionNotProcessing?: (sessionId?: string | null) => void;
  // Optimistic sidebar refresh fired the instant the user submits a
  // message — lets the sidebar reorder / show a placeholder row without
  // waiting on the server's debounced `projects_updated` round-trip.
  onSessionActivityBump?: (
    projectName: string,
    sessionId: string,
    optimisticTitle?: string,
    inputId?: string,
  ) => void | (() => void);
  processingSessions?: Set<string>;
  onReplaceTemporarySession?: (sessionId?: string | null) => void;
  onNavigateToSession?: (targetSessionId: string) => void;
  onShowSettings?: () => void;
  autoExpandTools?: boolean;
  showThinking?: boolean;
  inlineThinking?: boolean;
  autoScrollToBottom?: boolean;
  sendByCtrlEnter?: boolean;
  externalMessageUpdate?: number;
  externalMessageUpdateTarget?: SessionMessagesUpdateTarget | null;
  onTaskClick?: (...args: unknown[]) => void;
  onShowAllTasks?: (() => void) | null;
  // When true, ignore session/messages and render the welcome layout:
  // centered headline + big composer in the middle of the pane.
  forceWelcome?: boolean;
  // Fired the moment the user submits their first message from welcome
  // mode so the parent can leave any legacy welcome-only state.
  onExitWelcome?: () => void;
  // Files workbench: render a quieter, narrow-panel empty state and keep the
  // composer docked to the bottom instead of using the large welcome hero.
  compact?: boolean;
  projects?: Project[];
  onStartNewSession?: (project: Project) => void;
  onSelectWorkspace?: (project: Project) => void;
  workspaceBinding?: Project | null;
  onCreateProject?: () => void;
}
