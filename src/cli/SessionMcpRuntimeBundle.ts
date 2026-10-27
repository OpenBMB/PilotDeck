import { logCaughtError } from "../composition/catchLogging.js";
import {
  createMcpToolDefinitionsFromRuntime,
  createNativeMcpRuntime,
  type McpRuntimeFactory,
  type ProjectMcpRuntimeProvider,
} from "../mcp/index.js";
import type { PilotDeckMcpServerSpec } from "../mcp/protocol/types.js";
import type { ToolRegistry } from "../tool/index.js";
import { SessionMcpRuntimeRegistry } from "../mcp/runtime/SessionMcpRuntimeRegistry.js";
import { GatewaySessionResourceLeaseBundle } from "./GatewaySessionResourceLeaseBundle.js";
import { join } from "node:path";
import { McpRuntime, mcpPortAssemblyRecords, assertMcpRuntimePort } from "../mcp/runtime/McpRuntime.js";
import { createMcpToolDefinitionsFromSpecs } from "../mcp/runtime/PluginToToolBridge.js";
import { randomUUID } from "node:crypto";
import { sessionModuleAssembly } from "../session/storage/SessionModuleAssembly.js";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, type ModuleAssemblyAssociation } from "./ModuleAssemblyAssociation.js";

// Reservations cover preparation before the existing registry takes ownership.
const pendingPreparations = new WeakMap<SessionMcpRuntimeRegistry, number>();

async function rollbackAdmission(error: unknown, release: () => Promise<void>): Promise<never> {
  try { await release(); }
  catch (cleanupError) {
    throw Object.assign(new AggregateError([error, cleanupError], "MCP admission rollback could not be confirmed.", { cause: error }), { code: "result_unknown" });
  }
  throw error;
}

export type SessionMcpRuntimeBundleOptions = {
  strictPreparation?: {
    serverIds: readonly string[];
    onReady(servers: readonly { serverId: string; toolNames: readonly string[] }[]): void;
    onPermissionReady?(permissionPrompt: { available: boolean }): void;
  };
  sessionKey: string;
  baseTools: ToolRegistry;
  mcpProvider: ProjectMcpRuntimeProvider;
  mcpServers: Record<string, unknown>;
  resources: GatewaySessionResourceLeaseBundle;
  perSessionRuntimes: SessionMcpRuntimeRegistry;
  maxPerSessionInstances: number;
  /** Host session root used to keep stdio MCP scratch state private. */
  sessionStorageRoot?: string;
  networkFetch?: typeof fetch;
  prepareSubprocess?: (request: {
    executable: string;
    args: readonly string[];
    cwd: string;
    env: NodeJS.ProcessEnv;
  }) => Promise<{ executable: string; args: readonly string[]; cwd: string; env: NodeJS.ProcessEnv }>;
  createRuntime?: McpRuntimeFactory;
  preparePerSessionSpecs?: (
    specs: readonly PilotDeckMcpServerSpec[],
    context?: { sessionKey: string; storageRoot?: string },
  ) => PilotDeckMcpServerSpec[];
  onDiagnostic?: (message: string, error?: unknown) => void;
};

/**
 * Composes MCP tools for one Agent session without becoming the owner of
 * project MCP state, plugin state, or Gateway session state. The supplied
 * resource bundle owns release order: per-session MCP -> shared MCP ->
 * plugin contribution -> project runtime.
 */
export class SessionMcpRuntimeBundle {
  private readonly scopeId = randomUUID();
  private runtime?: object;
  private readonly owner;
  private readonly ownership = new WeakMap<object, NonNullable<ModuleAssemblyAssociation["ownership"]>[number]>();

  constructor(private readonly options: SessionMcpRuntimeBundleOptions) {
    this.owner = sessionModuleAssembly({ moduleId: "SessionMcpRuntimeBundle", scope: { kind: "session", id: this.scopeId },
      implementationId: "SessionMcpRuntimeBundle", owner: "ProjectSessionRuntimeBundle", port: this, requiredMethods: ["compose"],
      state: [], entities: [], lifecycle: { activate: "Original per-session MCP composition.", ready: "Original runtime startup and discovery.",
        stopAccepting: "Original session admission cutoff.", drain: "Original MCP registration resource lease.",
        dispose: "Original registration disposal only; metadata adds no stop call.", rollback: "Original lease rollback; failed cleanup remains retained." } });
  }

