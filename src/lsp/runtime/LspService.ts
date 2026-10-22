import { extname, isAbsolute, relative, resolve } from "node:path";
import { logCatch } from "../../tool/catchLogging.js";
import type { LspProvider, LspQueryRequest, LspQueryResult, LspService as LspServicePort, LspSessionExecution } from "../protocol/types.js";
import { LspError } from "../protocol/errors.js";
import { validateModuleAssembly, type ModuleAssemblyRecord, type ModuleAssemblyScope } from "../../composition/moduleAssembly.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
import { randomUUID } from "node:crypto";

/** Native provider registry and per-query provider selection. */
export class LspService implements LspServicePort {
  private readonly providers = new Map<string, LspProvider>();
  private readonly extensions = new Map<string, LspProvider>();
  private disposed = false;
  private disposePromise?: Promise<void>;
  private readonly observation = RuntimeObservation.current();

  constructor() {
    const correlation = this.observation?.correlation;
    lspServiceAssemblyRecords(correlation?.projectId ?? "standalone", "LspService",
      correlation?.sessionId && correlation.sessionId !== "$project" ? { kind: "session", id: correlation.sessionId }
        : { kind: "project", id: correlation?.projectId ?? "standalone" });
  }

  bindSession(execution: LspSessionExecution): LspService {
    if (this.disposed) throw new LspError("LSP service is disposed", "LSP_DISPOSED");
    const bound = new LspService();
    for (const provider of this.providers.values()) {
      if (!provider.bindSession) throw new LspError(`LSP provider ${provider.id} cannot bind session execution`, "LSP_UNAVAILABLE");
      bound.registerProvider(provider.bindSession(execution));
    }
    return bound;
  }

  registerProvider(provider: LspProvider): () => Promise<void> {
    if (this.disposed) throw new LspError("LSP service is disposed", "LSP_DISPOSED");
    validateProvider(provider);
    lspProviderAssemblyRecords(provider, this.observation?.correlation.sessionId && this.observation.correlation.sessionId !== "$project"
      ? { kind: "session", id: this.observation.correlation.sessionId }
      : this.observation?.correlation.projectId ? { kind: "project", id: this.observation.correlation.projectId }
        : { kind: "process", id: "standalone" });
    const extensions = Object.keys(provider.extensionToLanguage).map(normalizeExtension);
    if (this.providers.has(provider.id) || extensions.some((extension) => this.extensions.has(extension))) {
      throw new LspError(`LSP provider ${provider.id} conflicts with an existing provider`, "LSP_CONFLICT");
    }
    this.providers.set(provider.id, provider);
    for (const extension of extensions) this.extensions.set(extension, provider);
    let releasePromise: Promise<void> | undefined;
    return () => releasePromise ??= (async () => {
      if (this.providers.get(provider.id) !== provider) return;
      this.providers.delete(provider.id);
      for (const extension of extensions) {
        if (this.extensions.get(extension) === provider) this.extensions.delete(extension);
      }
      await provider.dispose?.();
    })();
  }

  async query(request: LspQueryRequest, signal?: AbortSignal): Promise<LspQueryResult> {
    if (this.disposed) throw new LspError("LSP service is disposed", "LSP_DISPOSED");
    validateRequest(request);
    const provider = this.extensions.get(normalizeExtension(extname(request.filePath)));
    if (!provider) {
      throw new LspError(`No LSP provider is registered for ${extname(request.filePath) || "the requested file"}`, "LSP_UNAVAILABLE");
    }
    const extension = normalizeExtension(extname(request.filePath));
    const languageId = provider.extensionToLanguage[extension];
    const current = RuntimeObservation.current();
    const root = this.observation ?? current;
    const operationId = randomUUID();
    const observation = current ? root?.remote(current.correlation, { operationId, parentOperationId: current.correlation.operationId })
      : root?.child({ operationId });
    return observation ? observation.run(() => provider.query({ ...request, languageId }, signal))
      : provider.query({ ...request, languageId }, signal);
  }

  dispose(): Promise<void> {
    if (this.disposePromise) return this.disposePromise;
    this.disposed = true;
    return this.disposePromise = this.disposeProviders();
  }

  private async disposeProviders(): Promise<void> {
    const providers = [...this.providers.values()];
    this.providers.clear();
    this.extensions.clear();
    const results = await Promise.allSettled(providers.map((provider) => provider.dispose?.()));
    const errors = results.filter((result): result is PromiseRejectedResult => result.status === "rejected").map((result) => {
      logCatch("warn", "lsp.service.dispose", result.reason);
      return result.reason;
    });
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Failed to dispose LSP providers.");
  }
}

