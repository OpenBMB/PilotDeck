import { randomUUID } from "node:crypto";
import { isAbsolute, resolve } from "node:path";
import type { BeginPluginDeletionInput, BeginPluginDeletionResult, FinishPluginDeletionInput,
  FinishPluginDeletionResult, PluginDeletionCaller } from "../gateway/protocol/types.js";

type Target = Readonly<{ pluginName: string; pluginPath: string; operationId?: string }>;
type Binding = Readonly<{
  projectKey: string;
  runtime: object;
  /** Actual registry-local plugin revision, supplied by the original owner. */
  pluginGeneration: number;
}>;
type Outcome = "deleted" | "cancelled";

export type PluginDeletionOwnerFence = Readonly<{
  bindings: readonly Binding[];
  /** Joins original contribution leases and their disposers; rejects on uncertain cleanup. */
  drain(): Promise<void>;
  /** Reconciles files/configuration before reopening admission. Rejection retains the fence. */
  finish(outcome: Outcome): Promise<void>;
}>;

export type PluginDeletionPermit = Readonly<{ permitId: string; target: Target; bindings: readonly Binding[] }>;
type Entry = {
  target: Target;
  state: "sealing" | "draining" | "permitted" | "finishing" | "released" | "result_unknown";
  owner?: PluginDeletionOwnerFence;
  permit?: PluginDeletionPermit;
  finishOutcome?: Outcome;
  finishPromise?: Promise<void>;
};

function refusal(message: string, code = "result_unknown"): Error {
  return Object.assign(new Error(message), { code });
}

/** Exact owner references stay private to this process. */
export class PluginDeletionBarrier {
  private readonly targets = new Map<string, Entry>();
  private readonly permits = new Map<string, Entry>();

  constructor(private readonly seal: (target: Target) => PluginDeletionOwnerFence) {}

  async acquire(input: Target): Promise<PluginDeletionPermit> {
    if (!/^[a-zA-Z0-9_-]+$/.test(input.pluginName) || !isAbsolute(input.pluginPath)) {
      throw refusal("A plugin name and absolute owner-resolved path are required.", "invalid_params");
    }
    const target = Object.freeze({ pluginName: input.pluginName, pluginPath: resolve(input.pluginPath),
      ...(input.operationId ? { operationId: input.operationId } : {}) });
    const key = target.pluginPath;
    if (this.targets.has(key)) throw refusal("Plugin deletion is already fenced.");
    const entry: Entry = { target, state: "sealing" };
    this.targets.set(key, entry);
    try {
      // The adapter must synchronously seal every relevant owner and new runtime publication.
      // Failure may be partial, so never automatically reopen on acquisition rejection.
      entry.owner = this.seal(target);
      const bindings = Object.freeze(entry.owner.bindings.map(binding => {
        if (!binding.projectKey || !binding.runtime || typeof binding.runtime !== "object"
          || !Number.isSafeInteger(binding.pluginGeneration) || binding.pluginGeneration < 0) {
          throw refusal("Original plugin runtime binding is unavailable.");
        }
        return Object.freeze({ projectKey: binding.projectKey, runtime: binding.runtime,
          pluginGeneration: binding.pluginGeneration });
      }));
      if (!bindings.length) throw refusal("No original plugin runtime coverage was established.");
      entry.state = "draining";
      await entry.owner.drain();
      const permit = Object.freeze({ permitId: randomUUID(), target, bindings });
      entry.permit = permit;
      entry.state = "permitted";
      this.permits.set(permit.permitId, entry);
      return permit;
    } catch (cause) {
      entry.state = "result_unknown";
      throw Object.assign(refusal("Plugin contribution drain is unconfirmed; preserve files and admission fence."), { cause });
    }
  }

  finish(permit: PluginDeletionPermit, outcome: Outcome): Promise<void> {
    const entry = this.permits.get(permit.permitId);
    if (!entry || entry.permit !== permit || (outcome !== "deleted" && outcome !== "cancelled")) {
      return Promise.reject(refusal("Foreign or invalid plugin deletion permit."));
    }
    if (entry.finishPromise) {
      return outcome === entry.finishOutcome ? entry.finishPromise
        : Promise.reject(refusal("Plugin deletion outcome conflicts with its original completion."));
    }
    entry.finishOutcome = outcome;
    entry.state = "finishing";
    entry.finishPromise = Promise.resolve().then(() => entry.owner!.finish(outcome)).then(() => {
      entry.state = "released";
      this.targets.delete(entry.target.pluginPath);
    }, cause => {
      entry.state = "result_unknown";
      throw Object.assign(refusal("Plugin deletion reconciliation failed; admission remains fenced."), { cause });
    });
    return entry.finishPromise;
  }
}

/** Joins retries before invoking owners and binds opaque tokens to the original caller. */
export class PluginDeletionTransactions {
  private readonly operations = new Map<object, Map<string, {
    input: BeginPluginDeletionInput;
    begin: Promise<BeginPluginDeletionResult>;
    permit?: PluginDeletionPermit;
  }>>();

  constructor(private readonly barrier: PluginDeletionBarrier) {}

  begin(input: BeginPluginDeletionInput, caller: PluginDeletionCaller): Promise<BeginPluginDeletionResult> {
    if (!input || input.version !== 1 || typeof input.operationId !== "string"
      || !/^[a-zA-Z0-9_-]{1,128}$/.test(input.operationId)
      || typeof input.pluginName !== "string" || typeof input.pluginPath !== "string") {
      return Promise.resolve({ version: 1, status: "result_unknown", reason: "Invalid deletion version or parameters." });
    }
    let operations = this.operations.get(caller.scope);
    if (!operations) this.operations.set(caller.scope, operations = new Map());
    const previous = operations.get(input.operationId);
    if (previous) {
      return previous.input.pluginName === input.pluginName && previous.input.pluginPath === input.pluginPath
        ? previous.begin : Promise.resolve({ version: 1, status: "result_unknown", reason: "Operation target conflicts." });
    }
    let complete!: (result: BeginPluginDeletionResult) => void;
    const entry = { input: Object.freeze({ ...input }), begin: new Promise<BeginPluginDeletionResult>(done => { complete = done; }),
      permit: undefined as PluginDeletionPermit | undefined };
    operations.set(input.operationId, entry);
    void this.barrier.acquire(entry.input).then(permit => {
      entry.permit = permit;
      complete({ version: 1, status: "permitted", operationId: input.operationId,
        permitId: permit.permitId, ...permit.target });
    }, error => complete({ version: 1, status: "result_unknown",
      reason: error instanceof Error ? error.message : "Deletion ownership is unknown." }));
    return entry.begin;
  }

  async finish(input: FinishPluginDeletionInput, caller: PluginDeletionCaller): Promise<FinishPluginDeletionResult> {
    const entry = input?.version === 1 ? this.operations.get(caller.scope)?.get(input.operationId) : undefined;
    if (!entry?.permit || entry.permit.permitId !== input.permitId) {
      return { version: 1, status: "result_unknown", reason: "Foreign, stale or unconfirmed deletion permit." };
    }
    try {
      await this.barrier.finish(entry.permit, input.outcome);
      return { version: 1, status: "released" };
    } catch (error) {
      return { version: 1, status: "result_unknown", reason: error instanceof Error ? error.message : "Reconciliation failed." };
    }
  }
}
