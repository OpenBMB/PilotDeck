/** 在宿主持久化前补齐时间线坐标；与实时事件共用同一个 turn 分配器。 */
import type { AgentLoopHost } from "../loop/AgentLoopInput.js";
import type { TurnTimeline } from "./TurnTimeline.js";

/** 统一适配宿主的所有消息保存入口；调用方只提供本次 turn 的时间线。 */
export function withTurnTimeline(
  host: AgentLoopHost | undefined,
  timeline: TurnTimeline,
): AgentLoopHost & { persistence: NonNullable<AgentLoopHost["persistence"]> } {
  return {
    ...host,
    persistence: withTimelinePersistence(host?.persistence, timeline),
    steer: withTimelineSteer(host?.steer, timeline),
  };
}

/** steer 使用独立的宿主提交接口，但与普通消息共享时间线坐标。 */
function withTimelineSteer(
  steer: AgentLoopHost["steer"],
  timeline: TurnTimeline,
): AgentLoopHost["steer"] {
  if (!steer) return steer;
  return {
    ...steer,
    ...(steer.commitSteerMessage ? { commitSteerMessage: async (itemId, message) => {
      timeline.message(message);
      const committed = await steer.commitSteerMessage!(itemId, message);
      timeline.message(committed.message);
      return committed;
    } } : {}),
    ...(steer.persistSteerMessage ? { persistSteerMessage: async (itemId, message) => {
      timeline.message(message);
      const canonical = await steer.persistSteerMessage!(itemId, message);
      if (canonical) timeline.message(canonical);
      return canonical;
    } } : {}),
  };
}

function withTimelinePersistence(
  persistence: AgentLoopHost["persistence"],
  timeline: TurnTimeline,
): NonNullable<AgentLoopHost["persistence"]> {
  return {
    ...persistence,
    ...(persistence?.commitMessage ? { commitMessage: async (message, operationId) => {
      timeline.message(message);
      return persistence.commitMessage!(message, operationId);
    } } : {}),
    onCompactPersisted: async (compact) => {
      if (compact.boundary.kind === "compact" && "compactMetadata" in compact.boundary) {
        const metadata = compact.boundary.compactMetadata;
        if (metadata.compactionId) metadata.timeline = timeline.position(`compact:${metadata.compactionId}`);
      }
      await persistence?.onCompactPersisted?.(compact);
    },
    onDurableMessage: async (message) => {
      timeline.message(message);
      await persistence?.onDurableMessage?.(message);
    },
  };
}
