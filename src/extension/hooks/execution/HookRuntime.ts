import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { RuntimeObservation } from "../../../agent/runtime/observation/RuntimeObservation.js";
import { validatePortAssembly } from "../../../composition/portAssembly.js";
import type { PilotDeckHookEffect, PilotDeckLifecycleError } from "../../../lifecycle/protocol/effects.js";
import { matchHookMatcher } from "../config/matchHook.js";
import { matchHookCondition } from "../config/matchHookCondition.js";
import type { PilotDeckHookEvent } from "../protocol/events.js";
import { copyHookExecutionIdentity, type HookExecutionIdentity, type PilotDeckHookInput } from "../protocol/input.js";
import type { PilotDeckHookOutput, PilotDeckHookSyncOutput } from "../protocol/output.js";
import type { PilotDeckHookCommand, PilotDeckHooksSettings } from "../protocol/settings.js";
import { CommandHookExecutor, PILOTDECK_SESSION_END_HOOK_TIMEOUT_MS } from "./CommandHookExecutor.js";
import { PromptHookExecutor } from "./PromptHookExecutor.js";
import { HttpHookExecutor } from "./HttpHookExecutor.js";
import { AgentHookExecutor } from "./AgentHookExecutor.js";
import {
  AsyncHookRegistry,
  type AsyncHookCompletion,
  type PendingAsyncHookDescriptor,
} from "./AsyncHookRegistry.js";
import { CallbackHookExecutor } from "./CallbackHookExecutor.js";
import {
  HookExecutionEventBus,
  type HookExecutionEventSubscription,
  type PilotDeckHookExecutionEvent,
  type PilotDeckHookExecutionEventHandler,
} from "../events/HookExecutionEventBus.js";

export type HookRuntimeRunInput = {
  event: PilotDeckHookEvent;
  hookInput: PilotDeckHookInput;
  matchQuery?: string;
  cwd: string;
  env?: NodeJS.ProcessEnv;
  signal?: AbortSignal;
  execution?: HookExecutionIdentity;
};

export type HookRuntimeRunResult = {
  effects: PilotDeckHookEffect[];
  events: PilotDeckHookExecutionEvent[];
  blockingErrors: PilotDeckLifecycleError[];
  nonBlockingErrors: PilotDeckLifecycleError[];
  pendingAsyncHooks: PendingAsyncHookDescriptor[];
};

export type HookRuntimeState = "active" | "draining" | "disposed";

/** Default-absent bridge for a Gateway-owned SDK deferred-hook registry. */
export type AsyncHookRegistrationHandler = (input: {
  hookName: string;
  hookEvent: PilotDeckHookEvent;
  invocationId: string;
  timeoutMs?: number;
}) => void;

export class HookRuntime {
  private readonly eventBus: HookExecutionEventBus;
  private readonly ownsEventBus: boolean;

  constructor(
    private readonly settings: PilotDeckHooksSettings = {},
    private readonly commandExecutor = new CommandHookExecutor(),
    eventBus?: HookExecutionEventBus,
    private readonly asyncRegistry = new AsyncHookRegistry(),
    private readonly promptExecutor = new PromptHookExecutor(),
    private readonly httpExecutor = new HttpHookExecutor(),
    private readonly agentExecutor = new AgentHookExecutor(),
    private readonly callbackExecutor = new CallbackHookExecutor(),
    private readonly onAsyncHookRegistered?: AsyncHookRegistrationHandler,
  ) {
    for (const [name, executor] of Object.entries({ commandExecutor, promptExecutor, httpExecutor, agentExecutor, callbackExecutor })) {
      validatePortAssembly({ contract: "HookExecutor", version: "1", implementationId: name,
        owner: "HookRuntime", scope: { kind: "session", id: `hook-runtime:${randomUUID()}` }, port: executor, methods: ["execute"],
        lifecycle: { activate: "Select original executor before hook dispatch.", ready: "Required execute method validated.",
          stopAccepting: "HookRuntime seals admission.", drain: "HookRuntime waits for admitted executions and async registrations.",
          dispose: "Callback and async registry owners release their original resources.", rollback: "Caller retains injected executors; no external work starts during validation." },
        entities: ["hook.execution"], gaps: "Original execution is observed through ambient host sink; external hook effects and pending async completion are not business receipts." });
    }
    this.eventBus = eventBus ?? new HookExecutionEventBus();
    this.ownsEventBus = eventBus === undefined;
  }

