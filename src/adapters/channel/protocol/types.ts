import type { ChannelAttachment, Gateway, GatewayChannelKey } from "../../../gateway/index.js";
import type { CronResultDelivery } from "../../../cron/index.js";
import type { PilotConfig } from "../../../pilot/index.js";
import type { SessionSearchPort } from "../../../session/search/SessionSearchPort.js";
import type { ChannelRuntimeStatusReporter } from "./ChannelRuntimeStatus.js";

export type ChannelLogger = {
  info?(message: string, metadata?: Record<string, unknown>): void;
  warn?(message: string, metadata?: Record<string, unknown>): void;
  error?(message: string, metadata?: Record<string, unknown>): void;
};

export type ChannelStartDeps = {
  gateway: Gateway;
  config?: PilotConfig;
  logger?: ChannelLogger;
  reportChannelStatus?: ChannelRuntimeStatusReporter;
  /** Application-selected read-only history-search capability. */
  sessionSearch?: SessionSearchPort;
  /** PilotDeck home used as the scope for channel-level history searches. */
  pilotHome?: string;
};

export type ChannelHandle = {
  /** Omitted by legacy providers; this only declares local startup readiness. */
  readiness?: { state: "ready" | "starting" | "waiting_for_login" | "failed"; reason?: string };
  stop(reason?: string): Promise<void>;
};

export type ChannelDeliveryResult = Readonly<{
  outcome: "accepted" | "delivered" | "failed" | "result_unknown" | "unsupported";
  platformMessageId?: string;
  reason?: string;
}>;

export type ChannelRegistration = Readonly<{
  id: GatewayChannelKey;
  configKey: string;
  capabilities: readonly string[];
  delivery: "legacy_boolean" | "structured";
  deduplication: { key: string; retention: string; restart: "none" | "durable" | "platform"; gaps: string };
}>;

export interface ChannelAdapter {
  readonly channelKey: GatewayChannelKey;
  readonly registration?: ChannelRegistration;
  start(deps: ChannelStartDeps): Promise<ChannelHandle>;
  deliverCronResult?(delivery: CronResultDelivery): Promise<boolean> | boolean;
  deliverCronResultWithResult?(delivery: CronResultDelivery): Promise<ChannelDeliveryResult> | ChannelDeliveryResult;
}

export type ChannelMessage = {
  sessionKey: string;
  text: string;
  projectKey?: string;
  attachments?: ChannelAttachment[];
};