/** The local service Port contract has no relationship to the LSP wire version. */
export function lspServiceAssemblyRecords(projectId: string, implementationId: string,
  scope: ModuleAssemblyScope = { kind: "project", id: projectId }): readonly ModuleAssemblyRecord[] {
  return validateModuleAssembly([{
    moduleId: "lsp-service", instanceId: "lsp-service", contract: "host.lsp-service", contractVersion: "1", implementationId,
    scope, instancePolicy: "single",
    provides: [{ port: "lsp-service", version: "1", methods: ["registerProvider", "query", "dispose"], capabilities: [] }], requires: [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "ProjectRuntimeResourcesBundle",
    state: [{ entity: "lsp.service", field: "extensionBindings", kind: "authority", source: "registered original LspProvider instances",
      revision: "registration", persistenceOwner: "none" }],
    lifecycle: { activate: "Validate selected service before factory invocation.", ready: "Validate returned required Port methods before publication.",
      stopAccepting: "Native dispose synchronously seals registration and queries.", drain: "Original service awaits provider disposal.",
      dispose: "Project generation releases the selected service.", rollback: "Resources bundle retains returned service for partial stage cleanup." },
    observation: { tracking: "incomplete", producer: "NodeStdioLspProvider", entities: ["lsp.query"],
      queryScope: "Original bound project/session shared sink.", gaps: "Service registry is a capability catalogue; selected providers own query facts. Injected service internals and observations are not inferred." },
  }]);
}

export function lspProviderAssemblyRecords(provider: Pick<LspProvider, "id" | "extensionToLanguage"> & Partial<Pick<LspProvider, "bindSession" | "dispose">>,
  scope: ModuleAssemblyScope, methods = ["query", ...(provider.bindSession ? ["bindSession"] : []), ...(provider.dispose ? ["dispose"] : [])],
  implementationId = "host-selected:LspProvider"): readonly ModuleAssemblyRecord[] {
  return validateModuleAssembly([{
    moduleId: "lsp-provider", instanceId: provider.id, contract: "host.lsp-provider", contractVersion: "1",
    implementationId, scope, instancePolicy: "parallel",
    provides: [{ port: "lsp", version: "1", methods, capabilities: Object.keys(provider.extensionToLanguage) }], requires: [],
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [], owner: "LspService/provider",
    state: [{ entity: "lsp.query", field: "process", kind: "ephemeral", source: "selected provider query",
      revision: "operation", persistenceOwner: "none" }],
    lifecycle: { activate: "Validate provider before publishing extension bindings.", ready: "Registration validates provider identity and extensions.",
      stopAccepting: "Service/provider reject queries once disposing.", drain: "Native provider awaits preparation and process shutdown.",
      dispose: "Owner awaits provider disposal and actual native child close.", rollback: "Registration conflict publishes no binding." },
    observation: { tracking: implementationId === "createNodeStdioLspProvider" && RuntimeObservation.current() ? "runtime-record" : "incomplete", producer: "NodeStdioLspProvider", entities: ["lsp.query"],
      queryScope: "Shared sink in the original bound session/project.", gaps: "Process-local query observations; injected providers must emit their own facts, no reconstructed history." },
  }]);
}

function validateProvider(provider: LspProvider): void {
  if (!provider || typeof provider.id !== "string" || provider.id.trim() === "") {
    throw new LspError("LSP provider id must be a non-empty string", "LSP_INVALID_PROVIDER");
  }
  if (!provider.extensionToLanguage || typeof provider.extensionToLanguage !== "object") {
    throw new LspError(`LSP provider ${provider.id} has no extension mapping`, "LSP_INVALID_PROVIDER");
  }
  if (typeof provider.query !== "function" || (provider.bindSession !== undefined && typeof provider.bindSession !== "function")
    || (provider.dispose !== undefined && typeof provider.dispose !== "function")) {
    throw new LspError(`LSP provider ${provider.id} has invalid Port methods`, "LSP_INVALID_PROVIDER");
  }
  const entries = Object.entries(provider.extensionToLanguage);
  if (entries.length === 0) throw new LspError(`LSP provider ${provider.id} has no extensions`, "LSP_INVALID_PROVIDER");
  for (const [extension, language] of entries) {
    if (normalizeExtension(extension) !== extension || typeof language !== "string" || language.trim() === "") {
      throw new LspError(`LSP provider ${provider.id} has an invalid extension mapping`, "LSP_INVALID_PROVIDER");
    }
  }
}

function normalizeExtension(extension: string): string {
  const normalized = extension.trim().toLowerCase();
  return normalized.startsWith(".") ? normalized : `.${normalized}`;
}

function validateRequest(request: LspQueryRequest): void {
  if (!request.workspaceRoot || request.workspaceRoot.trim() === "") {
    throw new LspError("LSP query requires a workspace root", "LSP_WORKSPACE_REQUIRED");
  }
  if (!request.filePath || request.filePath.trim() === "") throw new LspError("LSP query requires a file path", "LSP_MALFORMED_RESPONSE");
  if (!Number.isInteger(request.position.line) || request.position.line < 0 || !Number.isInteger(request.position.character) || request.position.character < 0) {
    throw new LspError("LSP position must contain non-negative integer coordinates", "LSP_MALFORMED_RESPONSE");
  }
  // Keep path containment in the service contract so providers cannot accidentally index outside
  // the caller's workspace. Providers still canonicalize and re-check before reading.
  const workspace = resolve(request.workspaceRoot);
  const file = resolve(workspace, request.filePath);
  const escaped = relative(workspace, file).startsWith("..") || isAbsolute(relative(workspace, file));
  if (escaped) throw new LspError(`LSP source ${request.filePath} resolves outside the workspace`, "LSP_MALFORMED_RESPONSE");
}
