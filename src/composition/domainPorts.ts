import { randomUUID } from "node:crypto";
import { RuntimeObservation } from "../agent/runtime/observation/RuntimeObservation.js";
import { retainSelectedPortAssembly } from "./portAssembly.js";
import type { PluginSkillContribution } from "../extension/plugins/runtime/PluginRuntime.js";
import type {
  SkillAddressInput,
  SkillCreateInput,
  SkillCreateResult,
  SkillDeleteInput,
  SkillDeleteResult,
  SkillImportInput,
  SkillImportResult,
  SkillManagementPort,
  SkillReadResult,
  SkillScanInput,
  SkillScanResult,
  SkillValidateInput,
  SkillValidationResult,
  SkillWriteInput,
  SkillWriteResult,
  SkillsListInput,
  SkillsListResult,
} from "../extension/skills/types.js";
import type { PilotDeckToolDefinition } from "../tool/index.js";
import { HttpModuleClient } from "./HttpModuleClient.js";
import { validateExternalContract } from "./registry.js";
import { MODULE_DOMAIN_IDS, type ExternalModuleBinding, type ModulePortSelection } from "./types.js";
import { currentKnowledgeAuthority } from "./sopCapabilityAuthority.js";
import { knowledgeCoreRequest, knowledgeCoreCapabilities, KNOWLEDGE_CORE_OPERATIONS } from './knowledgeCoreOperations.mjs';

export type { SkillManagementPort } from "../extension/skills/types.js";

export type SkillModulePort = Readonly<{
  list(input: { projectKey?: string | null }): Promise<readonly PluginSkillContribution[]>;
  read(input: { name: string; projectKey?: string | null }): Promise<string | undefined>;
}>;

export type KnowledgeModulePort = Readonly<{
  call(operation: string, input: Record<string, unknown>, signal?: AbortSignal): Promise<unknown>;
}>;

export function createSkillModulePort(binding: ExternalModuleBinding, selection?: ModulePortSelection): SkillModulePort {
  assertBinding("skills", binding);
  const client = new HttpModuleClient(binding);
  let sequence = 0;
  const call = async (operation: string, input: Record<string, unknown>): Promise<unknown> => {
    assertDeclaredMethod(binding, operation, "Skill");
    const response = await client.call({
      runId: "skills",
      operationId: "skills",
      requestId: `skills-${operation}-${++sequence}`,
      module: "skills",
      readOnly: true,
      payload: { operation, input },
    });
    if (!response.ok) throw moduleFailure(response, `Skill module ${operation} failed.`);
    return response.payload?.result;
  };
  return Object.freeze(retainDomainPort<SkillModulePort>({
    async list(input) {
      const value = await call("list", input);
      if (Array.isArray(value)) return value.map(readSkillContribution);
      if (isRecord(value) && Array.isArray(value.items)) return value.items.map(readSkillContribution);
      throw protocolFailure("Skill list result must be an array or a management list result.");
    },
    async read(input) {
      const value = await call("read", input);
      if (value === null || value === undefined) return undefined;
      if (typeof value === "string") return value;
      if (isRecord(value) && typeof value.content === "string") return value.content;
      throw protocolFailure("Skill read result must contain string content or be null.");
    },
  }, "skills", "discovery", binding, selection));
}

/**
 * Build the full SkillManager-compatible management adapter.  Runtime skill
 * discovery above intentionally projects list/read into Plugin contributions;
 * this port preserves the richer CRUD/validation/import/scan result shapes
 * for Gateway callers.
 */
export function createSkillManagementPort(binding: ExternalModuleBinding, selection?: ModulePortSelection): SkillManagementPort {
  assertBinding("skills", binding);
  const client = new HttpModuleClient(binding);
  let sequence = 0;
  const call = async (operation: string, input: Record<string, unknown>): Promise<unknown> => {
    assertDeclaredMethod(binding, operation, "Skill");
    const response = await client.call({
      runId: "skills-management",
      operationId: RuntimeObservation.current()?.correlation.operationId ?? `skills-management-${operation}-${randomUUID()}`,
      requestId: `skills-management-${operation}-${++sequence}`,
      module: "skills",
      readOnly: !["create", "write", "delete", "import"].includes(operation),
      payload: { operation, input },
    });
    if (!response.ok) throw moduleFailure(response, `Skill module ${operation} failed.`);
    return response.payload?.result;
  };
  const result = async <T>(operation: string, input: Record<string, unknown>): Promise<T> => {
    const value = await call(operation, input);
    if (!isRecord(value)) throw protocolFailure(`Skill ${operation} result must be an object.`);
    return value as T;
  };
  return Object.freeze(retainDomainPort<SkillManagementPort>({
    list: (input: SkillsListInput) => result<SkillsListResult>("list", input as Record<string, unknown>),
    read: (input: SkillAddressInput) => result<SkillReadResult>("read", input as Record<string, unknown>),
    write: (input: SkillWriteInput) => result<SkillWriteResult>("write", input as Record<string, unknown>),
    create: (input: SkillCreateInput) => result<SkillCreateResult>("create", input as Record<string, unknown>),
    delete: (input: SkillDeleteInput) => result<SkillDeleteResult>("delete", input as Record<string, unknown>),
    import: (input: SkillImportInput) => result<SkillImportResult>("import", input as Record<string, unknown>),
    validate: (input: SkillValidateInput) => result<SkillValidationResult>("validate", input as Record<string, unknown>),
    scan: (input: SkillScanInput) => result<SkillScanResult>("scan", input as Record<string, unknown>),
  }, "skills", "management", binding, selection));
}

