import type { PilotDeckToolDefinition } from "../../tool/index.js";
import { loadMcpServerConfig } from "../config/loadMcpServerConfig.js";
import type { PilotDeckMcpServerSpec } from "../protocol/types.js";
import { McpRuntime, createNativeMcpRuntime, mcpPortAssemblyRecords, assertMcpRuntimePort, retainMcpToolDefinitionAssociations } from "./McpRuntime.js";
import type { McpRuntimeFactory, McpRuntimePort } from "./McpRuntimePort.js";
import { createMcpToolDefinitionsFromRuntime } from "./PluginToToolBridge.js";
import { parsePluginMcpServers } from "./parsePluginMcpServers.js";
import { patchProjectScopedMcpSpec } from "./projectMcpSpec.js";
import { logCatch } from "../../tool/catchLogging.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../../composition/moduleAssembly.js";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, validateModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "../../cli/ModuleAssemblyAssociation.js";

export type ProjectMcpRuntimeProviderState = "active" | "draining" | "disposed";

export type ProjectMcpRuntimeProviderOptions = {
  projectRoot: string;
  pilotHome: string;
  createRuntime?: McpRuntimeFactory;
  onDiagnostic?: (message: string, error?: unknown) => void;
};

/** A session-scoped retain on one shared MCP runtime generation. */
export type ProjectMcpRuntimeLease = {
  readonly tools: readonly PilotDeckToolDefinition[];
  release(): Promise<void>;
};

type SharedRuntimeEntry = {
  signature: string;
  runtime: McpRuntimePort;
  tools: PilotDeckToolDefinition[];
  leases: number;
  ready: Promise<void>;
  stopPromise?: Promise<void>;
  assemblySnapshot?: ModuleAssemblyAssociation;
};

/**
 * Project-scoped MCP provider.
 *
 * It owns shared MCP runtime generations. A session retains exactly the
 * generation that produced its MCP tool definitions, so a plugin reload can
 * publish a new generation without disconnecting older sessions. Per-session
 * MCP instances remain outside this provider and are owned by their exact
 * AgentHandle resource lease.
 */
export class ProjectMcpRuntimeProvider {
  private readonly observation = RuntimeObservation.current();
  private state_: ProjectMcpRuntimeProviderState = "active";
  private disposePromise?: Promise<void>;
  private readonly sharedEntries = new Map<string, SharedRuntimeEntry>();
  private configuredServers?: Record<string, unknown>;
  private readonly assemblyRecord: ModuleAssemblyRecord;
  private assemblySnapshot: ModuleAssemblyAssociation;

  constructor(private readonly options: ProjectMcpRuntimeProviderOptions) {
    this.assemblyRecord = validateModuleAssembly([{ ...mcpPortAssemblyRecords({ kind: "project", id: options.projectRoot },
      "ProjectMcpRuntimeProvider")[0]!, moduleId: "project-mcp-provider", instanceId: `project-mcp-provider:${randomUUID()}`,
      contract: "host.project-mcp-provider", provides: [{ port: "project-mcp-provider", version: "1",
        methods: ["acquireSharedRuntime", "getPerSessionServerSpecs", "dispose"], capabilities: [] }] }])[0]!;
    this.assemblySnapshot = validateModuleAssemblyAssociation({ records: [this.assemblyRecord],
      bindings: [{ value: this, record: this.assemblyRecord }] });
  }

  getModuleAssemblySnapshot(): ModuleAssemblyAssociation {
    return this.assemblySnapshot;
  }

  private refreshAssemblySnapshot(): void {
    this.assemblySnapshot = combineModuleAssemblyAssociations([
      { records: [this.assemblyRecord], bindings: [{ value: this, record: this.assemblyRecord }] },
      ...[...this.sharedEntries.values()].flatMap(entry => entry.assemblySnapshot ? [entry.assemblySnapshot] : []),
    ]);
  }

  get state(): ProjectMcpRuntimeProviderState {
    return this.state_;
  }

  /**
   * Project config is fixed by the ProjectRuntime, while plugin entries must
   * come from the exact frozen contribution already retained by a session.
   */
  getPerSessionServerSpecs(
    pluginServers: Record<string, unknown>,
    forcePerSession = false,
  ): readonly PilotDeckMcpServerSpec[] | undefined {
    const servers = this.materializeServers(pluginServers)
      .filter((server) => forcePerSession || (server.transport === "stdio" && server.perSession))
      .map((server) => forcePerSession && server.transport === "stdio" ? { ...server, perSession: true } : server);
    return servers.length > 0 ? servers : undefined;
  }

