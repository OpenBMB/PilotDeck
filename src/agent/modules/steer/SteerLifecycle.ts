import type { AgentEvent } from "../../protocol/events.js";
import { proceed, type PolicyFrame } from "../../loop/plugins/internal.js";
import type { RecoveryOutcome } from "../../loop/recovery/types.js";
import { applySteerMessages } from "./applySteerMessages.js";

/** Per-run consumption boundaries; the host retains mailbox and commit ownership. */
export class SteerLifecycle {
  constructor(private readonly iteration: { read(): number; advance(): void }) {}

  async *beforeRequest(frame: PolicyFrame): AsyncGenerator<AgentEvent, RecoveryOutcome, unknown> {
    const pending = await frame.input.host?.steer?.drainSteerMessages?.() ?? [];
    yield* applySteerMessages({ ...frame.input.turn, pending, messages: frame.messages, steer: frame.input.host?.steer });
    return proceed(frame);
  }

  async *beforeComplete(frame: PolicyFrame): AsyncGenerator<AgentEvent, RecoveryOutcome, unknown> {
    const limit = frame.input.policy?.maxTurns;
    if (limit && this.iteration.read() >= limit) return proceed(frame);
    const terminal = await frame.input.host?.steer?.drainOrCloseSteerMailbox?.();
    if (!terminal?.messages.length) return proceed(frame);
    yield* applySteerMessages({ ...frame.input.turn, pending: terminal.messages, messages: frame.messages, steer: frame.input.host?.steer });
    this.iteration.advance();
    yield { type: "turn_continued", sessionId: frame.input.turn.sessionId, turnId: frame.input.turn.turnId, reason: "user_steer" };
    return { type: "retry", messages: frame.messages, finalMessage: frame.finalMessage };
  }
}
