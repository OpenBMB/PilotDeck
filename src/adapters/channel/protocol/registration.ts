import type { ChannelAdapter, ChannelRegistration } from "./types.js";
import { validateModuleAssembly } from "../../../composition/moduleAssembly.js";

const configKeys: Record<string, string> = { wecom_callback: "wecomCallback", api_server: "apiServer" };
const inboundDedup: Record<string, readonly [string, string]> = {
  feishu: ["event_id / message_id", "Bounded in-memory seenEvents; missing IDs use a generated fallback"],
  wecom: ["msgid / inbound req_id", "In-memory TTL and maximum-size seenMessages"],
  dingtalk: ["msgId / messageId", "Bounded in-memory seenIds; missing IDs use randomUUID"],
  whatsapp: ["bridge message id", "In-memory seenIds cleared on start"],
  bluebubbles: ["message guid", "In-memory seenGuids cleared on start"],
  email: ["IMAP UID", "In-memory seenUids and server unseen flags; mailbox UID validity is not a cross-restart receipt"],
  webhook: ["delivery id", "In-memory TTL seenDeliveries"],
  weixin: ["platform cursor", "Saved polling cursor; no per-message durable dedup ledger"],
};

/** Legacy guarantees are explicit until a provider declares stronger evidence. */
export function channelRegistration(channel: ChannelAdapter): ChannelRegistration {
  const selected = channel.registration ?? {
    id: channel.channelKey, configKey: configKeys[channel.channelKey] ?? channel.channelKey,
    capabilities: [...(channel.deliverCronResult ? ["cron-text"] : []), ...(channel.channelKey === "feishu" ? ["webhook"] : [])],
    delivery: channel.deliverCronResultWithResult ? "structured" : "legacy_boolean",
    deduplication: { key: inboundDedup[channel.channelKey]?.[0] ?? "No adapter-owned duplicate filter declared",
      retention: inboundDedup[channel.channelKey]?.[1] ?? "No adapter-owned retention guarantee",
      restart: "none", gaps: "Provider-local filtering is not a durable cross-restart deduplication guarantee." },
  } satisfies ChannelRegistration;
  if (selected.id !== channel.channelKey || !selected.configKey.trim()) throw new Error("Channel registration identity mismatch.");
  if (typeof channel.start !== "function") throw new Error("Channel start capability is missing.");
  if (selected.delivery === "structured" && !channel.deliverCronResultWithResult) throw new Error("Structured channel delivery capability is missing.");
  validateModuleAssembly([{
    moduleId: `channel:${selected.id}`, instanceId: selected.id, contract: "ChannelAdapter", contractVersion: "1",
    implementationId: channel.constructor.name || selected.id, scope: { kind: "process", id: selected.id }, instancePolicy: "single",
    provides: [{ port: "channel", version: "1", methods: ["start", ...(channel.deliverCronResult ? ["deliverCronResult"] : []),
      ...(channel.deliverCronResultWithResult ? ["deliverCronResultWithResult"] : [])], capabilities: selected.capabilities }],
    requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "pilotdeckServer",
    state: [{ entity: "channel", field: "handle", kind: "ephemeral", source: "Original adapter start result", revision: "exact handle identity", persistenceOwner: "Adapter-specific mapper persistence only" }],
    lifecycle: { activate: "Host validates selection before start.", ready: "Adapter readiness or legacy local start completion; not platform delivery.",
      stopAccepting: "Host seals channel operations and delivery.", drain: "Host awaits admitted startup, replacement, stop and cron delivery.", dispose: "Original handle.stop.", rollback: "Stop failed candidate; restore previous adapter only after confirmed stop." },
    observation: { tracking: "runtime-record", producer: "pilotdeckServer", entities: ["channel", "channel.delivery"], queryScope: "Host project namespace $project.",
      gaps: "Process-local; legacy boolean only establishes local acceptance. Platform delivery and durable inbound dedup are not inferred." },
  }]);
  return selected;
}