  private state: HookRuntimeState = "active";
  private inFlight = 0;
  private nextAsyncHookId = 0;
  private drainPromise?: Promise<void>;
  private resolveDrain?: () => void;
  private readonly runContext = new AsyncLocalStorage<{ active: boolean }>();
  private runTail: Promise<void> = Promise.resolve();

  get lifecycleState(): HookRuntimeState {
    return this.state;
  }

  /**
   * Expose the {@link CallbackHookExecutor} so the caller can register
   * per-process callbacks (e.g. the gateway's interactive permission
   * hook) before the runtime starts dispatching events.
   */
  getCallbackExecutor(): CallbackHookExecutor {
    return this.callbackExecutor;
  }

  /**
   * Subscribe to volatile hook execution transitions for this runtime.
   * Consumers own the returned registration at their exact session scope.
   */
  subscribeExecutionEvents(handler: PilotDeckHookExecutionEventHandler): HookExecutionEventSubscription {
    this.assertActive("subscribe to hook execution events");
    return this.eventBus.subscribe(handler);
  }

  /** Stop new callback registrations and wait for callback executions to drain. */
  dispose(): Promise<void> {
    if (this.runContext.getStore()?.active) {
      return Promise.reject(new Error("Cannot dispose hook runtime from a reentrant handler."));
    }
    if (this.drainPromise && this.state === "draining") return this.drainPromise;
    if (this.state === "disposed") return Promise.resolve();
    this.state = "draining";
    this.drainPromise = (async () => {
      try {
        await this.callbackExecutor.dispose();
        if (this.inFlight > 0) {
          await new Promise<void>((resolve) => {
            this.resolveDrain = resolve;
          });
        }
        await this.asyncRegistry.dispose();
        if (this.ownsEventBus) this.eventBus.dispose();
      } finally {
        this.state = "disposed";
        this.resolveDrain = undefined;
      }
    })();
    return this.drainPromise;
  }

  async run(input: HookRuntimeRunInput): Promise<HookRuntimeRunResult> {
    this.assertActive("run hooks");
    if (this.runContext.getStore()?.active) {
      throw new Error("Cannot run hooks from a reentrant handler on the same runtime.");
    }
    const execution = copyHookExecutionIdentity(input.execution, input.hookInput);
    const admittedInput = { ...input, hookInput: structuredClone(input.hookInput), ...(execution ? { execution } : {}) };
    const observation = RuntimeObservation.current()?.child({ sessionId: input.hookInput.sessionId,
      ...(execution ? { turnId: execution.turnId, runId: execution.runId, parentOperationId: execution.operationId,
        requestId: execution.requestId } : {}) });
    const previous = this.runTail;
    let release!: () => void;
    this.runTail = new Promise<void>(resolve => { release = resolve; });
    this.inFlight += 1;
    try {
      await previous;
      this.assertActive("run hooks");
      const context = { active: true };
      return await this.runContext.run(context, async () => {
        try {
          return observation ? await observation.run(() => this.runActive(admittedInput)) : await this.runActive(admittedInput);
        } finally {
          context.active = false;
        }
      });
    } finally {
      release();
      this.inFlight -= 1;
      if (this.state === "draining" && this.inFlight === 0) {
        this.resolveDrain?.();
        this.resolveDrain = undefined;
      }
    }
  }

