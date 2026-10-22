/**
 * `McpRuntime` — top-level orchestrator for many `McpClient`s. Implements
 * M4 (bounded connect concurrency) and exposes the data shape consumed by
 * the `PluginToToolBridge` (`listAllTools`) and the prompt assembler
 * (`getInstructions`).
 *
 * The runtime is process-local (one per agent session). Cross-process
 * sharing is not in scope for this PR.
 */

import { McpClient, McpClientError, type McpClientOptions } from "../client/McpClient.js";
import { logCatch } from "../../tool/catchLogging.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord, type ModuleAssemblyScope } from "../../composition/moduleAssembly.js";
import type {
  PilotDeckMcpClientStatusEntry,
  PilotDeckMcpServerInstructions,
  PilotDeckMcpServerSpec,
  PilotDeckMcpToolSpec,
} from "../protocol/types.js";
import type {
  McpRuntimeFactory,
  McpRuntimePort,
  McpRuntimeServerInfo,
  McpToolCallResult,
  McpToolDiscoveryServerResult,
} from "./McpRuntimePort.js";

export type McpRuntimeOptions = {
  /** Max parallel `connect()` calls during `start()`. M4. Default 5. */
  connectConcurrency?: number;
  /** Per-client options passed through to `McpClient`. */
  clientOptions?: McpClientOptions;
};

export class McpRuntime implements McpRuntimePort {
  private readonly observation = RuntimeObservation.current();
  private readonly clients = new Map<string, McpClient>();
  private readonly options: Required<Pick<McpRuntimeOptions, "connectConcurrency">> &
    Pick<McpRuntimeOptions, "clientOptions">;

  constructor(
    public readonly servers: PilotDeckMcpServerSpec[],
    options: McpRuntimeOptions = {},
  ) {
    mcpRuntimeAssemblyRecords(servers, this.observation?.correlation.sessionId && this.observation.correlation.sessionId !== "$project"
      ? { kind: "session", id: this.observation.correlation.sessionId }
      : this.observation?.correlation.projectId ? { kind: "project", id: this.observation.correlation.projectId }
        : { kind: "process", id: "standalone" });
    this.options = {
      connectConcurrency: options.connectConcurrency ?? 5,
      clientOptions: options.clientOptions,
    };
    for (const spec of servers) {
      this.clients.set(spec.id, new McpClient(spec, this.options.clientOptions));
    }
  }

  /** Start each client. Errors are captured per server (do not abort the rest). */
  async start(): Promise<PilotDeckMcpClientStatusEntry[]> {
    const queue = [...this.clients.values()];
    const concurrency = Math.max(1, Math.min(this.options.connectConcurrency, queue.length));
    const results: PilotDeckMcpClientStatusEntry[] = [];

    const workers: Promise<void>[] = [];
    for (let i = 0; i < concurrency; i++) {
      workers.push(
        (async () => {
          while (queue.length > 0) {
            const client = queue.shift();
            if (!client) break;
            try {
              await client.start();
              results.push({ serverId: client.spec.id, status: client.getStatus() });
            } catch (err) {
              logCatch("warn", "mcp.runtime.server_start_failed", err, { serverId: client.spec.id });
              results.push({
                serverId: client.spec.id,
                status: "error",
                error: err instanceof McpClientError ? err.message : (err as Error).message,
              });
            }
          }
        })(),
      );
    }
    await Promise.all(workers);
    return results;
  }

  getClient(serverId: string): McpClient | undefined {
    return this.clients.get(serverId);
  }

  getServerInfo(serverId: string): McpRuntimeServerInfo | undefined {
    const spec = this.clients.get(serverId)?.spec;
    if (!spec) return undefined;
    return {
      transport: spec.transport,
      ...(spec.transport === "stdio" && spec.cwd ? { cwd: spec.cwd } : {}),
    };
  }