  getModuleAssemblySnapshot(): ModuleAssemblyAssociation {
    const producer = this.runtime && readModuleAssemblyAssociation(this.runtime);
    const selected = combineModuleAssemblyAssociations(producer ? [producer] : []);
    const ownership = selected.records.filter(record => !selected.ownership?.some(relation => relation.member === record)).map(member => {
      let relation = this.ownership.get(member);
      if (!relation) { relation = Object.freeze({ owner: this.owner, member }); this.ownership.set(member, relation); }
      return relation;
    });
    return combineModuleAssemblyAssociations([{ records: [this.owner], bindings: [{ value: this, record: this.owner }] },
      selected, { records: [], bindings: [], ownership }]);
  }

  async compose(): Promise<ToolRegistry> {
    const confined = Boolean(this.options.prepareSubprocess);
    const sharedLease = confined
      ? { tools: [], release: async () => {} }
      : await this.options.mcpProvider.acquireSharedRuntime(this.options.mcpServers);
    try {
      this.options.resources.add("shared MCP runtime lease", sharedLease.release);
    } catch (error) {
      logCaughtError("cli/SessionMcpRuntimeBundle.SessionMcpRuntimeBundle.compose:55", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
      return rollbackAdmission(error, sharedLease.release);
    }

    const tools = this.options.baseTools.clone();
    if (this.options.strictPreparation) {
      this.options.resources.add("strict MCP tool assembly", async () => { tools.dispose(); });
    }
    for (const definition of sharedLease.tools) {
      if (!tools.has(definition.name)) tools.register(definition);
    }

    const perSessionSpecs = this.options.mcpProvider.getPerSessionServerSpecs(
      this.options.mcpServers,
      confined,
    );
    const strict = this.options.strictPreparation;
    if (strict && strict.serverIds.some(id => !perSessionSpecs?.some(spec => spec.id === id))) {
      throw new Error("Explicit session MCP configuration was not materialized.");
    }
    if (!perSessionSpecs || perSessionSpecs.length === 0) {
      strict?.onReady([]);
      return tools;
    }
    const registry = this.options.perSessionRuntimes;
    if (registry.size + (pendingPreparations.get(registry) ?? 0) >= this.options.maxPerSessionInstances) {
      this.options.onDiagnostic?.(
        `Per-session MCP limit reached (${this.options.maxPerSessionInstances}). ` +
          `Session ${this.options.sessionKey} will not start: ${perSessionSpecs.map((spec) => spec.id).join(", ")}.`,
      );
      if (confined || strict) throw new Error("Session MCP capacity exceeded");
      return tools;
    }

    pendingPreparations.set(registry, (pendingPreparations.get(registry) ?? 0) + 1);
    let reserved = true;
    const releaseReservation = () => {
      if (!reserved) return;
      reserved = false;
      const remaining = (pendingPreparations.get(registry) ?? 1) - 1;
      if (remaining) pendingPreparations.set(registry, remaining);
      else pendingPreparations.delete(registry);
    };
    try {
    const preparedSpecs = this.options.preparePerSessionSpecs
      ? this.options.preparePerSessionSpecs(perSessionSpecs, { sessionKey: this.options.sessionKey, storageRoot: this.options.sessionStorageRoot })
      : [...perSessionSpecs];
    const specs = await Promise.all(preparedSpecs.map(async (spec) => {
      if (confined && spec.transport !== "stdio" && !this.options.networkFetch) {
        throw new Error(`Session MCP ${spec.id} requires a controlled egress transport`);
      }
      if (!this.options.sessionStorageRoot || spec.transport !== "stdio" || !spec.perSession) return spec;
      const root = this.options.sessionStorageRoot;
      const sessionSpec = {
        ...spec,
        cwd: join(root, "workspace"),
        env: {
          ...spec.env,
          HOME: join(root, "home"),
          TMPDIR: join(root, "tmp"),
          XDG_CONFIG_HOME: join(root, "home", ".config"),
          XDG_CACHE_HOME: join(root, "home", ".cache"),
          PILOTDECK_SESSION_STORAGE_ROOT: root,
          PILOTDECK_SESSION_TMPDIR: join(root, "tmp", "mcp"),
        },
      };
      if (!this.options.prepareSubprocess) return sessionSpec;
      const prepared = await this.options.prepareSubprocess({
        executable: sessionSpec.command,
        args: sessionSpec.args ?? [],
        cwd: sessionSpec.cwd,
        env: { ...process.env, ...sessionSpec.env },
      });
      return {
        ...sessionSpec,
        command: prepared.executable,
        args: [...prepared.args],
        cwd: prepared.cwd,
        env: prepared.env as Record<string, string>,
      };
    }));
    mcpPortAssemblyRecords({ kind: "session", id: this.options.sessionKey },
      confined && this.options.networkFetch || !this.options.createRuntime ? "McpRuntime" : "application.mcpRuntimeFactory");
    const runtime = confined && this.options.networkFetch
      ? new McpRuntime(specs, { clientOptions: { fetch: this.options.networkFetch } })
      : (this.options.createRuntime ?? createNativeMcpRuntime)(specs);
    this.runtime = runtime;
    try {
      assertMcpRuntimePort(runtime);
      const producer = readModuleAssemblyAssociation(runtime);
      if (producer && producer.bindings.filter(binding => binding.value === runtime).length !== 1) {
        throw new TypeError("MCP producer must retain its original selected runtime binding.");
      }
    }
    catch (error) {
      if (typeof runtime?.stop === "function") {
        try { await runtime.stop(); }
        catch (cleanupError) { throw new AggregateError([error, cleanupError], "Invalid session MCP runtime and cleanup failed."); }
      }
      throw error;
    }
    let registration: ReturnType<SessionMcpRuntimeRegistry["register"]>;
    try { registration = registry.register(this.options.sessionKey, runtime); }
    catch (error) { return rollbackAdmission(error, () => runtime.stop()); }
    releaseReservation();
    try {
      this.options.resources.add("per-session MCP runtime", registration.dispose);
    } catch (error) {
      logCaughtError("cli/SessionMcpRuntimeBundle.SessionMcpRuntimeBundle.compose:122", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: this.options?.sessionKey }));
      return rollbackAdmission(error, registration.dispose);
    }

    try {
      if (strict && !runtime.discoverTools) {
        throw Object.assign(new Error("Strict MCP discovery is unavailable."), { code: "CAPABILITY_UNAVAILABLE" });
      }
      const statuses = await runtime.start();
      for (const status of statuses) {
        if (status.status === "error" && !strict) {
          this.options.onDiagnostic?.(
            `${status.serverId === "funasr" ? "ASR unavailable" : "Per-session MCP unavailable"} ` +
              `(server=${status.serverId}, session=${this.options.sessionKey}): ${status.error ?? "unknown error"}`,
          );
        }
      }
      if (strict && strict.serverIds.some(id => statuses.filter(s => s.serverId === id && s.status === "ready").length !== 1)) {
        throw new Error("Explicit session MCP startup failed.");
      }
      const discovered = strict ? await runtime.discoverTools!({ serverIds: specs.map(spec => spec.id) }) : undefined;
      if (discovered && (discovered.servers.length !== specs.length
        || specs.some((spec, index) => discovered.servers[index]?.serverId !== spec.id
          || discovered.servers[index]?.status !== "ready"))) {
        throw new Error("Strict session MCP discovery failed.");
      }
      const definitions = discovered
        ? createMcpToolDefinitionsFromSpecs(runtime, discovered.servers.flatMap(server => server.tools))
        : await createMcpToolDefinitionsFromRuntime(runtime);
      const retainDefinitions = Reflect.get(runtime, "retainToolDefinitions");
      if (retainDefinitions !== undefined) {
        if (typeof retainDefinitions !== "function") throw new TypeError("MCP definition producer must be a function.");
        Reflect.apply(retainDefinitions, runtime, [definitions]);
      }
      for (const definition of definitions) {
        if (strict && tools.has(definition.name)) throw new Error("Strict session MCP tool name conflicts with an existing tool.");
        if (tools.has(definition.name)) {
          tools.replace(definition);
        } else {
          tools.register(definition);
        }
      }
      if (strict && discovered) strict.onReady(discovered.servers.filter(server => strict.serverIds.includes(server.serverId))
        .map(server => ({ serverId: server.serverId, toolNames: server.tools.map(tool => tool.wireName) })));
    } catch (error) {
      logCaughtError("cli.sessionMcp.startup", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: this.options.sessionKey }, {
        warn: this.options.onDiagnostic ? () => this.options.onDiagnostic!(
          `Per-session MCP startup failed for ${this.options.sessionKey}`, error,
        ) : undefined,
      });
      if (strict) throw error;
    }
    return tools;
    } finally { releaseReservation(); }
  }
}
