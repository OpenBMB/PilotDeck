import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

import { createAgentLoopSidecarRuntimeFactory } from "./agentLoopSidecarClient.js";
import { createStdioAgentLoopSidecarConnectionFactory } from "./stdioAgentLoopSidecarConnection.js";
import { createTcpAgentLoopSidecarConnectionFactory } from "./tcpAgentLoopSidecarConnection.js";
import type { AgentLoopRuntimeFactory } from "../../runtime/AgentLoopRuntimeFactory.js";
import type { AgentLoopSidecarTransportObserver } from "./sidecarTransportObserver.js";
import { isExternalAgentLoopBinding, type CoreModuleBinding } from "../../../composition/index.js";

export type AgentLoopDeploymentTransport = "stdio" | "tcp";

export type AgentLoopDeploymentProfile =
  | Readonly<{
      transport: "stdio";
      command: string;
      args: readonly string[];
      env: NodeJS.ProcessEnv;
    }>
  | Readonly<{
      transport: "tcp";
      host: string;
      port: number;
      connectTimeoutMs: number | undefined;
    }>;

export type ResolveAgentLoopDeploymentProfileInput = {
  env: Record<string, string | undefined>;
  cwd?: string;
};

/** Application-selected live observer for an external AgentLoop deployment. */
export type AgentLoopDeploymentFactoryOptions = {
  transportObserver?: AgentLoopSidecarTransportObserver;
  expectedModuleId?: string;
};

/**
 * Selects the application-owned AgentLoop deployment provider. The selected
 * provider only changes the loop execution transport: the Gateway and Session
 * stay host-owned and the sidecar still receives a capability-only view.
 */
export function resolveAgentLoopDeploymentProfile(
  input: ResolveAgentLoopDeploymentProfileInput,
): AgentLoopDeploymentProfile {
  const env = input.env;
  const transport = readTransport(env.PILOTDECK_AGENT_LOOP_TRANSPORT);
  if (transport === "tcp") {
    return Object.freeze({
      transport,
      host: requiredText(env.PILOTDECK_AGENT_LOOP_TCP_HOST ?? "127.0.0.1", "PILOTDECK_AGENT_LOOP_TCP_HOST"),
      port: requiredPort(env.PILOTDECK_AGENT_LOOP_TCP_PORT),
      connectTimeoutMs: optionalPositiveInteger(env.PILOTDECK_AGENT_LOOP_CONNECT_TIMEOUT_MS),
    });
  }

  const cwd = input.cwd ?? process.cwd();
  const sidecarPath = env.PILOTDECK_AGENT_LOOP_SIDECAR_PATH?.trim()
    ? resolve(cwd, env.PILOTDECK_AGENT_LOOP_SIDECAR_PATH)
    : fileURLToPath(new URL(import.meta.url.endsWith(".ts")
      ? "../../../cli/pilotdeck-agent-loop-sidecar.ts"
      : "../../../cli/pilotdeck-agent-loop-sidecar.js", import.meta.url));
  const loaderArgs = sidecarPath.endsWith(".ts")
    ? ["--import", pathToFileURL(createRequire(import.meta.url).resolve("tsx")).href]
    : [];
  const childEnv: NodeJS.ProcessEnv = { ...env };
  // A stdio child is per-turn. It must not accidentally become a long-lived
  // TCP listener just because its parent has a TCP deployment configuration.
  delete childEnv.PILOTDECK_AGENT_LOOP_TCP_HOST;
  delete childEnv.PILOTDECK_AGENT_LOOP_TCP_PORT;
  return Object.freeze({
    transport,
    command: requiredText(env.PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND ?? process.execPath, "PILOTDECK_AGENT_LOOP_SIDECAR_COMMAND"),
    args: Object.freeze([...loaderArgs, sidecarPath]),
    env: childEnv,
  });
}

/** Creates the formal external-loop provider selected by the deployment profile. */
export function createAgentLoopDeploymentFactory(
  profile: AgentLoopDeploymentProfile,
  options: AgentLoopDeploymentFactoryOptions = {},
): AgentLoopRuntimeFactory {
  if (profile.transport === "tcp") {
    return createAgentLoopSidecarRuntimeFactory({
      connect: createTcpAgentLoopSidecarConnectionFactory({
        host: profile.host,
        port: profile.port,
        ...(profile.connectTimeoutMs === undefined ? {} : { connectTimeoutMs: profile.connectTimeoutMs }),
      }),
      expectedModuleId: options.expectedModuleId,
      transportObserver: options.transportObserver,
    });
  }
  return createAgentLoopSidecarRuntimeFactory({
    connect: createStdioAgentLoopSidecarConnectionFactory({
      command: profile.command,
      args: profile.args,
      env: profile.env,
    }),
    expectedModuleId: options.expectedModuleId,
    transportObserver: options.transportObserver,
  });
}

/** Resolve a per-runtime YAML binding without changing the legacy environment fallback. */
export function createAgentLoopBindingFactory(
  binding: CoreModuleBinding | undefined,
  options: AgentLoopDeploymentFactoryOptions = {},
): AgentLoopRuntimeFactory | undefined {
  if (!isExternalAgentLoopBinding(binding)) return undefined;
  const bindingOptions = { ...options, expectedModuleId: binding.implementationId };
  if (binding.transport === "module-tcp-v2") {
    return createAgentLoopDeploymentFactory({
      transport: "tcp",
      host: binding.host!,
      port: binding.port!,
      connectTimeoutMs: binding.connectTimeoutMs,
    }, bindingOptions);
  }
  return createAgentLoopDeploymentFactory({
    transport: "stdio",
    command: binding.command!,
    args: binding.args ?? [],
    env: { ...process.env, ...binding.env },
  }, bindingOptions);
}

function readTransport(value: string | undefined): AgentLoopDeploymentTransport {
  const normalized = value?.trim().toLowerCase();
  if (normalized === undefined || normalized === "") return "stdio";
  if (normalized === "native") throw new Error("Native AgentLoop execution has been removed. Use PILOTDECK_AGENT_LOOP_TRANSPORT=stdio or tcp.");
  if (normalized === "stdio" || normalized === "tcp") return normalized;
  throw new Error("PILOTDECK_AGENT_LOOP_TRANSPORT must be stdio or tcp.");
}

function requiredText(value: string, name: string): string {
  const normalized = value.trim();
  if (!normalized) throw new Error(`${name} must not be empty.`);
  return normalized;
}

function requiredPort(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    throw new Error("PILOTDECK_AGENT_LOOP_TCP_PORT is required when transport is tcp.");
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65_535) {
    throw new Error("PILOTDECK_AGENT_LOOP_TCP_PORT must be an integer between 1 and 65535.");
  }
  return parsed;
}

function optionalPositiveInteger(value: string | undefined): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("PILOTDECK_AGENT_LOOP_CONNECT_TIMEOUT_MS must be a positive integer.");
  }
  return parsed;
}
