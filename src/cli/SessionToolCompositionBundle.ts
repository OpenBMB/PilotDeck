import { logCaughtError } from "../composition/catchLogging.js";
import type { ExtensionResolver } from "../context/extension/ExtensionResolver.js";
import type { ExecutionWorldBundle } from "../tool/execution-world/ExecutionWorldBundle.js";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { validateModuleAssembly, type ModuleAssemblyRecord } from "../composition/moduleAssembly.js";
import {
  filterAvailableTools,
  registerAvailableExtensionToolContributions,
  type PilotDeckToolAvailabilityContext,
  type PilotDeckUnavailableToolDiagnostic,
  type ToolRegistry,
} from "../tool/index.js";

export type SessionToolCompositionResult = {
  registry: ToolRegistry;
  unavailable: PilotDeckUnavailableToolDiagnostic[];
};

export type SessionToolCompositionBundleOptions = {
  sessionKey?: string;
  sessionExecutionWorld?: ExecutionWorldBundle;
  /** Builds the one session-local registry with shared and per-session MCP tools. */
  composeMcpTools: () => Promise<ToolRegistry>;
  /** Frozen extension generation retained by the caller's session resource lease. */
  extension: Pick<ExtensionResolver, "listToolContributions">;
  availability: PilotDeckToolAvailabilityContext;
  excludeTools?: readonly string[];
  isAlwaysOnSession: boolean;
  /** Names contributed by the Always-On runtime, not a second tool registry. */
  alwaysOnToolNames?: readonly string[];
};

/**
 * Application composition for one session's final tool surface.
 *
 * Project tools, plugin contributions, and MCP runtimes remain owned by their
 * existing providers. This bundle only transfers the final session registry to
 * AgentRuntimeScope; intermediate registries are disposed on every path.
 */
export class SessionToolCompositionBundle {
  readonly moduleAssemblyRecords: readonly ModuleAssemblyRecord[];

  constructor(private readonly options: SessionToolCompositionBundleOptions) {
    this.moduleAssemblyRecords = validateModuleAssembly([{
      moduleId: "session-tool-catalogue", instanceId: "session-tool-catalogue", contract: "host.tool-registry", contractVersion: "1",
      implementationId: "ToolRegistry", scope: { kind: "session", id: options.sessionKey ?? RuntimeObservation.current()?.correlation.sessionId ?? "standalone" },
      instancePolicy: "single", owner: "SessionToolCompositionBundle/AgentRuntimeScope",
      provides: [{ port: "tools", version: "1", methods: ["register", "replace", "unregister", "get", "listAll", "dispose"], capabilities: [] }],
      requires: [], requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
      state: [{ entity: "tool.registry", field: "definitions", kind: "authority", source: "retained MCP and extension contributions plus session policy",
        revision: "session composition", persistenceOwner: "none" }],
      lifecycle: { activate: "Validate before composing MCP and extension tools.", ready: "Await contribution availability and reject aliases before publication.",
        stopAccepting: "Agent scope seals execution and then disposes registry.", drain: "ToolRuntime owner drains execution; catalogue owns no running work.",
        dispose: "Transfer final registry to Agent scope; clear intermediate registries.", rollback: "Dispose intermediate and final registries on composition failure." },
      observation: { tracking: "runtime-record", producer: "ToolRuntime", entities: ["tool.execution"],
        queryScope: "Original session shared sink.", gaps: "Catalogue entries are definitions, not separate business entity histories. MCP and extension lifetimes remain with their original leases." },
    }]);
  }

  async compose(): Promise<SessionToolCompositionResult> {
    let working: ToolRegistry | undefined;
    let finalRegistry: ToolRegistry | undefined;
    try {
      working = await this.options.composeMcpTools();
      this.applySessionPolicy(working);

      const availability = await filterAvailableTools(working, this.options.availability);
      finalRegistry = availability.registry;
      const extension = await registerAvailableExtensionToolContributions(
        finalRegistry,
        this.options.sessionExecutionWorld ? {
          listToolContributions: () => (this.options.extension.listToolContributions?.() ?? []).map((contribution) => {
            if (!contribution.tool.bindExecutionWorld) throw new Error(`Extension tool ${contribution.tool.name} has no session execution binding`);
            return { ...contribution, tool: contribution.tool.bindExecutionWorld!(this.options.sessionExecutionWorld!) };
          }),
        } : this.options.extension,
        this.options.availability,
      );

      working.dispose();
      working = undefined;
      return {
        registry: finalRegistry,
        unavailable: [...availability.unavailable, ...extension.unavailable],
      };
    } catch (error) {
      logCaughtError("cli/SessionToolCompositionBundle.SessionToolCompositionBundle.compose:65", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
      finalRegistry?.dispose();
      working?.dispose();
      throw error;
    }
  }

  private applySessionPolicy(registry: ToolRegistry): void {
    for (const name of this.options.excludeTools ?? []) {
      registry.unregister(name);
    }
    if (this.options.isAlwaysOnSession) return;
    for (const name of this.options.alwaysOnToolNames ?? []) {
      registry.unregister(name);
    }
  }
}