  async callTool(
    serverId: string,
    toolName: string,
    input: unknown,
    options: { signal?: AbortSignal; timeoutMs?: number } = {},
  ): Promise<McpToolCallResult> {
    const client = this.clients.get(serverId);
    if (!client) {
      const error = new Error(`MCP server ${serverId} is not registered`) as Error & { code?: string };
      error.code = "mcp_server_not_registered";
      throw error;
    }
    const current = RuntimeObservation.current();
    const operationId = randomUUID();
    const root = this.observation ?? current;
    const observation = current ? root?.remote(current.correlation, { operationId, parentOperationId: current.correlation.operationId })
      : root?.child({ operationId });
    const record = (phase: "started" | "confirmed" | "failed" | "result_unknown") => observation?.record("lifecycle", "mcp.call", {
      serverId, toolName, entityChange: { entity: { type: "mcp.call", id: operationId, owner: "McpRuntime",
        scope: observation.correlation.sessionId ?? "project" }, action: "callTool", phase },
    });
    record("started");
    try {
      const result = await client.callTool(toolName, input, options);
      record(result.isError ? "failed" : "confirmed");
      return result;
    } catch (error) {
      record(error instanceof McpClientError && error.outcome === "result_unknown" ? "result_unknown" : "failed");
      throw error;
    }
  }

  async stop(): Promise<void> {
    const results = await Promise.allSettled([...this.clients.values()].map((c) => c.close()));
    const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map(result => result.reason);
    if (errors.length) throw new AggregateError(errors, "Failed to stop MCP clients.");
  }

  /** Aggregate every advertised tool across every client. */
  async listAllTools(): Promise<PilotDeckMcpToolSpec[]> {
    const out: PilotDeckMcpToolSpec[] = [];
    for (const client of this.clients.values()) {
      if (client.getStatus() !== "ready") continue;
      try {
        const tools = await client.listTools();
        out.push(...tools);
      } catch (caughtError) { logCatch("warn", "mcp.runtime.McpRuntime.listAllTools.catch123", caughtError);
        // skip — `start()` already recorded the error
      }
    }
    return out;
  }

  /** Strict discovery reports every requested server; cancellation waits for the current list to settle. */
  async discoverTools(input: {
    serverIds: readonly string[];
    signal?: AbortSignal;
  }): Promise<{ servers: readonly McpToolDiscoveryServerResult[] }> {
    const serverIds = [...input.serverIds];
    if (serverIds.some((id) => typeof id !== "string" || !id.trim())
      || new Set(serverIds).size !== serverIds.length) {
      throw new TypeError("MCP discovery requires distinct non-empty server IDs.");
    }
    input.signal?.throwIfAborted();
    const servers: McpToolDiscoveryServerResult[] = [];
    for (const serverId of serverIds) {
      input.signal?.throwIfAborted();
      const client = this.clients.get(serverId);
      if (!client || client.getStatus() !== "ready") {
        servers.push({ serverId, status: "error", tools: [],
          error: client ? "MCP server is not ready." : "MCP server is not registered." });
        continue;
      }
      try {
        const tools = await client.listTools({ signal: input.signal });
        input.signal?.throwIfAborted();
        servers.push({ serverId, status: "ready", tools: structuredClone(tools) });
      } catch (error) {
        if (input.signal?.aborted) logCatch("debug", "mcp.runtime.discovery_cancelled", input.signal.reason, { serverId });
        input.signal?.throwIfAborted();
        logCatch("warn", "mcp.runtime.discovery_failed", error, { serverId });
        servers.push({ serverId, status: "error", tools: [], error: "MCP tool discovery failed." });
      }
    }
    input.signal?.throwIfAborted();
    return { servers };
  }

  /** Runtime-fetched server instructions (B3 upgrade path). */
  getInstructions(): PilotDeckMcpServerInstructions[] {
    const out: PilotDeckMcpServerInstructions[] = [];
    for (const client of this.clients.values()) {
      if (client.getStatus() !== "ready") continue;
      const instructions = client.getInstructions();
      if (instructions.trim().length === 0) continue;
      out.push({ serverId: client.spec.id, instructions });
    }
    out.sort((a, b) => a.serverId.localeCompare(b.serverId));
    return out;
  }

