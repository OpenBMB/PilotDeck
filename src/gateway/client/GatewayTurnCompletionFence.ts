import type {
  GatewayTurnCompletionFencePort,
  GatewayTurnCompletionHandle,
} from "./GatewayTurnCompletionFencePort.js";

type MutableCompletionHandle = GatewayTurnCompletionHandle & {
  controller: AbortController;
  resolve(): void;
  confirm(outcome: "normal_path_completed" | "unknown"): void;
};

/** Native in-memory completion fence for live Gateway turns. */
export class GatewayTurnCompletionFence implements GatewayTurnCompletionFencePort {
  private readonly bySession = new Map<string, MutableCompletionHandle>();

  begin(sessionKey: string, runId: string): GatewayTurnCompletionHandle {
    let resolve!: () => void;
    const done = new Promise<void>((resolveDone) => {
      resolve = resolveDone;
    });
    const controller = new AbortController();
    let confirm!: MutableCompletionHandle["confirm"];
    const confirmation = new Promise<"normal_path_completed" | "unknown">(settle => { confirm = settle; });
    const handle: MutableCompletionHandle = { runId, signal: controller.signal, done, confirmation, controller, resolve, confirm };
    this.bySession.set(sessionKey, handle);
    return handle;
  }

  isCurrent(sessionKey: string, handle: GatewayTurnCompletionHandle): boolean {
    return this.bySession.get(sessionKey) === handle;
  }

  cancel(sessionKey: string, reason?: string, runId?: string): boolean {
    const handle = this.bySession.get(sessionKey);
    if (!handle || (runId !== undefined && handle.runId !== runId)) return false;
    handle.controller.abort(reason);
    return true;
  }

  complete(sessionKey: string, handle: GatewayTurnCompletionHandle): void {
    if (this.bySession.get(sessionKey) === handle) {
      this.bySession.delete(sessionKey);
    }
    (handle as MutableCompletionHandle).resolve();
  }

  async waitForCompletion(sessionKey: string): Promise<void> {
    await this.bySession.get(sessionKey)?.done;
  }

  capture(sessionKey: string, runId: string): GatewayTurnCompletionHandle | undefined {
    const handle = this.bySession.get(sessionKey);
    return handle?.runId === runId ? handle : undefined;
  }

  settleConfirmation(handle: GatewayTurnCompletionHandle, outcome: "normal_path_completed" | "unknown"): void {
    (handle as MutableCompletionHandle).confirm(outcome);
  }
}