  private async runActive(input: HookRuntimeRunInput): Promise<HookRuntimeRunResult> {
    const effects: PilotDeckHookEffect[] = [];
    const events: PilotDeckHookExecutionEvent[] = [];
    const blockingErrors: PilotDeckLifecycleError[] = [];
    const nonBlockingErrors: PilotDeckLifecycleError[] = [];
    const pendingAsyncHooks: PendingAsyncHookDescriptor[] = [];

    for (const { matcher, hook } of this.matchHooks(input)) {
      if (input.signal?.aborted || this.state !== "active") break;
      const hookName = matcher.pluginName ? `${matcher.pluginName}:${hook.type}` : hook.type;
      const invocationId = randomUUID();
      const observation = RuntimeObservation.current()?.child({ operationId: invocationId });
      const observe = (phase: "started" | "confirmed" | "failed" | "result_unknown", action: string) => observation?.record("lifecycle", "hook.execution", {
        entityChange: { entity: { type: "hook.execution", id: invocationId, owner: "HookRuntime", scope: "session" }, phase, action },
      });
      const started: PilotDeckHookExecutionEvent = {
        type: "started",
        sessionId: input.hookInput.sessionId,
        hookName,
        hookEvent: input.event,
      };
      events.push(started);
      this.eventBus.emit(started);
      observe("started", "execute");
      let result: Awaited<ReturnType<HookRuntime["executeHook"]>>;
      try { result = await this.executeHook(hook, input, matcher.pluginRoot); }
      catch (error) { observe("result_unknown", "execute"); throw error; }
      observe(result.output.type === "async" || result.outcome === "timeout" || result.outcome === "cancelled" ? "result_unknown"
        : result.outcome === "non_blocking_error" ? "failed" : "confirmed", "response");
      const response: PilotDeckHookExecutionEvent = {
        type: "response",
        sessionId: input.hookInput.sessionId,
        hookName,
        hookEvent: input.event,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        outcome: result.outcome,
        ...(result.output.type === "async" && result.output.invocationId
          ? { asyncInvocationId: result.output.invocationId }
          : {}),
        ...(result.output.type === "async" && result.output.timeoutMs !== undefined
          ? { asyncTimeoutMs: result.output.timeoutMs }
          : {}),
      };
      events.push(response);
      this.eventBus.emit(response);

      if (result.output.type === "async") {
        if (result.output.invocationId && this.onAsyncHookRegistered) {
          this.onAsyncHookRegistered({
            hookName,
            hookEvent: input.event,
            invocationId: result.output.invocationId,
            ...(result.output.timeoutMs !== undefined ? { timeoutMs: result.output.timeoutMs } : {}),
          });
        } else {
          const registration = this.asyncRegistry.register({
            id: `${hookName}:${++this.nextAsyncHookId}`,
            startedAt: new Date(),
            hookName,
            hookEvent: input.event,
            stdout: result.stdout,
            stderr: result.stderr,
            responseDelivered: false,
            asyncRewake: hook.type === "command" ? hook.asyncRewake : undefined,
          });
          const pending = this.asyncRegistry.describe(registration.id);
          if (pending) pendingAsyncHooks.push(pending);
        }
      }

      if (result.outcome === "blocking") {
        const message = result.stderr || result.stdout || "Hook blocked execution.";
        blockingErrors.push({ code: "hook_blocking_error", message, hookName, exitCode: result.exitCode });
        effects.push({ type: "block", reason: message });
      } else if (result.outcome === "non_blocking_error" || result.outcome === "timeout" || result.outcome === "cancelled") {
        nonBlockingErrors.push({
          code: result.outcome === "cancelled" ? "hook_cancelled" : "hook_non_blocking_error",
          message: result.stderr || result.stdout || `Hook ended with outcome ${result.outcome}.`,
          hookName,
          exitCode: result.exitCode,
        });
      }

      const outputEffects = effectsFromHookOutput(result.output, hookName);
      effects.push(...outputEffects);
      if (result.outcome === "blocking" || outputEffects.some(effect => effect.type === "block")) break;
    }

    return { effects, events, blockingErrors, nonBlockingErrors, pendingAsyncHooks };
  }

  collectAsyncResponses(): ReturnType<AsyncHookRegistry["collectResponses"]> {
    return this.asyncRegistry.collectResponses();
  }

  /** Complete a pending external hook. Late completion is rejected safely. */
  completeAsyncHook(id: string, completion: AsyncHookCompletion = {}): boolean {
    return this.asyncRegistry.complete(id, completion);
  }

