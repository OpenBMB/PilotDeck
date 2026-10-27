import { isAbsolute, join, resolve } from "node:path";
import { KNOWLEDGE_AGENT_METHODS } from '../../composition/knowledgeCoreOperations.mjs';
import { validateLocalKnowledgeRuntime } from '../../composition/localKnowledgeRuntime.mjs';
import { isRecord } from "../../model/config/schema.js";
import { resolveApiKey } from "../../model/config/resolveCredentials.js";
import { STAFFDECK_SOP_CONTRACT, STAFFDECK_SOP_TRANSPORT, } from "../../sop/staffdeck/types.js";
import { logLoopCatch } from "../../agent/loop/catchLogging.js";
import { parseModuleWebProfileSettings } from "./moduleWebProfileSettings.mjs";
import { MODULE_HTTP_TRANSPORT, MODULE_SLOT_CONTRACTS, supportedContract, supportedMethods, validateExternalContract, } from "../../composition/index.js";
const CORE_MODULE_NAMES = ["agentLoop", "skills", "modelProvider", "tools", "context", "knowledge"];
/** Parse the first supported composition profile without silently changing ownership. */
export function parseModulesConfig(raw, pilotHome, diagnostics, env = process.env) {
    if (raw === undefined || raw === null)
        return undefined;
    if (!isRecord(raw)) {
        fatal(diagnostics, "MODULES_INVALID", "modules must be an object.", "modules");
        return undefined;
    }
    // Web-only settings share validation, but do not enter native module bindings.
    diagnostics.push(...parseModuleWebProfileSettings(raw).diagnostics);
    for (const key of Object.keys(raw)) {
        if (![...CORE_MODULE_NAMES, "sop"].includes(key)) {
            warning(diagnostics, "MODULES_UNKNOWN_FIELD", `Unknown modules field '${key}'.`, `modules.${key}`);
        }
    }
    const core = Object.fromEntries(CORE_MODULE_NAMES.map((name) => [name, parseCoreModule(name, raw[name], diagnostics)]));
    if (isExternalBinding(core.agentLoop)
        && CORE_MODULE_NAMES.some((name) => name !== "agentLoop" && isExternalBinding(core[name]))) {
        for (const name of CORE_MODULE_NAMES) {
            if (core[name])
                continue;
            fatal(diagnostics, "MODULE_CORE_BINDING_REQUIRED", `modules.${name} must be explicitly bound when any external core module is selected.`, `modules.${name}`);
        }
    }
    const sop = parseSopModule(raw.sop, pilotHome, diagnostics, env);
    if (isRecord(raw.sop) && raw.sop.enabled === false && env.PILOTDECK_SOP_V4_ENDPOINT) {
        fatal(diagnostics, "SOP_V4_CONFIG_CONFLICT", "Disabled modules.sop conflicts with PILOTDECK_SOP_V4_ENDPOINT.", "modules.sop");
    }
    return {
        ...(core.agentLoop ? { agentLoop: core.agentLoop } : {}),
        ...(core.skills ? { skills: core.skills } : {}),
        ...(core.modelProvider ? { modelProvider: core.modelProvider } : {}),
        ...(core.tools ? { tools: core.tools } : {}),
        ...(core.context ? { context: core.context } : {}),
        ...(sop ? { sop } : {}),
        ...(core.knowledge ? { knowledge: core.knowledge } : {}),
    };
}
function isExternalBinding(value) {
    return value !== undefined && "implementationId" in value;
}
function parseCoreModule(name, value, diagnostics) {
    if (value === undefined || value === null)
        return undefined;
    const path = `modules.${name}`;
    if (!isRecord(value)) {
        fatal(diagnostics, "MODULE_INVALID", `${path} must be an object.`, path);
        return undefined;
    }
    if (value.stateMode !== undefined) {
        fatal(diagnostics, "MODULE_STATE_MODE_UNSUPPORTED", `${path}.stateMode is not part of the published module contract and cannot be accepted implicitly.`, `${path}.stateMode`);
    }
    warnUnknownKeys(value, [
        "enabled", "provider", "implementationId", "contract", "transport", "endpoint",
        "manifestPath", "callPath", "timeoutMs", "methods", "agentMethods", "catalog", "frontendModule",
        "command", "args", "env", "host", "port", "connectTimeoutMs", "deployment",
        "defaultBaseId", "resultLimit", "tenantId", "actorUserId", "agentId", "credentialEnv",
        "spaceId", "spaces", "pilotDeckUserId", "readOnly", "namespace", "capabilitiesCredentialEnv", "localRuntime",
    ], path, diagnostics);
    if (value.enabled === false && (name === "skills" || name === "knowledge")) {
        return { enabled: false };
    }
    if (value.enabled !== true) {
        fatal(diagnostics, "MODULE_ENABLED_INVALID", `${path}.enabled must be true for a required binding.`, `${path}.enabled`);
        return undefined;
    }
    if (value.localRuntime !== undefined && (name !== 'knowledge' || value.contract !== 'knowledge-core/v1')) {
        fatal(diagnostics, 'MODULE_LOCAL_RUNTIME_INVALID', 'localRuntime requires knowledge-core/v1.', `${path}.localRuntime`);
        return undefined;
    }
    const hasExternal = value.implementationId !== undefined || value.contract !== undefined
        || value.transport !== undefined || value.endpoint !== undefined || value.methods !== undefined
        || value.deployment !== undefined;
    if (value.provider !== undefined && hasExternal) {
        fatal(diagnostics, "MODULE_BINDING_CONFLICT", `${path} must use either provider or protocol binding fields, not both.`, path);
        return undefined;
    }
    if (!hasExternal) {
        if (value.provider !== "pilotdeck") {
            fatal(diagnostics, "MODULE_PROVIDER_UNSUPPORTED", `${path} provider must be pilotdeck or use a protocol binding.`, `${path}.provider`);
            return undefined;
        }
        return { enabled: true, provider: "pilotdeck" };
    }
    return parseExternalModule(name, value, diagnostics);
}
function parseExternalModule(slot, value, diagnostics) {
    const path = `modules.${slot}`;
    const implementationId = nonEmptyText(value.implementationId);
    const contract = nonEmptyText(value.contract);
    const transport = nonEmptyText(value.transport);
    const endpoint = nonEmptyText(value.endpoint);
    const manifestPath = nonEmptyText(value.manifestPath) ?? "/module-manifest";
    const callPath = nonEmptyText(value.callPath) ?? "/v2/module/call";
    const timeoutMs = optionalPositiveInteger(value.timeoutMs);
    const parsedMethods = value.methods === undefined ? undefined : readStringArray(value.methods);
    const methods = parsedMethods ?? (contract === "knowledge-core/v1" ? ["query", "resolve_citation"] : supportedMethods(slot));
    if (!implementationId)
        fatal(diagnostics, "MODULE_IMPLEMENTATION_ID_INVALID", `${path}.implementationId must be a non-empty string.`, `${path}.implementationId`);
    if (!contract)
        fatal(diagnostics, "MODULE_CONTRACT_INVALID", `${path}.contract must be a non-empty string.`, `${path}.contract`);
    if (!transport)
        fatal(diagnostics, "MODULE_TRANSPORT_INVALID", `${path}.transport must be a non-empty string.`, `${path}.transport`);
    if (slot === "agentLoop") {
        if (value.methods !== undefined && !parsedMethods)
            fatal(diagnostics, "MODULE_METHODS_INVALID", `${path}.methods must be a non-empty array of unique strings.`, `${path}.methods`);
        return parseExternalAgentLoop(value, diagnostics, implementationId, contract, transport, methods, parsedMethods !== undefined || value.methods === undefined);
    }
    if (!endpoint || !isHttpUrl(endpoint))
        fatal(diagnostics, "MODULE_ENDPOINT_INVALID", `${path}.endpoint must be an absolute http(s) URL.`, `${path}.endpoint`);
    if (!manifestPath.startsWith("/"))
        fatal(diagnostics, "MODULE_MANIFEST_PATH_INVALID", `${path}.manifestPath must start with '/'.`, `${path}.manifestPath`);
    if (!callPath.startsWith("/"))
        fatal(diagnostics, "MODULE_CALL_PATH_INVALID", `${path}.callPath must start with '/'.`, `${path}.callPath`);
    if (value.timeoutMs !== undefined && timeoutMs === undefined)
        fatal(diagnostics, "MODULE_TIMEOUT_INVALID", `${path}.timeoutMs must be a positive integer.`, `${path}.timeoutMs`);
    if (value.methods !== undefined && !parsedMethods)
        fatal(diagnostics, "MODULE_METHODS_INVALID", `${path}.methods must be a non-empty array of unique strings.`, `${path}.methods`);
    if (contract && transport) {
        const error = validateExternalContract({ slot, contract, transport, methods });
        if (error)
            fatal(diagnostics, "MODULE_CONTRACT_UNSUPPORTED", error, path);
    }
    const tools = slot === "tools" ? readToolCatalog(value.catalog, diagnostics, `${path}.catalog`) : undefined;
    const deployment = parseDeployment(value.deployment, path, diagnostics);
    const frontendModule = nonEmptyText(value.frontendModule);
    const tenantId = nonEmptyText(value.tenantId);
    const actorUserId = nonEmptyText(value.actorUserId);
    const agentId = nonEmptyText(value.agentId);
    const credentialEnv = nonEmptyText(value.credentialEnv);
    if (slot === "knowledge" && contract === "knowledge-core/v1") {
        let localRuntime;
        if (value.localRuntime !== undefined) {
            try {
                localRuntime = validateLocalKnowledgeRuntime(value.localRuntime, endpoint ?? '');
            }
            catch (error) {
                fatal(diagnostics, 'MODULE_LOCAL_RUNTIME_INVALID', error instanceof Error ? error.message : 'Invalid localRuntime', `${path}.localRuntime`);
                return undefined;
            }
        }
        if (validateExternalContract({ slot, contract, transport: transport || '', methods })
            || value.methods !== undefined && !parsedMethods)
            return undefined;
        const agentMethods = value.agentMethods === undefined ? (methods.includes('query') ? ['query'] : [])
            : Array.isArray(value.agentMethods) && value.agentMethods.length === 0 ? [] : readStringArray(value.agentMethods);
        if (!agentMethods || agentMethods.some(method => !methods.includes(method) || !KNOWLEDGE_AGENT_METHODS.includes(method))) {
            fatal(diagnostics, 'MODULE_KNOWLEDGE_AGENT_METHODS_INVALID', `${path}.agentMethods must contain supported Agent operations declared in methods.`, path);
            return undefined;
        }
        const capabilitiesCredentialEnv = nonEmptyText(value.capabilitiesCredentialEnv);
        if (value.capabilitiesCredentialEnv !== undefined && (!capabilitiesCredentialEnv || !/^[A-Z][A-Z0-9_]*$/.test(capabilitiesCredentialEnv))) {
            fatal(diagnostics, "MODULE_CREDENTIAL_ENV_INVALID", `${path}.capabilitiesCredentialEnv must name a server environment variable.`, path);
            return undefined;
        }
        if (value.credentialEnv !== undefined && (!credentialEnv || !/^[A-Z][A-Z0-9_]*$/.test(credentialEnv))) {
            fatal(diagnostics, "MODULE_CREDENTIAL_ENV_INVALID", `${path}.credentialEnv must name a server environment variable.`, path);
            return undefined;
        }
        const spaceId = nonEmptyText(value.spaceId);
        const pilotDeckUserId = nonEmptyText(value.pilotDeckUserId);
        const spaces = Array.isArray(value.spaces) ? value.spaces.filter(isRecord).map(row => ({
            id: nonEmptyText(row.id), name: nonEmptyText(row.name),
        })) : [];
        if ((spaceId || spaces.length) && (!spaceId || !spaces.length || spaces.some(row => !row.id) || !spaces.some(row => row.id === spaceId)
            || new Set(spaces.map(row => row.id)).size !== spaces.length) || !pilotDeckUserId) {
            fatal(diagnostics, "MODULE_KNOWLEDGE_SPACES_INVALID", `${path} requires pilotDeckUserId; scoped bindings require unique spaces and a default spaceId.`, path);
            return undefined;
        }
        if (tenantId || actorUserId || agentId) {
            fatal(diagnostics, "MODULE_KNOWLEDGE_IDENTITY_INVALID", `${path} uses spaces and bearer identity, not employee identity fields.`, path);
            return undefined;
        }
        if (!implementationId || !endpoint || !isHttpUrl(endpoint) || transport !== "rest-http-v1")
            return undefined;
        return { enabled: true, implementationId, contract, transport, endpoint,
            manifestPath: "/api/km/config", callPath: "/api/km/v1", methods, agentMethods, ...(spaceId ? { spaceId } : {}),
            spaces: spaces, pilotDeckUserId,
            namespace: nonEmptyText(value.namespace) || 'local',
            ...(localRuntime ? { localRuntime } : {}),
            ...(capabilitiesCredentialEnv ? { capabilitiesCredentialEnv } : {}),
            ...(credentialEnv ? { credentialEnv } : {}), ...(timeoutMs ? { timeoutMs } : {}),
            ...(value.readOnly === true ? { readOnly: true } : {}),
            frontendModule: frontendModule === 'staffdeck.knowledge' ? 'knowledge-core' : frontendModule ?? 'knowledge-core',
            ...(deployment ? { deployment } : {}), };
    }
    if (value.agentMethods !== undefined)
        fatal(diagnostics, 'MODULE_KNOWLEDGE_AGENT_METHODS_INVALID', 'agentMethods requires knowledge-core/v1.', path);
    if (value.credentialEnv !== undefined && (slot !== "knowledge" || !credentialEnv
        || !/^[A-Z][A-Z0-9_]*$/.test(credentialEnv))) {
        fatal(diagnostics, "MODULE_CREDENTIAL_ENV_INVALID", `${path}.credentialEnv must name a server environment variable for Knowledge only.`, `${path}.credentialEnv`);
    }
    if (credentialEnv && slot === "knowledge") {
        const targetPath = /^\/api\/v1\/agents\/([^/]+)\/knowledge-module\/v2\/module\/call$/.exec(callPath);
        if (implementationId !== "staffdeck.knowledge"
            || manifestPath !== "/api/v1/knowledge-module/module-manifest"
            || !targetPath || !agentId || targetPath[1] !== encodeURIComponent(agentId)
            || tenantId || actorUserId) {
            fatal(diagnostics, "MODULE_AUTHENTICATED_KNOWLEDGE_BINDING_INVALID", `${path} must bind the public Knowledge read endpoint and its fixed agentId without caller identity fields.`, path);
        }
    }
    if (slot === "tools" && (!tools || tools.length === 0)) {
        fatal(diagnostics, "MODULE_TOOL_CATALOG_REQUIRED", `${path}.catalog must declare at least one tool for the synchronous ToolPort list operation.`, `${path}.catalog`);
    }
    if (!implementationId || !contract || transport !== MODULE_HTTP_TRANSPORT || !endpoint || !isHttpUrl(endpoint))
        return undefined;
    return {
        enabled: true,
        implementationId,
        contract,
        transport: MODULE_HTTP_TRANSPORT,
        endpoint,
        manifestPath,
        callPath,
        methods,
        ...(timeoutMs === undefined ? {} : { timeoutMs }),
        ...(tools ? { tools } : {}),
        ...(frontendModule ? { frontendModule } : {}),
        ...(tenantId ? { tenantId } : {}),
        ...(actorUserId ? { actorUserId } : {}),
        ...(agentId ? { agentId } : {}),
        ...(credentialEnv && slot === "knowledge" ? { credentialEnv } : {}),
        ...(deployment ? { deployment } : {}),
    };
}
function parseExternalAgentLoop(value, diagnostics, implementationId, contract, transport, methods, methodsValid) {
    const path = "modules.agentLoop";
    if (contract && transport) {
        const error = validateExternalContract({ slot: "agentLoop", contract, transport, methods });
        if (error)
            fatal(diagnostics, "MODULE_CONTRACT_UNSUPPORTED", error, path);
    }
    if (transport === "module-stdio-v2") {
        const command = nonEmptyText(value.command);
        const args = value.args === undefined ? [] : readStringArrayAllowEmpty(value.args);
        const env = readStringRecord(value.env);
        if (!command)
            fatal(diagnostics, "MODULE_COMMAND_INVALID", `${path}.command must be a non-empty string.`, `${path}.command`);
        if (value.args !== undefined && !args)
            fatal(diagnostics, "MODULE_ARGS_INVALID", `${path}.args must be an array of strings.`, `${path}.args`);
        if (value.env !== undefined && !env)
            fatal(diagnostics, "MODULE_ENV_INVALID", `${path}.env must contain string values.`, `${path}.env`);
        const deployment = parseDeployment(value.deployment, path, diagnostics);
        if (!implementationId || contract !== supportedContract("agentLoop") || !command || !args || !methodsValid)
            return undefined;
        const frontendModule = nonEmptyText(value.frontendModule);
        return { enabled: true, implementationId, contract: MODULE_SLOT_CONTRACTS.agentLoop, transport, methods, command, args, ...(env ? { env } : {}), ...(frontendModule ? { frontendModule } : {}), ...(deployment ? { deployment } : {}) };
    }
    if (transport === "module-tcp-v2") {
        const host = nonEmptyText(value.host);
        const port = optionalPort(value.port);
        const connectTimeoutMs = optionalPositiveInteger(value.connectTimeoutMs);
        const deployment = parseDeployment(value.deployment, path, diagnostics);
        if (!host)
            fatal(diagnostics, "MODULE_HOST_INVALID", `${path}.host must be a non-empty string.`, `${path}.host`);
        if (!port)
            fatal(diagnostics, "MODULE_PORT_INVALID", `${path}.port must be an integer between 1 and 65535.`, `${path}.port`);
        if (value.connectTimeoutMs !== undefined && connectTimeoutMs === undefined)
            fatal(diagnostics, "MODULE_TIMEOUT_INVALID", `${path}.connectTimeoutMs must be a positive integer.`, `${path}.connectTimeoutMs`);
        if (!implementationId || contract !== supportedContract("agentLoop") || !host || !port || !methodsValid)
            return undefined;
        const frontendModule = nonEmptyText(value.frontendModule);
        return { enabled: true, implementationId, contract: MODULE_SLOT_CONTRACTS.agentLoop, transport, methods, host, port, ...(connectTimeoutMs ? { connectTimeoutMs } : {}), ...(frontendModule ? { frontendModule } : {}), ...(deployment ? { deployment } : {}) };
    }
    return undefined;
}
function parseSopModule(value, pilotHome, diagnostics, env) {
    if (value === undefined || value === null)
        return undefined;
    const path = "modules.sop";
    if (!isRecord(value)) {
        fatal(diagnostics, "SOP_MODULE_INVALID", `${path} must be an object.`, path);
        return undefined;
    }
    if (value.stateMode !== undefined) {
        fatal(diagnostics, "MODULE_STATE_MODE_UNSUPPORTED", `${path}.stateMode is not part of the published SOP contract and cannot be accepted implicitly.`, `${path}.stateMode`);
    }
    warnUnknownKeys(value, [
        "enabled", "provider", "implementationId", "contract", "transport", "manifestPath", "hostAdapter", "localRuntime", "credentialEnv", "approval", "management",
        "endpoint", "definitionsPath", "defaultSopId", "discoveryEndpoint", "discoveryAgentId",
        "discoveryApiKey", "discoveryPath", "discoveryTimeoutMs", "timeoutMs", "contextMode", "deployment", "frontendModule", "capabilityBindings", "runtimeSopScope",
    ], path, diagnostics);
    if (value.enabled === false)
        return undefined;
    if (value.enabled !== true) {
        fatal(diagnostics, "SOP_MODULE_ENABLED_INVALID", "modules.sop.enabled must be a boolean.", `${path}.enabled`);
        return undefined;
    }
    if (value.contract === "sop.lifecycle/v4" || value.transport === "sop-http-v4") {
        return parseSopV4(value, pilotHome, diagnostics);
    }
    const hasProtocolBinding = value.implementationId !== undefined || value.contract !== undefined
        || value.transport !== undefined || value.manifestPath !== undefined;
    if (value.provider !== undefined && hasProtocolBinding) {
        fatal(diagnostics, "SOP_MODULE_BINDING_CONFLICT", "modules.sop must use either legacy provider or protocol binding fields, not both.", path);
        return undefined;
    }
    const endpoint = nonEmptyText(value.endpoint);
    const hostAdapter = value.hostAdapter ?? "staffdeck";
    if (hostAdapter !== "pilotdeck" && hostAdapter !== "staffdeck") {
        fatal(diagnostics, "SOP_HOST_ADAPTER_INVALID", "hostAdapter must be pilotdeck or staffdeck.", `${path}.hostAdapter`);
        return undefined;
    }
    if (hostAdapter === "pilotdeck" && (value.contract !== "sop.lifecycle/v3" || value.transport !== "sop-http-v3")) {
        fatal(diagnostics, "SOP_HOST_ADAPTER_INVALID", "The pilotdeck host requires sop.lifecycle/v3 with sop-http-v3.", `${path}.hostAdapter`);
        return undefined;
    }
    const localRuntime = value.localRuntime;
    if (localRuntime !== undefined && (!isRecord(localRuntime) || typeof localRuntime.enabled !== 'boolean'
        || ['knowledgeEnabled', 'versionManagementEnabled'].some(key => localRuntime[key] !== undefined && typeof localRuntime[key] !== 'boolean')
        || (localRuntime.python !== undefined && !nonEmptyText(localRuntime.python)))) {
        fatal(diagnostics, 'SOP_LOCAL_RUNTIME_INVALID', 'localRuntime requires enabled and optional python/knowledgeEnabled/versionManagementEnabled.', `${path}.localRuntime`);
        return undefined;
    }
    if (isRecord(localRuntime) && localRuntime.enabled === true) {
        if (hostAdapter !== 'pilotdeck' || value.implementationId !== 'portable-sop'
            || value.contract !== 'sop.lifecycle/v3' || value.transport !== 'sop-http-v3') {
            fatal(diagnostics, 'SOP_LOCAL_RUNTIME_INVALID', 'localRuntime requires pilotdeck with portable-sop lifecycle/v3.', `${path}.localRuntime`);
            return undefined;
        }
        try {
            const origin = new URL(endpoint);
            if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(origin.hostname)
                || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password)
                throw new Error();
        }
        catch {
            fatal(diagnostics, 'SOP_LOCAL_RUNTIME_INVALID', 'localRuntime endpoint must be a loopback HTTP origin.', `${path}.endpoint`);
            return undefined;
        }
    }
    if (!endpoint || !isHttpUrl(endpoint)) {
        fatal(diagnostics, "SOP_MODULE_ENDPOINT_INVALID", "modules.sop.endpoint must be an absolute http(s) URL.", `${path}.endpoint`);
    }
    const definitionsPath = nonEmptyText(value.definitionsPath) ?? (hostAdapter === 'pilotdeck' ? join(pilotHome, 'sop', 'explicit-import.json') : undefined);
    if (!definitionsPath) {
        fatal(diagnostics, "SOP_MODULE_DEFINITIONS_PATH_INVALID", "modules.sop.definitionsPath must be a non-empty path.", `${path}.definitionsPath`);
    }
    const defaultSopId = nonEmptyText(value.defaultSopId);
    if (!defaultSopId) {
        fatal(diagnostics, "SOP_MODULE_DEFAULT_ID_INVALID", "modules.sop.defaultSopId must be a non-empty string.", `${path}.defaultSopId`);
    }
    const timeoutMs = optionalPositiveInteger(value.timeoutMs);
    const contextMode = parseSopContextMode(value.contextMode);
    const discoveryEndpoint = nonEmptyText(value.discoveryEndpoint);
    const discoveryAgentId = nonEmptyText(value.discoveryAgentId);
    let discoveryApiKey;
    if (value.discoveryApiKey !== undefined) {
        try {
            discoveryApiKey = resolveApiKey(value.discoveryApiKey, env);
        }
        catch (error) {
            logLoopCatch("pilot-modules:credential-probe", error, "debug");
            /* The standard missing-credential diagnostic below contains no secret. */
        }
    }
    const discoveryPath = nonEmptyText(value.discoveryPath);
    const discoveryTimeoutMs = optionalPositiveInteger(value.discoveryTimeoutMs);
    const discoveryConfigured = value.discoveryEndpoint !== undefined
        || value.discoveryAgentId !== undefined
        || value.discoveryApiKey !== undefined;
    const deployment = parseDeployment(value.deployment, path, diagnostics);
    const frontendModule = nonEmptyText(value.frontendModule);
    const capabilityBindings = Array.isArray(value.capabilityBindings) ? value.capabilityBindings.filter((item) => isRecord(item) && Boolean(nonEmptyText(item.capabilityId)) && Boolean(nonEmptyText(item.toolName))
        && ["tool", "skill", "knowledge"].includes(String(item.kind))) : undefined;
    if (value.capabilityBindings !== undefined && (!capabilityBindings || capabilityBindings.length !== value.capabilityBindings.length)) {
        fatal(diagnostics, "SOP_CAPABILITY_BINDINGS_INVALID", "capabilityBindings requires capabilityId, toolName and tool/skill/knowledge kind.", `${path}.capabilityBindings`);
    }
    const runtimeSopScope = isRecord(value.runtimeSopScope)
        && nonEmptyText(value.runtimeSopScope.tenantId) && nonEmptyText(value.runtimeSopScope.agentId)
        ? { tenantId: String(value.runtimeSopScope.tenantId), agentId: String(value.runtimeSopScope.agentId) } : undefined;
    if (value.runtimeSopScope !== undefined && !runtimeSopScope) {
        fatal(diagnostics, "SOP_RUNTIME_SCOPE_INVALID", "runtimeSopScope requires tenantId and agentId.", `${path}.runtimeSopScope`);
    }
    if (value.timeoutMs !== undefined && timeoutMs === undefined) {
        fatal(diagnostics, "SOP_MODULE_TIMEOUT_INVALID", "modules.sop.timeoutMs must be a positive integer.", `${path}.timeoutMs`);
    }
    if (value.contextMode !== undefined && contextMode === undefined) {
        fatal(diagnostics, "SOP_MODULE_CONTEXT_MODE_INVALID", "modules.sop.contextMode must be new_session or inherit.", `${path}.contextMode`);
    }
    if (discoveryConfigured && (!discoveryEndpoint || !isHttpUrl(discoveryEndpoint))) {
        fatal(diagnostics, "SOP_DISCOVERY_ENDPOINT_INVALID", "modules.sop.discoveryEndpoint must be an absolute http(s) URL.", `${path}.discoveryEndpoint`);
    }
    if (discoveryConfigured && !discoveryAgentId) {
        fatal(diagnostics, "SOP_DISCOVERY_AGENT_ID_INVALID", "modules.sop.discoveryAgentId must be a non-empty string when discovery is configured.", `${path}.discoveryAgentId`);
    }
    if (discoveryConfigured && !discoveryApiKey) {
        fatal(diagnostics, "SOP_DISCOVERY_API_KEY_INVALID", "modules.sop.discoveryApiKey must be a non-empty string when discovery is configured.", `${path}.discoveryApiKey`);
    }
    if (value.discoveryTimeoutMs !== undefined && discoveryTimeoutMs === undefined) {
        fatal(diagnostics, "SOP_DISCOVERY_TIMEOUT_INVALID", "modules.sop.discoveryTimeoutMs must be a positive integer.", `${path}.discoveryTimeoutMs`);
    }
    if (!endpoint || !definitionsPath || !defaultSopId)
        return undefined;
    const base = {
        hostAdapter: hostAdapter,
        ...(isRecord(localRuntime) ? { localRuntime: { enabled: localRuntime.enabled,
                ...(localRuntime.python === undefined ? {} : { python: String(localRuntime.python) }),
                ...(localRuntime.knowledgeEnabled === undefined ? {} : { knowledgeEnabled: localRuntime.knowledgeEnabled }),
                ...(localRuntime.versionManagementEnabled === undefined ? {} : { versionManagementEnabled: localRuntime.versionManagementEnabled }),
            } } : {}),
        endpoint,
        definitionsPath: isAbsolute(definitionsPath) ? definitionsPath : resolve(pilotHome, definitionsPath),
        defaultSopId,
        ...(capabilityBindings ? { capabilityBindings } : {}),
        ...(runtimeSopScope ? { runtimeSopScope } : {}),
        stateRoot: env.STAFFDECK_PROJECT_BINDING_ENABLED === 'true'
            ? resolve(isAbsolute(definitionsPath) ? definitionsPath : resolve(pilotHome, definitionsPath), '..', 'state')
            : join(pilotHome, "sop"),
        ...(timeoutMs === undefined ? {} : { timeoutMs }),
        ...(contextMode === undefined ? {} : { contextMode }),
        ...(discoveryConfigured && discoveryEndpoint && discoveryAgentId && discoveryApiKey
            ? {
                discoveryEndpoint,
                discoveryAgentId,
                discoveryApiKey,
                ...(discoveryPath ? { discoveryPath } : {}),
                ...(discoveryTimeoutMs === undefined ? {} : { discoveryTimeoutMs }),
            }
            : {}),
        ...(deployment ? { deployment } : {}),
    };
    if (!hasProtocolBinding) {
        if (value.provider !== "staffdeck") {
            fatal(diagnostics, "SOP_MODULE_PROVIDER_INVALID", "modules.sop.provider must be staffdeck or use a protocol binding.", `${path}.provider`);
            return undefined;
        }
        return { provider: "staffdeck", ...base };
    }
    const implementationId = nonEmptyText(value.implementationId);
    if (!implementationId) {
        fatal(diagnostics, "SOP_MODULE_IMPLEMENTATION_ID_INVALID", "modules.sop.implementationId must be a non-empty string.", `${path}.implementationId`);
    }
    const v3 = value.contract === "sop.lifecycle/v3" && value.transport === "sop-http-v3";
    if (value.contract !== STAFFDECK_SOP_CONTRACT && !v3) {
        fatal(diagnostics, "SOP_MODULE_CONTRACT_UNSUPPORTED", `modules.sop.contract must be ${STAFFDECK_SOP_CONTRACT}.`, `${path}.contract`);
    }
    if (value.transport !== STAFFDECK_SOP_TRANSPORT && !v3) {
        fatal(diagnostics, "SOP_MODULE_TRANSPORT_UNSUPPORTED", `modules.sop.transport must be ${STAFFDECK_SOP_TRANSPORT}.`, `${path}.transport`);
    }
    const manifestPath = nonEmptyText(value.manifestPath) ?? "/healthz";
    if (!manifestPath.startsWith("/")) {
        fatal(diagnostics, "SOP_MODULE_MANIFEST_PATH_INVALID", "modules.sop.manifestPath must start with '/'.", `${path}.manifestPath`);
    }
    if (!implementationId || (!v3 && (value.contract !== STAFFDECK_SOP_CONTRACT || value.transport !== STAFFDECK_SOP_TRANSPORT)) || !manifestPath.startsWith("/"))
        return undefined;
    return {
        ...base,
        implementationId,
        contract: v3 ? "sop.lifecycle/v3" : STAFFDECK_SOP_CONTRACT,
        transport: v3 ? "sop-http-v3" : STAFFDECK_SOP_TRANSPORT,
        manifestPath,
        ...(frontendModule ? { frontendModule } : {}),
    };
}
function parseSopV4(value, pilotHome, diagnostics) {
    const path = "modules.sop";
    const reject = (message) => { fatal(diagnostics, "SOP_V4_CONFIG_INVALID", message, path); return undefined; };
    const allowed = ["enabled", "implementationId", "contract", "transport", "hostAdapter", "endpoint", "manifestPath",
        "credentialEnv", "timeoutMs", "approval", "localRuntime", "deployment"];
    if (Object.keys(value).some(key => !allowed.includes(key)))
        return reject("Unknown or legacy SOP v4 configuration field");
    if (value.contract !== "sop.lifecycle/v4" || value.transport !== "sop-http-v4" || value.implementationId !== "portable-sop"
        || (value.hostAdapter !== undefined && value.hostAdapter !== "pilotdeck"))
        return reject("SOP v4 requires portable-sop, sop-http-v4 and the pilotdeck host");
    const endpoint = nonEmptyText(value.endpoint), credentialEnv = nonEmptyText(value.credentialEnv);
    if (!endpoint || !isHttpUrl(endpoint))
        return reject("SOP v4 requires an HTTP(S) endpoint");
    if (!credentialEnv || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(credentialEnv))
        return reject("SOP v4 requires a credentialEnv name");
    if (value.manifestPath !== undefined && value.manifestPath !== "/healthz")
        return reject("SOP v4 manifestPath must be /healthz");
    const timeoutMs = optionalPositiveInteger(value.timeoutMs);
    if (value.timeoutMs !== undefined && timeoutMs === undefined)
        return reject("SOP v4 timeoutMs must be positive");
    const approval = value.approval ?? { provider: "disabled" };
    if (!isRecord(approval) || Object.keys(approval).some(key => key !== "provider")
        || !["disabled", "pilotdeck"].includes(String(approval.provider)))
        return reject("Invalid SOP v4 approval provider");
    let localRuntime;
    if (value.localRuntime !== undefined) {
        const local = value.localRuntime;
        if (!isRecord(local) || typeof local.enabled !== "boolean"
            || Object.keys(local).some(key => !["enabled", "python", "dataDirectory", "maxConcurrency", "startupTimeoutMs"].includes(key)))
            return reject("Invalid SOP v4 localRuntime");
        for (const key of ["python", "dataDirectory"])
            if (local[key] !== undefined && !nonEmptyText(local[key]))
                return reject(`Invalid localRuntime.${key}`);
        for (const key of ["maxConcurrency", "startupTimeoutMs"])
            if (local[key] !== undefined && optionalPositiveInteger(local[key]) === undefined)
                return reject(`Invalid localRuntime.${key}`);
        if (local.enabled) {
            const url = new URL(endpoint);
            if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || !url.port || url.pathname !== "/" || url.search || url.hash || url.username || url.password)
                return reject("Managed SOP v4 requires http://127.0.0.1:<port>");
            if (!nonEmptyText(local.python))
                return reject("Managed SOP v4 requires a prepared Python executable");
        }
        localRuntime = { enabled: local.enabled, ...(local.python ? { python: String(local.python) } : {}),
            dataDirectory: resolve(pilotHome, String(local.dataDirectory ?? "sop-v4")), maxConcurrency: Number(local.maxConcurrency ?? 32),
            startupTimeoutMs: Number(local.startupTimeoutMs ?? 10000) };
    }
    const deployment = parseDeployment(value.deployment, path, diagnostics);
    return { hostAdapter: "pilotdeck", implementationId: "portable-sop", contract: "sop.lifecycle/v4", transport: "sop-http-v4",
        endpoint, credentialEnv, manifestPath: "/healthz", approval: { provider: approval.provider },
        // These legacy fields are never consumed by the v4 execution host.
        definitionsPath: "", defaultSopId: "", stateRoot: join(pilotHome, "sop-v4"),
        ...(timeoutMs ? { timeoutMs } : {}), ...(localRuntime ? { localRuntime } : {}), ...(deployment ? { deployment } : {}) };
}
function parseSopContextMode(value) {
    return value === "new_session" || value === "inherit" ? value : undefined;
}
function warnUnknownKeys(value, allowed, path, diagnostics) {
    for (const key of Object.keys(value)) {
        if (!allowed.includes(key))
            warning(diagnostics, "MODULE_UNKNOWN_FIELD", `Unknown field '${path}.${key}'.`, `${path}.${key}`);
    }
}
function nonEmptyText(value) {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function optionalPositiveInteger(value) {
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}
function readStringArray(value) {
    if (!Array.isArray(value) || value.length === 0 || !value.every((item) => typeof item === "string" && item.trim()))
        return undefined;
    const normalized = value.map((item) => item.trim());
    return new Set(normalized).size === normalized.length ? normalized : undefined;
}
function readStringArrayAllowEmpty(value) {
    return Array.isArray(value) && value.every((item) => typeof item === "string") ? [...value] : undefined;
}
function readStringRecord(value) {
    if (!isRecord(value) || !Object.values(value).every((item) => typeof item === "string"))
        return undefined;
    return Object.fromEntries(Object.entries(value));
}
function parseDeployment(value, path, diagnostics) {
    if (value === undefined || value === null)
        return undefined;
    if (!isRecord(value)) {
        fatal(diagnostics, "MODULE_DEPLOYMENT_INVALID", `${path}.deployment must be an object.`, `${path}.deployment`);
        return undefined;
    }
    const mode = nonEmptyText(value.mode);
    if (mode !== "build" && mode !== "image" && mode !== "external") {
        fatal(diagnostics, "MODULE_DEPLOYMENT_MODE_INVALID", `${path}.deployment.mode must be build, image, or external.`, `${path}.deployment.mode`);
        return undefined;
    }
    if (mode === "external")
        return { mode };
    const port = optionalPort(value.port);
    if (!port)
        fatal(diagnostics, "MODULE_DEPLOYMENT_PORT_INVALID", `${path}.deployment.port must be an integer between 1 and 65535.`, `${path}.deployment.port`);
    const healthPath = value.healthPath === undefined ? undefined : nonEmptyText(value.healthPath);
    if (value.healthPath !== undefined && (!healthPath || !healthPath.startsWith("/"))) {
        fatal(diagnostics, "MODULE_DEPLOYMENT_HEALTH_PATH_INVALID", `${path}.deployment.healthPath must start with '/'.`, `${path}.deployment.healthPath`);
    }
    if (mode === "image") {
        const image = nonEmptyText(value.image);
        if (!image)
            fatal(diagnostics, "MODULE_DEPLOYMENT_IMAGE_INVALID", `${path}.deployment.image must be a non-empty string.`, `${path}.deployment.image`);
        if (!image || !port)
            return undefined;
        return { mode, image, port, ...(healthPath ? { healthPath } : {}) };
    }
    const context = nonEmptyText(value.context);
    const dockerfile = value.dockerfile === undefined ? "Dockerfile" : nonEmptyText(value.dockerfile);
    if (!context)
        fatal(diagnostics, "MODULE_DEPLOYMENT_CONTEXT_INVALID", `${path}.deployment.context must be a non-empty path.`, `${path}.deployment.context`);
    if (!dockerfile)
        fatal(diagnostics, "MODULE_DEPLOYMENT_DOCKERFILE_INVALID", `${path}.deployment.dockerfile must be a non-empty path.`, `${path}.deployment.dockerfile`);
    if (!context || !dockerfile || !port)
        return undefined;
    return { mode, context, dockerfile, port, ...(healthPath ? { healthPath } : {}) };
}
function optionalPort(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 65_535 ? value : undefined;
}
function readToolCatalog(value, diagnostics, path) {
    if (!Array.isArray(value))
        return undefined;
    const result = [];
    for (const [index, raw] of value.entries()) {
        if (!isRecord(raw) || !nonEmptyText(raw.name) || !nonEmptyText(raw.description) || !isRecord(raw.inputSchema)) {
            fatal(diagnostics, "MODULE_TOOL_CATALOG_INVALID", `${path}[${index}] requires name, description, and inputSchema.`, `${path}[${index}]`);
            continue;
        }
        result.push({
            name: nonEmptyText(raw.name),
            description: nonEmptyText(raw.description),
            inputSchema: raw.inputSchema,
            ...(typeof raw.kind === "string" ? { kind: raw.kind } : {}),
            ...(typeof raw.readOnly === "boolean" ? { readOnly: raw.readOnly } : {}),
            ...(typeof raw.concurrencySafe === "boolean" ? { concurrencySafe: raw.concurrencySafe } : {}),
            ...(typeof raw.requiresUserInteraction === "boolean" ? { requiresUserInteraction: raw.requiresUserInteraction } : {}),
        });
    }
    return result;
}
function isHttpUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "http:" || url.protocol === "https:";
    }
    catch (error) {
        logLoopCatch("pilot-modules:path-validation", error, "debug");
        return false;
    }
}
function fatal(diagnostics, code, message, path) {
    diagnostics.push({ code, severity: "fatal", message, path, recoverable: false });
}
function warning(diagnostics, code, message, path) {
    diagnostics.push({ code, severity: "warning", message, path, recoverable: true });
}
