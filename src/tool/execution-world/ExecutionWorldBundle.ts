import type { FsPort } from "./FsPort.js";
import type { SubprocessPort } from "./SubprocessPort.js";
import { createNodeSubprocessPort } from "./SubprocessPort.js";
import { createNodeCodeRuntimePort } from "./NodeCodeRuntimePort.js";
import { createNodeSandboxedCodeRuntimePort } from "./SandboxedCodeRuntimePort.js";
import type { CodeRuntimePort } from "./CodeRuntimePort.js";
import type { ExecutionWorkspacePort } from "./ExecutionWorkspacePort.js";
import type { ExecutionTransportPort } from "./ExecutionTransportPort.js";
import type { SandboxPort, SandboxPolicy } from "./SandboxPort.js";
import type { NetworkPort } from "./NetworkPort.js";

/** Minimal session execution surface, independent of main's project runtimes. */
export type ExecutionWorldBundle = {
  fs: FsPort & { fileHistoryFs: { mkdir(path: string, options?: { recursive?: boolean }): Promise<unknown> } };
  subprocess: SubprocessPort;
  codeRuntime: CodeRuntimePort;
  executionWorkspace: ExecutionWorkspacePort;
  executionTransport: ExecutionTransportPort;
  executeCodeSandbox: {
    port: SandboxPort;
    resolvePolicy(input: { workspaceRoot: string; executionRoot: string }): SandboxPolicy;
  };
  network?: NetworkPort;
  dispose(): Promise<void>;
};

export function createNodeExecutionWorldBundle(options: {
  projectRoot: string;
  workspaceRoot: string;
  sandboxPort: SandboxPort;
  forceSandbox: boolean;
  executionSignal: AbortSignal;
  backgroundTaskStateDir: string;
}): Pick<ExecutionWorldBundle, "subprocess" | "codeRuntime" | "executeCodeSandbox" | "dispose"> {
  const native = createNodeSubprocessPort();
  const policy = { mode: "workspace-write" as const, workspaceRoot: options.workspaceRoot };
  const prepare = async (request: {
    executable: string; args: readonly string[]; cwd: string; env?: NodeJS.ProcessEnv; signal?: AbortSignal;
  }) => options.sandboxPort.prepare({
    ...request, env: request.env ?? {}, policy,
    signal: request.signal ? AbortSignal.any([options.executionSignal, request.signal]) : options.executionSignal,
  });
  const subprocess: SubprocessPort = {
    execute: request => subprocess.executeFile!({ ...request, executable: "/bin/sh", args: ["-lc", request.command] }),
    executeFile: async request => {
      const command = await prepare(request);
      return native.executeFile!({ ...request, ...command,
        signal: request.signal ? AbortSignal.any([options.executionSignal, request.signal]) : options.executionSignal });
    },
  };
  const runtime = createNodeSandboxedCodeRuntimePort({
    sandbox: options.sandboxPort, runtime: createNodeCodeRuntimePort(),
    resolvePolicy: () => policy, probeCwd: options.workspaceRoot,
  });
  const codeRuntime: CodeRuntimePort = {
    ...runtime,
    run: request => runtime.run({ ...request,
      signal: request.signal ? AbortSignal.any([options.executionSignal, request.signal]) : options.executionSignal }),
  };
  return { subprocess, codeRuntime,
    executeCodeSandbox: { port: options.sandboxPort, resolvePolicy: () => policy },
    dispose: () => codeRuntime.dispose!(),
  };
}

/** Fence new work immediately; owner shutdown aborts outstanding processes. */
export function createExecutionWorldBundleWithOwner(
  parts: Omit<ExecutionWorldBundle, "dispose">,
  disposeProviders: () => Promise<void>,
): ExecutionWorldBundle {
  let closed = false;
  let disposal: Promise<void> | undefined;
  const fence = <T extends object>(port: T): T => new Proxy(port, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => {
        if (closed) return Promise.reject(new Error("Execution world is closed"));
        try { return Reflect.apply(value, target, args); }
        catch (error) { return Promise.reject(error); }
      };
    },
  });
  return { ...parts, fs: fence(parts.fs), subprocess: fence(parts.subprocess),
    codeRuntime: fence(parts.codeRuntime), executionWorkspace: fence(parts.executionWorkspace),
    executionTransport: parts.executionTransport,
    dispose() { closed = true; return disposal ??= disposeProviders(); },
  };
}