  statuses(): PilotDeckMcpClientStatusEntry[] {
    return [...this.clients.values()].map((c) => ({
      serverId: c.spec.id,
      status: c.getStatus(),
    }));
  }
}

export function mcpRuntimeAssemblyRecords(servers: readonly PilotDeckMcpServerSpec[], scope: ModuleAssemblyScope): readonly ModuleAssemblyRecord[] {
  return validateModuleAssembly(servers.map(server => ({
    moduleId: "mcp-client", instanceId: server.id, contract: "host.mcp-client", contractVersion: "1",
    implementationId: `McpClient/${server.transport}`, scope, instancePolicy: "parallel" as const,
    provides: [{ port: "mcp", version: "1", methods: ["start", "callTool", "listTools", "close"], capabilities: [server.transport] }],
    requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "McpRuntime/McpClient",
    state: [{ entity: "mcp.call", field: "connection", kind: "ephemeral" as const, source: "bound server SDK transport",
      revision: "connection generation", persistenceOwner: "remote MCP server owns tool effects" }],
    lifecycle: { activate: "Create clients only after validating the selected server records.", ready: "SDK handshake must complete.",
      stopAccepting: "Owner stops session tool admission before releasing runtime.", drain: "Close SDK transport; dispatched effects may remain unknown.",
      dispose: "Original runtime lease closes its clients.", rollback: "Session resource lease closes partial runtime startup." },
    observation: { tracking: "runtime-record" as const, producer: "McpRuntime", entities: ["mcp.call"],
      queryScope: "Shared sink bound by session/project factory.", gaps: "Local call observations cannot confirm remote effects after transport failure; no prior history." },
  })));
}

/** Version 1 is this local McpRuntimePort contract, not an MCP wire version. */
export function mcpPortAssemblyRecords(scope: ModuleAssemblyScope, implementationId: string): readonly ModuleAssemblyRecord[] {
  return validateModuleAssembly([{
    moduleId: "mcp-runtime", instanceId: "mcp-runtime", contract: "host.mcp-runtime-port", contractVersion: "1",
    implementationId, scope, instancePolicy: "parallel",
    provides: [{ port: "mcp-runtime", version: "1", methods: ["start", "stop", "listAllTools", "getServerInfo", "callTool"], capabilities: [] }],
    requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "MCP runtime lease",
    state: [{ entity: "mcp.runtime", field: "binding", kind: "ephemeral", source: "host-selected McpRuntimeFactory",
      revision: "retained runtime generation", persistenceOwner: "remote server owns tool effects" }],
    lifecycle: { activate: "Validate before invoking the selected factory.", ready: "Await start and tool discovery before publishing definitions.",
      stopAccepting: "Session scope seals tool admission before releasing its lease.", drain: "Original lease awaits runtime stop.",
      dispose: "Last retain releases the original runtime.", rollback: "Failed startup retains cleanup ownership in the original lease." },
    observation: { tracking: implementationId === "McpRuntime" && RuntimeObservation.current() ? "runtime-record" : "incomplete", producer: "McpRuntime", entities: ["mcp.call"],
      queryScope: "Shared project namespace or exact session sink.", gaps: "Application factory selection identifies the injection slot; injected implementations own their detailed metadata and call observations." },
  }]);
}

export function assertMcpRuntimePort(runtime: McpRuntimePort): void {
  for (const method of ["start", "stop", "listAllTools", "getServerInfo", "callTool"] as const) {
    if (typeof runtime?.[method] !== "function") throw new TypeError(`McpRuntimePort is missing ${method}.`);
  }
  if (runtime.discoverTools !== undefined && typeof runtime.discoverTools !== "function") {
    throw new TypeError("McpRuntimePort has an invalid discoverTools method.");
  }
}

/** Native MCP runtime provider selected by local Gateway composition. */
export const createNativeMcpRuntime: McpRuntimeFactory = (servers) => new McpRuntime(servers);