  /**
   * Starts or reuses the shared runtime described by one frozen plugin
   * contribution snapshot. New sessions receive only this lease's tools;
   * existing sessions retain their previous runtime until their own cleanup.
   */
  async acquireSharedRuntime(
    pluginServers: Record<string, unknown>,
  ): Promise<ProjectMcpRuntimeLease> {
    this.assertActive("acquire a shared MCP runtime");
    const servers = this.materializeServers(pluginServers).filter(
      (server) => server.transport !== "stdio" || !server.perSession,
    );
    if (servers.length === 0) return EMPTY_SHARED_RUNTIME_LEASE;

    const signature = stableServerSignature(servers);
    let entry = this.sharedEntries.get(signature);
    while (entry?.stopPromise) {
      await entry.stopPromise;
      this.assertActive("acquire a shared MCP runtime");
      entry = this.sharedEntries.get(signature);
    }
    if (!entry) {
      mcpPortAssemblyRecords({ kind: "project", id: this.options.projectRoot },
        this.options.createRuntime ? "application.mcpRuntimeFactory" : "McpRuntime");
      const create = () => (this.options.createRuntime ?? createNativeMcpRuntime)(servers);
      const runtime = this.observation ? this.observation.run(create) : create();
      try { assertMcpRuntimePort(runtime); }
      catch (error) {
        if (typeof runtime?.stop === "function") {
          try { await runtime.stop(); }
          catch (cleanupError) { throw new AggregateError([error, cleanupError], "MCP factory returned an invalid runtime and cleanup failed."); }
        }
        throw error;
      }
      entry = {
        signature,
        runtime,
        tools: [],
        leases: 0,
        ready: Promise.resolve(),
      };
      this.sharedEntries.set(signature, entry);
      entry.ready = this.startEntry(entry);
    }

    entry.leases += 1;
    try {
      await entry.ready;
    } catch (error) {
      logCatch("warn", "mcp.runtime.acquire_start_failed", error, { projectRoot: this.options.projectRoot, signature });
      try { await this.releaseEntry(entry); }
      catch (releaseError) {
        logCatch("error", "mcp.runtime.acquire_cleanup_failed", releaseError, { projectRoot: this.options.projectRoot, signature });
        this.options.onDiagnostic?.("Failed to clean up unavailable MCP runtime", releaseError);
        throw new AggregateError([error, releaseError], "MCP startup and cleanup failed.");
      }
      this.options.onDiagnostic?.("MCP runtime startup partial-failed", error);
      return EMPTY_SHARED_RUNTIME_LEASE;
    }

    if (this.state_ !== "active") {
      await this.releaseEntry(entry);
      throw new Error(`Cannot acquire a shared MCP runtime; provider is ${this.state_}.`);
    }

    let releasePromise: Promise<void> | undefined;
    return {
      tools: entry.tools,
      release: () => releasePromise ??= this.releaseEntry(entry!),
    };
  }

  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.state_ = "draining";
    this.disposePromise = this.stopAll();
    return this.disposePromise;
  }

  private async startEntry(entry: SharedRuntimeEntry): Promise<void> {
    let supplied: ModuleAssemblyAssociation | undefined;
    let metadataError: unknown;
    let metadataFailed = false;
    try {
      supplied = readModuleAssemblyAssociation(entry.runtime);
      if (supplied && !supplied.bindings.some(binding => binding.value === entry.runtime)) {
        throw new TypeError("MCP producer snapshot must bind the original selected runtime.");
      }
    } catch (error) {
      supplied = undefined;
      metadataError = error;
      metadataFailed = true;
    }
    const runtimeRecord = supplied?.bindings.find(binding => binding.value === entry.runtime)?.record
      ?? validateModuleAssembly([{ ...mcpPortAssemblyRecords(this.assemblyRecord.scope,
        "application.mcpRuntimeFactory")[0]!, instanceId: `selected-mcp-runtime:${randomUUID()}` }])[0]!;
    const generation = validateModuleAssembly([{ ...this.assemblyRecord, moduleId: "shared-mcp-generation",
      instanceId: `shared-mcp-generation:${randomUUID()}`, contract: "host.shared-mcp-generation",
      implementationId: "ProjectMcpRuntimeProvider/SharedRuntimeEntry", provides: [],
      state: [{ entity: "mcp.generation", field: "retained-entry", kind: "ephemeral",
        source: "Original sharedEntries value", revision: "Original shared runtime signature generation",
        persistenceOwner: "Original provider lease; association does not own effects" }] }])[0]!;
    entry.assemblySnapshot = combineModuleAssemblyAssociations([
      supplied ?? { records: [runtimeRecord], bindings: [{ value: entry.runtime, record: runtimeRecord }] },
      { records: [this.assemblyRecord, generation], bindings: [{ value: entry, record: generation }],
        ownership: [{ owner: this.assemblyRecord, member: generation }, { owner: generation, member: runtimeRecord }] },
    ]);
    this.refreshAssemblySnapshot();
    if (metadataFailed) throw metadataError;
    const statuses = await entry.runtime.start();
    for (const status of statuses) {
      if (status.status === "error") {
        this.options.onDiagnostic?.(
          `${status.serverId === "funasr" ? "ASR unavailable" : "MCP server unavailable"} ` +
            `(server=${status.serverId}): ${status.error ?? "unknown error"}`,
        );
      }
    }
    entry.tools = await createMcpToolDefinitionsFromRuntime(entry.runtime);
    entry.assemblySnapshot = entry.runtime instanceof McpRuntime
      ? combineModuleAssemblyAssociations([entry.assemblySnapshot, entry.runtime.retainToolDefinitions(entry.tools)])
      : retainMcpToolDefinitionAssociations(entry.assemblySnapshot, runtimeRecord, entry.tools);
    this.refreshAssemblySnapshot();
  }

  private async releaseEntry(entry: SharedRuntimeEntry): Promise<void> {
    if (entry.leases > 0) entry.leases -= 1;
    if (entry.leases === 0) await this.stopEntry(entry);
  }

  private stopEntry(entry: SharedRuntimeEntry): Promise<void> {
    if (entry.stopPromise) return entry.stopPromise;
    entry.stopPromise = (async () => {
      await entry.ready.catch((caughtError) => { logCatch("warn", "mcp.runtime.ProjectMcpRuntimeProvider.stopEntry.catch156", caughtError); return undefined; });
      await entry.runtime.stop();
      if (this.sharedEntries.get(entry.signature) === entry) {
        this.sharedEntries.delete(entry.signature);
      }
      this.refreshAssemblySnapshot();
    })();
    return entry.stopPromise;
  }

  private async stopAll(): Promise<void> {
    const entries = [...this.sharedEntries.values()];
    const results = await Promise.allSettled(entries.map((entry) => this.stopEntry(entry)));
    const failures = results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason);
    for (const error of failures) logCatch("warn", "mcp.runtime.ProjectMcpRuntimeProvider.dispose", error);
    if (failures.length === 1) throw failures[0];
    if (failures.length > 1) {
      throw new AggregateError(failures, "Failed to dispose project MCP runtime provider.");
    }
    this.state_ = "disposed";
    this.assemblySnapshot = validateModuleAssemblyAssociation({ records: [], bindings: [] });
  }

  private materializeServers(pluginServers: Record<string, unknown>): PilotDeckMcpServerSpec[] {
    const rawServers = {
      ...pluginServers,
      ...this.getConfiguredServers(),
    };
    const { servers, diagnostics } = parsePluginMcpServers(rawServers);
    for (const diagnostic of diagnostics) {
      this.options.onDiagnostic?.(`Ignoring invalid MCP server ${diagnostic.id}: ${diagnostic.message}`);
    }
    return servers.map((server) => patchProjectScopedMcpSpec(
      server,
      this.options.projectRoot,
      this.options.pilotHome,
    ));
  }

  private getConfiguredServers(): Record<string, unknown> {
    if (this.configuredServers) return this.configuredServers;
    const configServers = loadMcpServerConfig(this.options.projectRoot, this.options.pilotHome);
    for (const diagnostic of configServers.diagnostics) {
      this.options.onDiagnostic?.(`Ignoring invalid MCP config ${diagnostic.path}: ${diagnostic.message}`);
    }
    this.configuredServers = configServers.servers;
    return this.configuredServers;
  }

  private assertActive(action: string): void {
    if (this.state_ !== "active") {
      throw new Error(`Cannot ${action}; MCP provider is ${this.state_}.`);
    }
  }
}

const EMPTY_SHARED_RUNTIME_LEASE: ProjectMcpRuntimeLease = {
  tools: [],
  async release() {},
};

function stableServerSignature(servers: readonly PilotDeckMcpServerSpec[]): string {
  return JSON.stringify(normalizeForSignature(
    [...servers].sort((left, right) => left.id.localeCompare(right.id)),
  ));
}

function normalizeForSignature(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalizeForSignature);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, child]) => child !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, child]) => [key, normalizeForSignature(child)]),
  );
}
