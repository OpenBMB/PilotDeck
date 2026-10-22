import { logCaughtError } from "../../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import type { Gateway, GatewayChannelKey } from "../../../gateway/index.js";
import type { CronResultDelivery } from "../../../cron/index.js";
import type { ChannelAdapter, ChannelHandle, ChannelLogger, ChannelStartDeps } from "../protocol/ChannelAdapter.js";
import { deliverChatCronResult } from "../protocol/ImCronDelivery.js";
import { ImElicitationHelper } from "../protocol/ImElicitationHelper.js";
import { ImPermissionHelper } from "../protocol/ImPermissionHelper.js";
import { DingTalkSessionMapper } from "./DingTalkSessionMapper.js";
import { renderDingTalkEvent } from "./dingtalk-render.js";

let DingStream: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  DingStream = require("dingtalk-stream");
} catch (caughtError) {
  logCaughtError("adapters/channel/dingtalk/DingTalkChannel.callback:15", caughtError, "debug", {});
  // dingtalk-stream not installed — start() will warn
}

const MAX_MESSAGE_LENGTH = 20_000;
const WEBHOOK_RE = /^https:\/\/api\.dingtalk\.com\//;
const SESSION_WEBHOOKS_MAX = 500;
const SEEN_IDS_MAX = 2000;

export type DingTalkChannelOptions = {
  clientId?: string;
  clientSecret?: string;
  mapper?: DingTalkSessionMapper;
};

export class DingTalkChannel implements ChannelAdapter {
  readonly channelKey: GatewayChannelKey = "dingtalk";

  private readonly mapper: DingTalkSessionMapper;
  private readonly clientId: string;
  private readonly clientSecret: string;

  private gateway?: Gateway;
  private logger?: ChannelLogger;
  private client: any = null;
  private activeChats = new Set<string>();
  private readonly elicitation = new ImElicitationHelper();
  private readonly permissions = new ImPermissionHelper();
  private sessionWebhooks = new Map<string, string>();
  private seenIds = new Set<string>();

  constructor(options: DingTalkChannelOptions = {}) {
    this.mapper = options.mapper ?? new DingTalkSessionMapper();
    this.clientId = String(options.clientId ?? process.env.DINGTALK_CLIENT_ID ?? "").trim();
    this.clientSecret = String(options.clientSecret ?? process.env.DINGTALK_CLIENT_SECRET ?? "").trim();
  }

  async start(deps: ChannelStartDeps): Promise<ChannelHandle> {
    this.gateway = deps.gateway;
    this.logger = deps.logger;

    if (!DingStream) {
      this.logger?.error?.("dingtalk: dingtalk-stream not installed; run `npm install dingtalk-stream`");
      return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
    }
    if (!this.clientId || !this.clientSecret) {
      this.logger?.error?.("dingtalk: clientId and clientSecret are required");
      return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
    }

    try {
      this.client = new DingStream.DWClient({
        clientId: this.clientId,
        clientSecret: this.clientSecret,
        debug: Boolean(process.env.DINGTALK_STREAM_DEBUG),
      });

      this.client.registerAllEventListener((msg: any) => {
        void this.onDownstream(msg).catch((e: unknown) => {
          logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.start:73", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);

        });
        return { status: DingStream.EventAck.SUCCESS };
      });

      await this.client.connect();
      this.logger?.info?.("dingtalk: connected via Stream mode");
    } catch (e) {
      logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.start:81", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);

      return { readiness: { state: "failed", reason: `${this.channelKey}: startup did not acquire a usable channel; inspect startup diagnostics.` }, stop: async () => undefined };
    }

    return {
      stop: async (reason?: string) => {
        this.logger?.info?.(`dingtalk: stopping (${reason ?? "no reason"})`);
        if (this.client) {
          await this.client.disconnect();
          this.client = null;
        }
        this.sessionWebhooks.clear();
        this.seenIds.clear();
      },
    };
  }

  async deliverCronResult(delivery: CronResultDelivery): Promise<boolean> {
    return deliverChatCronResult(delivery, this.channelKey, (chatId, text) => this.sendReply(chatId, text));
  }

  private async onDownstream(msg: any): Promise<void> {
    const topic = String(msg?.headers?.topic ?? "");
    if (topic && DingStream && topic !== DingStream.TOPIC_ROBOT) return;

    let data: Record<string, unknown>;
    try {
      data = JSON.parse(msg.data) as Record<string, unknown>;
    } catch (caughtError) {
      logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.onDownstream:110", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", {});
      return;
    }

    const msgId = String(data.msgId ?? data.messageId ?? msg.headers?.messageId ?? randomUUID());
    if (this.seenIds.has(msgId)) return;
    this.seenIds.add(msgId);
    if (this.seenIds.size > SEEN_IDS_MAX) {
      const first = this.seenIds.values().next().value;
      if (first) this.seenIds.delete(first as string);
    }

    const text = this.extractText(data);
    if (!text.trim()) return;

    const conversationId = String(data.conversationId ?? "");
    const senderId = String(data.senderId ?? "");
    const chatId = conversationId || senderId;
    if (!chatId) return;

    const webhook = String(data.sessionWebhook ?? "");
    if (webhook && WEBHOOK_RE.test(webhook)) {
      this.rememberWebhook(chatId, webhook);
    }

