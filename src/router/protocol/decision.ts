export type RouterScenarioType =
  | "default"
  | "subagent"
  | "explicit";

export type RouterDecisionResolution =
  | "explicit"
  | "scenario"
  | "tokenSaver"
  | "custom"
  | "fallback";

export type RouterMutationsLog = {
  systemPromptSlim?: { from: number; to: number; preservedKeywords: string[] };
  toolsStripped?: { before: number; after: number; mode?: "allowlist" | "blocklist"; patterns: string[] };
  orchestrationPromptInjected?: { tier: string; chars: number };
  orchestrationActivated?: { tier: string; continued: boolean };
  asyncAgentLaunchedRewritten?: boolean;
  subagentTagStripped?: boolean;
  mediaCapabilityRerouted?: {
    required: import("../../model/protocol/multimodal.js").InputModality[];
    from: string;
    to: string;
  };
  cacheAwareSwitch?: {
    action: "kept_sticky" | "switched";
    from: string;
    to: string;
    cachedCost: number;
    prefillCost: number;
    estimatedInputTokens: number;
  };
};

export type RouterRequestPatch = Pick<
  import("../../model/protocol/canonical.js").CanonicalModelRequest,
  "messages" | "tools" | "systemPrompt"
>;

export type RouterDecision = {
  provider: string;
  model: string;
  scenarioType: RouterScenarioType;
  tokenSaverTier?: string;
  isSubagent: boolean;
  orchestrating: boolean;
  resolvedFrom: RouterDecisionResolution;
  mutations: RouterMutationsLog;
  requestPatch?: Partial<RouterRequestPatch>;
};

export type SessionRoutingState = {
  sessionId: string;
  isSubagent: boolean;
  tokenSaverTier?: string;
  stickyProvider?: string;
  stickyModel?: string;
  orchestrating: boolean;
  lastUsage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
  updatedAt: number;
};

export type RouterDecisionInputUsageHint = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
};

export type RouterDecisionInput = {
  /** Parent-bound host capability; never copied into metadata or wire. */
  resolveJudgeAccounting?: import("../provider/JudgeAccountingScope.js").JudgeAccountingResolver;
  request: import("../../model/protocol/canonical.js").CanonicalModelRequest;
  sessionId: string;
  isMainAgent: boolean;
  /** Parent model execution identity used by the direct token-saver judge path. */
  execution?: import("../../agent/modules/protocol.js").ModelExecutionContext;
  /** Cancels a pending router judge request when the enclosing turn stops. */
  abortSignal?: AbortSignal;
  metadata?: {
    lastUsage?: RouterDecisionInputUsageHint;
    explicitProvider?: string;
    explicitModel?: string;
    /** Tier from the previous turn; fed to the judge for context-aware classification. */
    previousTier?: string;
    previousProvider?: string;
    previousModel?: string;
  };
};

export type RouterExecuteContext = {
  usageMode?: import("../../model/protocol/canonical.js").CanonicalUsageMode;
  runtimeCorrelation?: import("../../agent/runtime/observation/RuntimeObservation.js").RuntimeCorrelation;
  onAttemptAccounting?: (attempt: import("../../model/protocol/accounting.js").ModelAttemptAccounting) => void;
  /** Local coverage of the facts delivered to the original accounting owner. */
  onAccountingCoverage?: (coverage: import("../../model/protocol/accounting.js").ModelInvocationAccounting["coverage"]) => void;
  sessionId: string;
  turnId: string;
  runId?: string;
  logicalCallId?: string;
  caller?: "agent" | "subagent" | "router_judge";
  subSessionId?: string;
  parentToolCallId?: string;
  workspaceId?: string;
  storageConfigVersion?: string;
  invocationLogSink?: import("../../storage/invocationStorage.js").ModelInvocationLogSink;
  projectPath?: string;
  abortSignal?: AbortSignal;
  /**
   * Optional Gateway-resolved, session-scoped fallback candidates. These
   * supplement the project router only for this execution and are tried only
   * before the primary attempt emits user-visible content.
   */
  fallbackModels?: ReadonlyArray<{ provider: string; model: string }>;
  /**
   * Optional Gateway-resolved SDK policy for this execution. It is evaluated
   * in addition to the Router's host-wide policy and cannot select a model
   * that was not otherwise routable.
   */
  managedModelPolicy?: {
    allow: readonly string[];
    deny: readonly string[];
  };
};
