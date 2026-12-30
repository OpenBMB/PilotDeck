import type { CatalogProviderProtocol } from "../../../../../shared/catalogProviders";

export type V2Provider = {
  protocol?: CatalogProviderProtocol;
  url?: string;
  apiKey?: string;
  headers?: Record<string, string>;
  models?: Record<string, Record<string, unknown> | null>;
  cacheAffinity?: import("../../../../../../../src/model/cache/CacheAffinity.js").CacheAffinityConfig;
  retry?: {
    requestMaxRetries?: number;
    streamMaxRetries?: number;
    streamIdleTimeoutMs?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
  };
};

export type PilotDeckConfig = {
  approval?: { model?: string };
  runtime?: { python?: { enabled?: boolean } };
  agent?: {
    model?: string;
    maxContextTokens?: number;
    subagents?: { default?: string };
  };
  model?: {
    providers?: Record<string, V2Provider>;
  };
  memory?: {
    enabled?: boolean;
    model?: string;
    autoIndexIntervalMinutes?: number;
    autoDreamIntervalMinutes?: number;
  };
  alwaysOn?: {
    enabled?: boolean;
    trigger?: {
      enabled?: boolean;
      tickIntervalMinutes?: number;
      cooldownMinutes?: number;
      dailyBudget?: number;
      heartbeatStaleSeconds?: number;
      recentUserMsgMinutes?: number;
      preferChannel?: string;
    };
    dormancy?: {
      enabled?: boolean;
      debounceMs?: number;
      ignoreGlobs?: string[];
    };
    workspace?: {
      gitWorktreeBaseDir?: string;
      snapshotBaseDir?: string;
      snapshotMaxBytes?: number;
      maxPlansPerCycle?: number;
      gitLfs?: boolean;
    };
    execution?: {
      maxTurns?: number;
      maxToolCalls?: number;
      timeoutMinutes?: number;
    };
    projects?: Record<string, { enabled?: boolean }>;
  };
  cron?: {
    enabled?: boolean;
    timezone?: string;
    maxConcurrentRuns?: number;
  } | null;
  tools?: {
    videoGeneration?: import("../../../../../../../src/pilot/config/videoGenerationConfig.js").VideoGenerationConfig;
    imageGeneration?: import("../../../../../../../src/pilot/config/imageGenerationConfig.js").ImageGenerationConfig;
    webSearch?: import("../../../../../../../src/pilot/config/webSearchConfig.js").WebSearchConfig;
  };
  gateway?: {
    enabled?: boolean;
    home?: string;
  };
  proxy?: {
    url?: string;
    noProxy?: string;
  };
  webui?: {
    runtime?: {
      host?: string;
      serverPort?: number;
      vitePort?: number;
      apiTimeoutMs?: number;
      logRetentionDays?: number;
      databasePath?: string;
      workspacesRoot?: string;
      generalWorkspaceDirectory?: string;
      generalWorkspaceId?: string;
    };
    officePreview?: {
      service?: "builtin" | "libreoffice" | string;
      binaryPath?: string;
    };
  };
  customEnv?: Record<string, string>;
  router?: {
    enabled?: boolean;
    scenarios?: Record<string, string>;
    zeroUsageRetry?: {
      enabled?: boolean;
      maxAttempts?: number;
    };
    transientRetry?: {
      enabled?: boolean;
      maxAttempts?: number;
      baseDelayMs?: number;
      maxDelayMs?: number;
    };
    autoOrchestrate?: {
      enabled?: boolean;
      triggerTiers?: string[];
      slimSystemPrompt?: boolean;
    };
    stats?: {
      enabled?: boolean;
      modelPricing?: Record<
        string,
        {
          input?: number;
          output?: number;
          cacheRead?: number;
          unit?: "$/百万 Token" | "¥/百万 Token";
        }
      >;
    };
    tokenSaver?: {
      enabled?: boolean;
      defaultTier?: string;
      judgeTimeoutMs?: number;
      rules?: string[];
      subagent?: {
        policy?: string;
      };
      judge?: string;
      tiers?: Record<
        string,
        { model?: string; label?: string; description?: string }
      >;
    };
  };
};