export function createKnowledgeModulePort(binding: ExternalModuleBinding, selection?: ModulePortSelection): KnowledgeModulePort {
  assertBinding("knowledge", binding);
  if (binding.contract === "knowledge-core/v1") return observeKnowledgePort(createIndependentKnowledgePort(binding), binding, selection);
  const client = new HttpModuleClient(binding);
  let sequence = 0;
  return observeKnowledgePort(Object.freeze({
    async call(operation, input, signal) {
      if (!binding.methods.includes(operation)) throw protocolFailure(`Knowledge operation '${operation}' is not declared.`);
      const response = await client.call({
        runId: "knowledge",
        operationId: `knowledge-${operation}-${randomUUID()}`,
        requestId: `knowledge-${operation}-${++sequence}`,
        module: "knowledge",
        readOnly: /^(?:list_|get_|query$|resolve_|export_|lint_)/.test(operation),
        payload: { operation, input, ...(currentKnowledgeAuthority() ? { authorityContext: currentKnowledgeAuthority() } : {}) },
        ...(signal ? { abortSignal: signal } : {}),
      });
      if (!response.ok) throw moduleFailure(response, `Knowledge module ${operation} failed.`);
      return response.payload?.result;
    },
  }), binding, selection);
}

function observeKnowledgePort(port: KnowledgeModulePort, binding: ExternalModuleBinding,
  selection?: ModulePortSelection): KnowledgeModulePort {
  return Object.freeze(retainDomainPort<KnowledgeModulePort>({ async call(operation: string, input: Record<string, unknown>, signal?: AbortSignal) {
    const operationId = `knowledge-${operation}-${randomUUID()}`;
    const observation = RuntimeObservation.current()?.child({ operationId });
    const record = (phase: "started" | "confirmed" | "failed" | "result_unknown") => observation?.record("request", "knowledge.operation", {
      entityChange: { entity: { type: "knowledge.operation", id: operationId, owner: "KnowledgeModulePort", scope: "operation" }, action: operation, phase },
    });
    record("started");
    try {
      const result = await (observation ? observation.run(() => port.call(operation, input, signal)) : port.call(operation, input, signal));
      record("confirmed");
      return result;
    } catch (error) {
      record(isRecord(error) && error.outcome === "result_unknown" ? "result_unknown" : "failed");
      throw error;
    }
  } }, "knowledge", "call", binding, selection));
}

function assertBinding(slot: "skills" | "knowledge", binding: ExternalModuleBinding): void {
  if (!binding.implementationId.trim()) throw new Error(`modules.${slot}.implementationId must not be empty.`);
  const error = validateExternalContract({
    slot, contract: binding.contract, transport: binding.transport, methods: binding.methods,
  });
  if (error) throw new Error(error);
}

function retainDomainPort<T extends object>(port: T, slot: "skills" | "knowledge", purpose: string,
  binding: ExternalModuleBinding, selection: ModulePortSelection | undefined): T {
  // Legacy callers have not supplied lifetime authority; do not invent a scope.
  if (!selection) return port;
  const version = binding.contract.slice(binding.contract.lastIndexOf("/v") + 2);
  return retainSelectedPortAssembly(port, {
    moduleId: MODULE_DOMAIN_IDS[slot], adapterId: `${binding.transport}:${slot}:${purpose}`,
    contract: binding.contract, version, implementationId: binding.implementationId,
    scope: selection.scope, instancePolicy: selection.instancePolicy, owner: "domainPorts",
    methods: slot === "knowledge" ? ["call"] : purpose === "discovery" ? ["list", "read"]
      : ["list", "read", "write", "create", "delete", "import", "validate", "scan"],
    lifecycle: { activate: "Validate host selection before constructing HTTP port.", ready: "Validate remote manifest/capabilities before call dispatch.",
      stopAccepting: "Caller owns port admission.", drain: "Await admitted call and response body.", dispose: "Each HTTP request releases its local controller.", rollback: "No automatic command replay or domain rollback." },
    entities: slot === "knowledge" ? ["knowledge.operation"] : ["skill"],
    gaps: "Local adapter selection only; remote scope/policy/history and complete domain graph are not certified.",
  });
}

