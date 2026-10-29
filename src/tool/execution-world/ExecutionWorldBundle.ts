import { logCatch } from "../catchLogging.js";
import { RuntimeObservation, type RuntimeObservationSink } from "../../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";
import { BackgroundTaskRuntime } from "../../task/runtime/BackgroundTaskRuntime.js";
import type { BackgroundTaskPort } from "../../task/runtime/BackgroundTaskPort.js";
import type {
  BackgroundTaskCompletionHandler,
  BackgroundTaskCompletionSubscription,
} from "../../task/runtime/BackgroundTaskCompletionEvents.js";
import { JsonFileBackgroundTaskSnapshotStore } from "../../task/storage/BackgroundTaskSnapshotStore.js";
import { join } from "node:path";
import {
  createNodeAttachmentDeliveryPort,
  type AttachmentDeliveryPort,
} from "./AttachmentDeliveryPort.js";
import type { CodeRuntimePort } from "./CodeRuntimePort.js";
import { createNodeCodeRuntimePort } from "./NodeCodeRuntimePort.js";
import { createNodeSandboxedCodeRuntimePort } from "./SandboxedCodeRuntimePort.js";
import { createNodeExecutionWorkspacePort } from "./NodeExecutionWorkspacePort.js";
import { createNodeFsPort } from "./NodeFsPort.js";
import { createNodeSandboxPort } from "./NodeSandboxPort.js";
import { createNodePlanStoragePort, type PlanStoragePort } from "./PlanStoragePort.js";
import { createNodeDetachedShellPort, type DetachedShellPort } from "./DetachedShellPort.js";
import { createNodeExecutionTransportPort, type ExecutionTransportPort } from "./ExecutionTransportPort.js";
import type { ExecutionWorkspacePort } from "./ExecutionWorkspacePort.js";
import type { FsPort } from "./FsPort.js";
import type { NetworkPort } from "./NetworkPort.js";
import type { FileHistoryFsPort } from "../../session/filesystem/FileHistoryFsPort.js";
import type { InstructionStoragePort } from "../../context/instructions/InstructionStoragePort.js";
import type { ToolResultSpillPort } from "../../context/budget/ToolResultSpillPort.js";
import {
  DEFAULT_SANDBOX_MODE,
  type SandboxMode,
  type SandboxPolicy,
  type SandboxPort,
} from "./SandboxPort.js";
import { createNodeSandboxedFsPort } from "./SandboxedFsPort.js";
import { createNodeShellPort, type ShellPort } from "./ShellPort.js";
import { createNodeSandboxedDetachedShellPort } from "./SandboxedDetachedShellPort.js";
import { createNodeSandboxedShellPort } from "./SandboxedShellPort.js";
import { createNodeSandboxedSubprocessPort } from "./SandboxedSubprocessPort.js";
import { createNodeSubprocessPort, type SubprocessPort } from "./SubprocessPort.js";

/** Execution-world policy supplied to the execute_code consumer. */
export type ExecuteCodeSandbox = {
  port: SandboxPort;
  /** The selected native mode, when the host can state it explicitly. */
  mode?: SandboxMode;
  resolvePolicy(input: { workspaceRoot: string; executionRoot: string }): SandboxPolicy;
};

/** Task control and live completion, with disposal reserved for the world owner. */
export type ExecutionWorldBackgroundTasks = BackgroundTaskPort & {
  subscribeCompletionEvents(handler: BackgroundTaskCompletionHandler): BackgroundTaskCompletionSubscription;
  /** Owned by execution-world composition, never by task-control consumers. */
  dispose(): Promise<void>;
};

/**
 * One project-scoped execution-world composition. It owns only providers
 * with a project lifetime; per-run workspaces and transports remain owned by
 * their respective consumers.
 */
export type ExecutionWorldBundle = {
  readonly network?: NetworkPort;
  readonly contextStorage?: {
    fileHistoryFs: FileHistoryFsPort;
    fileHistoryRoot: string;
    instructionStorage: InstructionStoragePort;
    toolResultSpill: ToolResultSpillPort;
    spillRoot: string;
  };
  readonly fs: FsPort;
  readonly subprocess: SubprocessPort;
  readonly shell: ShellPort;
  readonly detachedShell: DetachedShellPort;
  readonly attachmentDelivery: AttachmentDeliveryPort;
  readonly planStorage: PlanStoragePort;
  readonly executionWorkspace: ExecutionWorkspacePort;
  readonly codeRuntime: CodeRuntimePort;
  readonly executionTransport: ExecutionTransportPort;
  readonly executeCodeSandbox: ExecuteCodeSandbox;
  readonly backgroundTasks: ExecutionWorldBackgroundTasks;
  /** Stop new execution work and drain every project-owned provider. */
  dispose(): Promise<void>;
};

