import { setTimeout as sleep } from "node:timers/promises";
import type { AgentTurnCapabilities } from "../loop/AgentTurnCapabilities.js";
import type { AgentEvent } from "../protocol/events.js";
import { logLoopCatch } from "../loop/catchLogging.js";

const TOOL_EVENT_PUMP_INTERVAL_MS = 500;

/** Yield control periodically so callers can drain progress events while an operation runs. */
export function waitForEventPump<T>(completion: Promise<T>): Promise<T | void> {
  return Promise.race([completion, sleep(TOOL_EVENT_PUMP_INTERVAL_MS)]);
}

/** 等待异步操作并排空能力事件；时间线与最终事件仍由 AgentLoop 负责。 */
export class AgentEventPump {
  constructor(private readonly events: Pick<AgentTurnCapabilities["events"], "drain">) { }

  /** 压缩摘要请求等待期间持续转发进度；完成后先排空事件，再返回结果或抛出异常。 */
  async *awaitCompactionWithEvents<T>(operation: Promise<T>): AsyncGenerator<AgentEvent, T, unknown> {
    let settled = false;
    const completion = operation.then(
      value => ({ ok: true as const, value }),
      error => {
        logLoopCatch("agent-event-pump:compaction", error, "warn");
        return { ok: false as const, error };
      },
    ).finally(() => { settled = true; });
    try {
      while (!settled) {
        yield* this.drainEventBuffer();
        await waitForEventPump(completion);
      }
      yield* this.drainEventBuffer();
      const result = await completion;
      if (!result.ok) throw result.error;
      return result.value;
    } finally {
      await completion;
    }
  }

  /** 取走能力模块积累的事件，由外层 run 统一补时间线后交给消费者。 */
  *drainEventBuffer(): Generator<AgentEvent> {
    const events = this.events.drain?.() ?? [];
    for (const event of events) {
      yield event;
    }
  }
}