    if (this.elicitation.hasPending(chatId) && this.gateway) {
      try {
        const confirmation = await this.elicitation.answer(chatId, text.trim(), this.gateway);
        if (confirmation) await this.sendReply(chatId, confirmation);
      } catch (e) {
        logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.onDownstream:139", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);

      }
      return;
    }

    if (this.permissions.hasPending(chatId) && this.gateway) {
      let answerToken: number | undefined;
      try {
        const answer = await this.permissions.answerWithState(chatId, text.trim(), this.gateway);
        answerToken = answer?.answerToken;
        if (answer?.text) {
          const confirmationDelivered = await this.sendReply(chatId, answer.text);
          if (!confirmationDelivered) {
            this.permissions.releaseAnswer(chatId, answer.answerToken);
            return;
          }
          if (!answer.canAdvance && !answer.retryPrompt) return;
          const nextPrompt = this.permissions.takeNextPrompt(chatId, answer.answerToken);
          if (nextPrompt) {
            const nextPromptRequestId = this.permissions.getPromptRequestId(chatId, answer.answerToken);

            const delivered = await this.sendReply(chatId, nextPrompt);
            this.permissions.confirmNextPrompt(chatId, delivered, nextPromptRequestId, answer.answerToken);
          }
        }
      } catch (e) {
        logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.onDownstream:165", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);
        if (answerToken !== undefined) this.permissions.releaseAnswer(chatId, answerToken);

      }
      return;
    }

    if (this.activeChats.has(chatId)) {
      this.logger?.info?.(`dingtalk: chat ${chatId} already active, skipping`);
      return;
    }

    const mapped = this.mapper.resolve({ chatId, text });
    if (mapped.command === "new" && !mapped.message) {
      await this.sendReply(chatId, "已创建新会话。");
      return;
    }
    if (!mapped.message) return;

    this.activeChats.add(chatId);
    try {
      await this.processMessage(chatId, mapped.sessionKey, mapped.message);
    } finally {
      this.activeChats.delete(chatId);
    }
  }

  private extractText(data: Record<string, unknown>): string {
    const t = data.text;
    if (t && typeof t === "object" && "content" in (t as object)) {
      return String((t as { content?: string }).content ?? "").trim();
    }
    if (typeof t === "string") return t.trim();

    const rich = (data.richText ?? data.rich_text) as unknown;
    if (Array.isArray(rich)) {
      const parts = rich
        .filter((x): x is Record<string, unknown> => x != null && typeof x === "object")
        .map((x) => String(x.text ?? ""))
        .filter(Boolean);
      return parts.join(" ").trim();
    }
    return "";
  }

  private rememberWebhook(chatId: string, url: string): void {
    if (this.sessionWebhooks.size >= SESSION_WEBHOOKS_MAX) {
      const k = this.sessionWebhooks.keys().next().value;
      if (k) this.sessionWebhooks.delete(k);
    }
    this.sessionWebhooks.set(chatId, url);
  }

  private async processMessage(chatId: string, sessionKey: string, message: string): Promise<void> {
    if (!this.gateway) return;

    let replyText = "";
    try {
      for await (const event of this.gateway.submitTurn({
        sessionKey,
        channelKey: "dingtalk",
        message,
      })) {
        if (event.type === "elicitation_request") {
          const questionText = this.elicitation.capture(chatId, sessionKey, event);
          await this.sendReply(chatId, questionText);
          continue;
        }
        if (event.type === "permission_request") {
          const questionText = this.permissions.capture(chatId, sessionKey, event);
          if (questionText) this.permissions.confirmInitialPrompt(chatId, await this.sendReply(chatId, questionText), event.requestId);
          continue;
        }
        const fragment = renderDingTalkEvent(event);
        if (fragment != null) replyText += fragment;
      }
    } catch (e) {
      logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.processMessage:241", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", { sessionId: sessionKey }, this.logger);

      replyText = "处理消息时发生错误，请重试。";
    }

    this.elicitation.clear(chatId);
    this.permissions.clearAfterTurn(chatId);
    const finalText = replyText.trim();
    if (finalText) {
      await this.sendReply(chatId, finalText);
    }
  }

  private async sendReply(chatId: string, text: string): Promise<boolean> {
    const sessionWebhook = this.sessionWebhooks.get(chatId);
    if (!sessionWebhook) {
      this.logger?.warn?.(`dingtalk: no sessionWebhook for chat ${chatId}, cannot send`);
      return false;
    }
    if (!WEBHOOK_RE.test(sessionWebhook)) {
      this.logger?.warn?.(`dingtalk: sessionWebhook for ${chatId} failed origin check`);
      return false;
    }

    const payload = {
      msgtype: "markdown",
      markdown: {
        title: "Reply",
        text: text.slice(0, MAX_MESSAGE_LENGTH),
      },
    };

    try {
      const res = await fetch(sessionWebhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.text();
        this.logger?.error?.(`dingtalk: sendReply HTTP ${res.status}: ${body.slice(0, 200)}`);
        return false;
      }
      return true;
    } catch (e) {
      logCaughtError("adapters/channel/dingtalk/DingTalkChannel.DingTalkChannel.sendReply:285", e, () => e instanceof Error && (e.name === "AbortError" || e.name === "SidecarAbortError") ? "debug" : "error", {}, this.logger);

      return false;
    }
  }
}