export type ExecutionWorldBundleParts = Omit<ExecutionWorldBundle, "dispose">;

export type CreateNodeExecutionWorldBundleOptions = {
  observation?: RuntimeObservation;
  entityObservationSink?: RuntimeObservationSink;
  projectId?: string;
  now?: () => Date;
  onBackgroundTaskCompletion?: BackgroundTaskCompletionHandler;
  /** File-effect policy selected by the project profile for process execution. */
  sandboxMode?: SandboxMode;
  /** Project identity selected by application composition for durable task state. */
  projectRoot?: string;
  /** Explicit state root for tests or alternate project storage providers. */
  backgroundTaskStateDir?: string;
  /** Optional session-bound process sandbox. */
  sandboxPort?: SandboxPort;
  /** Keep the injected provider active even for the unrestricted tool policy. */
  forceSandbox?: boolean;
  /** Fixed root used by session-bound filesystem providers. */
  workspaceRoot?: string;
  /** Session shutdown aborts foreground subprocesses as well as background work. */
  executionSignal?: AbortSignal;
  /** Bound foreground command capture independently of progress consumers. */
  maxSubprocessOutputBytes?: number;
};

/** Compose selected execution providers into one lifecycle owner. */
export function createExecutionWorldBundle(parts: ExecutionWorldBundleParts, observation = RuntimeObservation.current()): ExecutionWorldBundle {
  return createExecutionWorldBundleWithOwner(parts, () => disposeOwnedProviders(parts), observation);
}

/** Internal composition for session overrides that retain their native lifecycle owner. */
export function createExecutionWorldBundleWithOwner(
  parts: ExecutionWorldBundleParts,
  disposeProviders: () => Promise<void>,
  rootObservation = RuntimeObservation.current(),
): ExecutionWorldBundle {
  let disposePromise: Promise<void> | undefined;
  let closed = false;
  const worldId = randomUUID();
  const observe = (action: string, phase: "started" | "confirmed" | "result_unknown", operationId: string) => {
    const current = RuntimeObservation.current();
    const root = rootObservation ?? current;
    const fields = { operationId, parentOperationId: current?.correlation.operationId };
    const observation = current ? root?.remote(current.correlation, fields) : root?.child(fields);
    observation?.record("lifecycle", "execution.world", { entityChange: { entity: { type: "execution.world", id: worldId,
      owner: "ExecutionWorldBundle", scope: observation.correlation.sessionId ?? observation.correlation.projectId ?? "process" }, action, phase } });
  };
  const active = new Set<Promise<unknown>>();
  const assertActive = () => {
    if (closed) throw new Error("Execution world is closed; refusing new work.");
  };
  const track = <T>(invoke: () => T): Promise<Awaited<T>> => {
    if (closed) return Promise.reject(new Error("Execution world is closed; refusing new work."));
    let pending: Promise<Awaited<T>>;
    try { pending = Promise.resolve(invoke()); }
    catch (error) { logCatch("warn", "tool.execution-world.ExecutionWorldBundle.track.catch119", error);  return Promise.reject(error); }
    active.add(pending);
    void pending.then(() => active.delete(pending), (error) => {
      logCatch("warn", "tool.executionWorld.settle", error);
      active.delete(pending);
    });
    return pending;
  };
  const fence = <T extends object>(port: T, synchronous: readonly string[] = [], cleanup: readonly string[] = []): T => new Proxy(port, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      const name = String(key);
      if (cleanup.includes(name)) return value.bind(target);
      if (synchronous.includes(name)) return (...args: unknown[]) => {
        assertActive();
        return Reflect.apply(value, target, args);
      };
      return (...args: unknown[]) => track(() => Reflect.apply(value, target, args));
    },
  });
  const executionWorkspace: ExecutionWorkspacePort = {
    create: (options) => track(async () => {
      const workspace = await parts.executionWorkspace.create(options);
      return fence(workspace, [], ["cleanup"]);
    }),
  };
  observe("create", "confirmed", randomUUID());
  return {
    ...parts,
    fs: fence(parts.fs),
    subprocess: fence(parts.subprocess),
    shell: fence(parts.shell),
    detachedShell: fence(parts.detachedShell),
    attachmentDelivery: fence(parts.attachmentDelivery),
    planStorage: fence(parts.planStorage, ["ensureDirectory", "readText"]),
    executionWorkspace,
    codeRuntime: fence(parts.codeRuntime, [], ["dispose"]),
    executionTransport: fence(parts.executionTransport, ["create"], ["cleanup"]),
    executeCodeSandbox: {
      ...parts.executeCodeSandbox,
      port: fence(parts.executeCodeSandbox.port),
      resolvePolicy: (input) => {
        assertActive();
        return parts.executeCodeSandbox.resolvePolicy(input);
      },
    },
    backgroundTasks: fence(parts.backgroundTasks,
      ["list", "get", "getOutput", "subscribeCompletionEvents"],
      ["dispose", "stop", "killAll", "killForAgent"]),
    ...(parts.network ? { network: fence(parts.network) } : {}),
    ...(parts.contextStorage ? { contextStorage: {
      ...parts.contextStorage,
      fileHistoryFs: fence(parts.contextStorage.fileHistoryFs),
      instructionStorage: fence(parts.contextStorage.instructionStorage),
      toolResultSpill: fence(parts.contextStorage.toolResultSpill),
    } } : {}),
    dispose: () => {
      closed = true;
      disposePromise ??= (async () => {
        const operationId = randomUUID();
        observe("dispose", "started", operationId);
        // Provider shutdown must unblock task waiters before the call drain can finish.
        const results = await Promise.allSettled([
          Promise.allSettled([...active]),
          Promise.resolve().then(disposeProviders),
        ]);
        const failure = results.find((result) => result.status === "rejected");
        if (failure?.status === "rejected") { observe("dispose", "result_unknown", operationId); logCatch("warn", "tool.executionWorld.dispose", failure.reason); throw failure.reason; }
        observe("dispose", "confirmed", operationId);
      })();
      return disposePromise;
    },
  };
}