function createIndependentKnowledgePort(binding: ExternalModuleBinding): KnowledgeModulePort {
  return Object.freeze({
    async call(operation, input, signal) {
      signal?.throwIfAborted();
      assertDeclaredMethod(binding, operation, "Knowledge Core");
      if (currentKnowledgeAuthority()) {
        throw protocolFailure("Knowledge Core does not accept an SD capability lease.");
      }
      const token = binding.credentialEnv ? process.env[binding.credentialEnv]?.trim() : undefined;
      if (binding.credentialEnv && !token) throw protocolFailure("Knowledge credential is unavailable.");
      const timeout = AbortSignal.timeout(binding.timeoutMs ?? 120_000);
      const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const capabilities = await knowledgeCoreCapabilities(binding, fetch, requestSignal);
      const request = knowledgeCoreRequest(operation, input, binding, capabilities);
      const url = request.url;
      const payload = request.body === undefined ? undefined : JSON.stringify(request.body);
      let response: Response;
      let body;
      try {
        response = await fetch(url, {
          method: request.method,
          headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
          signal: requestSignal,
          body: payload,
        });
        body = response.headers.get('content-type')?.includes('application/zip')
          ? { filename: 'knowledge.okf.zip', content_base64: Buffer.from(await response.arrayBuffer()).toString('base64') }
          : await response.json();
      } catch (error) {
        const code = signal?.aborted ? "MODULE_ABORTED" : timeout.aborted ? "MODULE_TIMEOUT" : "MODULE_TRANSPORT_UNAVAILABLE";
        throw Object.assign(new Error(error instanceof Error ? error.message : "Knowledge request could not be completed", { cause: error }),
          { name: error instanceof Error ? error.name : "Error", code,
            ...(KNOWLEDGE_CORE_OPERATIONS[operation as keyof typeof KNOWLEDGE_CORE_OPERATIONS]?.write ? { outcome: "result_unknown" as const } : {}) });
      }
      if (!response.ok) throw Object.assign(new Error(typeof body.detail === 'string' ? body.detail : 'Knowledge request failed'), { status: response.status });
      if (operation === 'list_spaces') {
        const allowed = new Set(binding.spaces?.map(space => space.id));
        return body.filter((space: { id: string }) => allowed.has(space.id));
      }
      return body;
    },
  });
}

function assertDeclaredMethod(binding: ExternalModuleBinding, operation: string, owner: string): void {
  if (!binding.methods.includes(operation)) throw protocolFailure(`${owner} operation '${operation}' is not declared.`);
}

export function createKnowledgeQueryTool(
  port: KnowledgeModulePort,
  scope: Pick<ExternalModuleBinding, "tenantId" | "actorUserId" | "agentId" | "credentialEnv"> = {},
): PilotDeckToolDefinition {
  const bindingHasReadCredential = "credentialEnv" in scope && typeof scope.credentialEnv === "string";
  return {
    name: "knowledge_query",
    description: "Query the configured knowledge module for grounded evidence and citations. Provide a query, optionally knowledge_base_ids and model_id. Set use_model to false for lexical retrieval.",
    kind: "custom",
    inputSchema: {
      type: "object",
      required: ["query"],
      additionalProperties: true,
      properties: { query: { type: "string" }, knowledge_base_ids: { type: "array", items: { type: "string" } }, model_id: { type: "string" }, use_model: { type: "boolean" } },
    },
    isReadOnly: () => true,
    isConcurrencySafe: () => true,
    async execute(input, context) {
      const modelInput = input as Record<string, unknown>;
      if (bindingHasReadCredential && Object.keys(modelInput).some(key =>
          ["tenantId", "tenant_id", "actorUserId", "actor_user_id", "agentId", "agent_id", "modelConfigId", "model_config_id"].includes(key))) {
        throw protocolFailure("Knowledge query cannot supply identity or an SD model selection.");
      }
      const result = await port.call("query", bindingHasReadCredential ? modelInput : {
        ...modelInput,
        ...(scope.tenantId ? { tenantId: scope.tenantId } : {}),
        ...(scope.actorUserId ? { actorUserId: scope.actorUserId } : {}),
        ...(scope.agentId ? { agentId: scope.agentId } : {}),
      }, context.abortSignal);
      return { content: [{ type: "json", value: result }], data: result };
    },
  };
}

function readSkillContribution(value: unknown): PluginSkillContribution {
  if (!isRecord(value)) {
    throw protocolFailure("Skill list item requires name and path.");
  }
  // SkillManager's management list exposes a display name and the immutable
  // command slug. Agent tool calls use the slug, so preserve it when present.
  const name = typeof value.slug === "string" ? value.slug : value.name;
  const path = typeof value.path === "string" ? value.path : value.skillFile;
  if (typeof name !== "string" || typeof path !== "string") {
    throw protocolFailure("Skill list item requires name and path.");
  }
  return {
    name,
    path,
    ...(typeof value.description === "string" ? { description: value.description } : {}),
    ...(typeof value.content === "string" ? { content: value.content } : {}),
    ...(typeof value.namespace === "string" ? { namespace: value.namespace } : {}),
  };
}

function moduleFailure(response: { code?: string; error?: Record<string, unknown> }, fallback: string): Error & { code?: string } {
  const error = Object.assign(new Error(String(response.error?.message ?? response.code ?? fallback)), {
    code: response.code,
    retryability: response.error?.retryability,
    details: response.error?.details,
  });
  return error;
}

function protocolFailure(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: "MODULE_PROTOCOL_INCOMPATIBLE" });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