  /** Explicitly cancel a pending external hook without emitting a result. */
  cancelAsyncHook(id: string): boolean {
    return this.asyncRegistry.cancel(id);
  }

  removeDeliveredAsyncResponses(): void {
    this.asyncRegistry.removeDelivered();
  }

  private *matchHooks(input: HookRuntimeRunInput): Generator<{
    matcher: NonNullable<PilotDeckHooksSettings[PilotDeckHookEvent]>[number];
    hook: PilotDeckHookCommand;
  }> {
    for (const matcher of this.settings[input.event] ?? []) {
      if (!matchHookMatcher(matcher.matcher, input.matchQuery)) {
        continue;
      }
      for (const hook of matcher.hooks) {
        if (
          matchHookCondition(hook.if, {
            toolName: typeof input.hookInput.toolName === "string" ? input.hookInput.toolName : undefined,
            toolInput: input.hookInput.toolInput,
          })
        ) {
          yield { matcher, hook };
        }
      }
    }
  }

  private executeHook(
    hook: PilotDeckHookCommand,
    input: HookRuntimeRunInput,
    pluginRoot: string | undefined,
  ) {
    switch (hook.type) {
      case "command":
        return this.commandExecutor.execute({
          hook,
          hookInput: input.hookInput,
          cwd: pluginRoot ?? input.cwd,
          env: input.env,
          signal: input.signal,
          timeoutMs: input.event === "SessionEnd" ? PILOTDECK_SESSION_END_HOOK_TIMEOUT_MS : undefined,
        });
      case "prompt":
        return this.promptExecutor.execute({ hook, hookInput: input.hookInput, signal: input.signal });
      case "http":
        return this.httpExecutor.execute({ hook, hookInput: input.hookInput, env: input.env, signal: input.signal });
      case "agent":
        return this.agentExecutor.execute({ hook, hookInput: input.hookInput, signal: input.signal });
      case "callback":
        return this.callbackExecutor.execute({ hook, hookInput: input.hookInput, signal: input.signal });
    }
  }

  private assertActive(action: string): void {
    if (this.state !== "active") {
      throw new Error(`Cannot ${action}; hook runtime is ${this.state}.`);
    }
  }
}

function effectsFromHookOutput(output: PilotDeckHookOutput, hookName: string): PilotDeckHookEffect[] {
  if (output.type === "async") {
    return [];
  }

  const effects: PilotDeckHookEffect[] = [];
  if (output.systemMessage) {
    effects.push({ type: "system_message", content: output.systemMessage });
  }
  if (isBlockingOutput(output)) {
    effects.push({
      type: "block",
      reason: output.reason ?? output.stopReason ?? "Hook blocked execution.",
      stopReason: output.stopReason,
    });
  }
  if (output.specific) {
    const specific = output.specific;
    if (specific.additionalContext) {
      effects.push({ type: "additional_context", content: specific.additionalContext, source: hookName });
    }
    if (specific.initialUserMessage) {
      effects.push({ type: "initial_user_message", message: specific.initialUserMessage });
    }
    if (specific.watchPaths?.length) {
      effects.push({ type: "watch_paths", paths: specific.watchPaths });
    }
    if (specific.worktreePath) {
      effects.push({ type: "worktree_path", path: specific.worktreePath });
    }
    if (specific.permissionDecision) {
      effects.push({
        type: "permission_decision",
        behavior: specific.permissionDecision,
        reason: specific.permissionDecisionReason,
      });
    }
    if (specific.updatedInput) {
      effects.push({ type: "updated_tool_input", input: specific.updatedInput });
    }
    if (specific.updatedMCPToolOutput !== undefined) {
      effects.push({ type: "updated_mcp_tool_output", output: specific.updatedMCPToolOutput });
    }
    if (specific.decision) {
      effects.push({ type: "permission_request_result", result: specific.decision });
    }
    if (specific.retry) {
      effects.push({ type: "retry_permission_denied" });
    }
  }

  return effects;
}

function isBlockingOutput(output: PilotDeckHookSyncOutput): boolean {
  return output.continue === false || output.decision === "block";
}