/** Native project-scoped execution-world provider selection. */
export function createNodeExecutionWorldBundle(
  options: CreateNodeExecutionWorldBundleOptions = {},
): ExecutionWorldBundle {
  const nativeSubprocess = createNodeSubprocessPort(undefined, { maxOutputBytes: options.maxSubprocessOutputBytes });
  const executionSignal = options.executionSignal;
  const activeCalls = new Set<Promise<unknown>>();
  const track = <T>(operation: () => Promise<T>): Promise<T> => {
    const pending = operation();
    activeCalls.add(pending);
    void pending.then(() => activeCalls.delete(pending), (error) => {
      logCatch("warn", "tool.nativeExecutionWorld.settle", error);
      activeCalls.delete(pending);
    });
    return pending;
  };
  const withSignal = <T extends { signal?: AbortSignal }>(request: T): T => ({
    ...request,
    signal: executionSignal
      ? request.signal ? AbortSignal.any([executionSignal, request.signal]) : executionSignal
      : request.signal,
  });
  const subprocess: SubprocessPort = {
    execute: (request) => track(() => nativeSubprocess.execute(withSignal(request))),
    executeFile: (request) => track(() => nativeSubprocess.executeFile!(withSignal(request))),
  };
  const sandboxMode = options.sandboxMode ?? DEFAULT_SANDBOX_MODE;
  const sandbox = options.sandboxPort ?? createNodeSandboxPort();
  const nodeFs = createNodeFsPort();
  const useSandbox = options.forceSandbox === true || sandboxMode !== "danger-full-access";
  const exposedSubprocess = !useSandbox
    ? subprocess
    : createNodeSandboxedSubprocessPort({
        sandbox,
        subprocess,
        resolvePolicy: ({ workspaceRoot }) => ({ mode: sandboxMode, workspaceRoot: options.workspaceRoot ?? workspaceRoot }),
      });
  const fs = !useSandbox
    ? nodeFs
    : createNodeSandboxedFsPort({ fs: nodeFs, sandboxMode, workspaceRoot: options.workspaceRoot });
  const selectedDetachedShell = !useSandbox
    ? createNodeDetachedShellPort()
    : createNodeSandboxedDetachedShellPort({
        sandbox,
        resolvePolicy: ({ workspaceRoot }) => ({ mode: sandboxMode, workspaceRoot }),
      });
  const detachedHandles = new Set<Awaited<ReturnType<DetachedShellPort["start"]>>>();
  let closing = false;
  const detachedShell: DetachedShellPort = {
    start: (request) => track(async () => {
      executionSignal?.throwIfAborted();
      const handle = await selectedDetachedShell.start(request);
      detachedHandles.add(handle);
      const abort = () => {
        if (handle.dispose) {
          void handle.dispose().catch(error => logCatch("warn", "tool.nativeExecutionWorld.abortDetached", error));
        } else {
          handle.terminate("SIGTERM");
        }
      };
      executionSignal?.addEventListener("abort", abort, { once: true });
      void (handle.closed ?? handle.exit).then(() => {
        detachedHandles.delete(handle);
        executionSignal?.removeEventListener("abort", abort);
      }, error => logCatch("warn", "tool.nativeExecutionWorld.detachedLifetime", error));
      if (closing || executionSignal?.aborted) abort();
      return handle;
    }),
  };
  const shell = !useSandbox
    ? createNodeShellPort(subprocess)
    : createNodeSandboxedShellPort({
        sandbox,
        subprocess,
        resolvePolicy: ({ workspaceRoot }) => ({ mode: sandboxMode, workspaceRoot }),
      });
  const backgroundTaskStateDir = options.backgroundTaskStateDir
    ?? (options.projectRoot ? join(options.projectRoot, ".pilotdeck", "background-tasks") : undefined);
  const snapshotStore = backgroundTaskStateDir
    ? new JsonFileBackgroundTaskSnapshotStore({ filePath: join(backgroundTaskStateDir, "state.json") })
    : undefined;
  const selectedCodeRuntime = !useSandbox
    ? createNodeCodeRuntimePort()
    : createNodeSandboxedCodeRuntimePort({
        sandbox,
        runtime: createNodeCodeRuntimePort(),
        probeCwd: options.workspaceRoot ?? options.projectRoot,
        resolvePolicy: ({ workspaceRoot }) => ({ mode: sandboxMode, workspaceRoot }),
      });
  const codeRuntime: CodeRuntimePort = {
    enforcesSandbox: selectedCodeRuntime.enforcesSandbox,
    resolveExecutable: (candidates, env, signal) => selectedCodeRuntime.resolveExecutable(
      candidates, env, withSignal({ signal }).signal,
    ),
    run: (request) => selectedCodeRuntime.run(withSignal(request)),
    dispose: () => selectedCodeRuntime.dispose?.() ?? Promise.resolve(),
  };
  const world = createExecutionWorldBundle({
    fs,
    subprocess: exposedSubprocess,
    shell,
    detachedShell,
    attachmentDelivery: createNodeAttachmentDeliveryPort(),
    planStorage: createNodePlanStoragePort(),
    executionWorkspace: createNodeExecutionWorkspacePort(),
    codeRuntime,
    executionTransport: createNodeExecutionTransportPort(),
    executeCodeSandbox: {
      port: sandbox,
      mode: sandboxMode,
      resolvePolicy: ({ workspaceRoot, executionRoot }) => ({
        mode: sandboxMode,
        workspaceRoot,
        executionRoot,
      }),
    },
    backgroundTasks: new BackgroundTaskRuntime({
      observation: options.observation ?? RuntimeObservation.current(),
      entityObservationSink: options.entityObservationSink,
      projectId: options.projectId,
      now: options.now,
      shell: detachedShell,
      onCompletion: options.onBackgroundTaskCompletion,
      ...(backgroundTaskStateDir ? { diskSpillDir: join(backgroundTaskStateDir, "output") } : {}),
      ...(snapshotStore ? { snapshotStore } : {}),
    }),
  }, options.observation ?? RuntimeObservation.current());
  let disposal: Promise<void> | undefined;
  return {
    ...world,
    dispose() {
      if (disposal) return disposal;
      closing = true;
      const worldDisposal = world.dispose();
      disposal = (async () => {
        const failures: unknown[] = [];
        const terminateGroups = (signal: NodeJS.Signals) => {
          for (const handle of detachedHandles) {
            try { handle.terminate(signal); }
            catch (error) { failures.push(error); }
          }
        };
        terminateGroups("SIGTERM");
        const escalation = setInterval(() => {
          terminateGroups("SIGKILL");
        }, 1_000);
        escalation.unref();
        try {
          try { await worldDisposal; }
          catch (error) { failures.push(error); }
          await Promise.allSettled([...activeCalls]);
          const results = await Promise.allSettled([...detachedHandles].map((handle) =>
            Promise.resolve().then(async () => { await (handle.dispose ? handle.dispose() : handle.closed ?? handle.exit); })));
          for (const result of results) if (result.status === "rejected") failures.push(result.reason);
        } finally { clearInterval(escalation); }
        if (failures.length === 1) throw failures[0];
        if (failures.length > 1) throw new AggregateError(failures, "Failed to dispose execution world and detached process groups.");
      })();
      return disposal;
    },
  };
}

async function disposeOwnedProviders(parts: ExecutionWorldBundleParts): Promise<void> {
  const results = await Promise.allSettled([
    Promise.resolve().then(() => parts.codeRuntime.dispose?.()),
    Promise.resolve().then(() => parts.backgroundTasks.dispose()),
  ]);
  const failures = results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => result.reason);
  for (const error of failures) logCatch("warn", "tool.execution-world.ExecutionWorldBundle.dispose", error);
  if (failures.length === 1) throw failures[0];
  if (failures.length > 1) {
    throw new AggregateError(failures, "Failed to dispose execution-world providers.");
  }
}
