import type { ToolRegistry } from "../../tool/index.js";
import { tool } from "./tools.js";

type CollectResult = () => Promise<string>;

/** One isolated command per worker. Fast commands return normally. A longer
 * command can be collected later, without preventing delivery of new guidance. */
export class WorkerCommand {
  private current?: {
    result: Promise<CollectResult>;
    controller: AbortController;
  };
  private interrupt?: () => void;
  constructor(private workerSignal: AbortSignal) {}

  wake() {
    this.interrupt?.();
  }
  get pending() {
    return !!this.current;
  }

  async start(run: (signal: AbortSignal) => Promise<CollectResult>) {
    if (this.current)
      throw new Error("Collect the previous command with wait_command first.");
    const controller = new AbortController();
    const signal = AbortSignal.any([this.workerSignal, controller.signal]);
    const job = {
      controller,
      result: run(signal).catch(
        (e) => async () => "Command failed: " + String(e),
      ),
    };
    this.current = job;
    return this.wait(5000);
  }
  private async wait(timeout?: number) {
    const job = this.current;
    if (!job) return "No outstanding command.";
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const finished = await Promise.race([
        job.result.then((result) => ({ result })),
        new Promise<undefined>((resolve) => {
          this.interrupt = () => resolve(undefined);
          if (timeout) timer = setTimeout(this.interrupt, timeout);
        }),
      ]);
      if (!finished)
        return "Command still pending. Use wait_command to collect its result before finishing.";
      this.current = undefined;
      if (job.controller.signal.aborted || this.workerSignal.aborted)
        return "Command cancelled.";
      // Apply command output only while a serialized worker tool owns the workspace.
      return await finished.result();
    } finally {
      clearTimeout(timer);
      this.interrupt = undefined;
    }
  }
  register(registry: ToolRegistry) {
    registry.register(
      tool(
        "wait_command",
        "Wait for the current command or a coordinator update. Collect the command output.",
        {},
        [],
        async () => this.wait(),
      ),
    );
    registry.register(
      tool(
        "cancel_command",
        "Stop the current sandbox command and collect its result.",
        {},
        [],
        async () => {
          this.current?.controller.abort();
          return this.wait();
        },
      ),
    );
  }
  async close() {
    this.current?.controller.abort();
    this.wake();
    await this.current?.result;
  }
}
