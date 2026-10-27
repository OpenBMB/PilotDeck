export class PortableSopRuntimeError extends Error {
    code;
    details;
    name = "PortableSopRuntimeError";
    constructor(code, message, details) {
        super(message);
        this.code = code;
        this.details = details;
    }
}
/** Client for the independent stateful SOP Runtime v3. */
export class PortableSopRuntimeClient {
    endpoint;
    fetcher;
    timeoutMs;
    publishToken;
    constructor(endpoint, options = {}) {
        this.endpoint = endpoint.replace(/\/+$/u, "");
        this.fetcher = options.fetch ?? fetch;
        this.timeoutMs = options.timeoutMs;
        this.publishToken = options.publishToken;
    }
    async publishDefinition(definition) {
        return this.request("/v1/definitions", { method: "POST", body: definition });
    }
    async catalog() {
        const result = await this.request("/v1/management/catalog", { method: "GET" });
        if (!Array.isArray(result.definitions))
            throw new PortableSopRuntimeError("SOP_RUNTIME_PROTOCOL", "Missing published definitions.");
        return result.definitions;
    }
    async prepare(input) {
        return this.request(`/v1/sessions/${encodeURIComponent(input.sessionId)}/prepare`, { method: "POST", sessionId: input.sessionId, body: { ...this.envelope(input), sopId: input.sopId, ...(input.version ? { version: input.version } : {}) } });
    }
    async submit(input) {
        return this.request(`/v1/sessions/${encodeURIComponent(input.sessionId)}/submit`, { method: "POST", sessionId: input.sessionId, body: { ...this.envelope(input), proposal: input.proposal, receipts: input.receipts ?? [] } });
    }
    async resume(input) {
        return this.request(`/v1/sessions/${encodeURIComponent(input.sessionId)}/resume`, { method: "POST", sessionId: input.sessionId, body: { ...this.envelope(input), ...(input.waitId ? { waitId: input.waitId } : {}), slotUpdates: input.slotUpdates ?? {}, response: input.response ?? {} } });
    }
    async session(sessionId) {
        return this.request(`/v1/sessions/${encodeURIComponent(sessionId)}`, { method: "GET", sessionId });
    }
    envelope(input) {
        return { protocolVersion: "3.0", requestId: input.requestId, operationId: input.operationId, turnId: input.turnId,
            ...(input.expectedRevision === undefined ? {} : { expectedRevision: input.expectedRevision }),
            ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}) };
    }
    async request(path, options) {
        const controller = this.timeoutMs === undefined ? undefined : new AbortController();
        const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : undefined;
        try {
            const response = await this.fetcher(`${this.endpoint}${path}`, {
                method: options.method,
                headers: { "content-type": "application/json", ...(path === "/v1/definitions" && this.publishToken ? { authorization: `Bearer ${this.publishToken}` } : {}) },
                ...(options.body ? { body: JSON.stringify(options.body) } : {}),
                ...(controller ? { signal: controller.signal } : {}),
            });
            const payload = await response.json();
            if (options.body?.protocolVersion && (payload.protocolVersion !== "3.0"
                || payload.requestId !== options.body.requestId || typeof payload.ok !== "boolean")) {
                throw new PortableSopRuntimeError("SOP_RUNTIME_PROTOCOL", "Invalid lifecycle v3 response envelope.");
            }
            if (!response.ok || payload.ok === false) {
                const error = (payload.error ?? {});
                throw new PortableSopRuntimeError(String(error.code ?? "SOP_RUNTIME_ERROR"), String(error.message ?? `Runtime returned HTTP ${response.status}`), { ...error.details, httpStatus: response.status });
            }
            const result = (payload.payload ?? payload);
            if (options.sessionId) {
                const state = result.state;
                if (!state || state.session_id !== options.sessionId || !Number.isSafeInteger(state.revision)
                    || state.revision < 0 || (typeof options.body?.expectedRevision === "number" && state.revision < options.body.expectedRevision)) {
                    throw new PortableSopRuntimeError("SOP_RUNTIME_PROTOCOL", "Invalid lifecycle v3 state scope or revision.");
                }
            }
            return result;
        }
        catch (error) {
            if (error instanceof PortableSopRuntimeError)
                throw error;
            throw new PortableSopRuntimeError("SOP_RUNTIME_UNAVAILABLE", error instanceof Error ? error.message : String(error));
        }
        finally {
            if (timer)
                clearTimeout(timer);
        }
    }
}
/** A host projection only: every graph transition is committed by Runtime. */
export function projectRuntimeState(state) {
    let localId = state.sop_id;
    try {
        const scope = JSON.parse(state.sop_id);
        if (Array.isArray(scope) && scope.length === 4 && scope[0] === "staffdeck" && typeof scope[3] === "string")
            localId = scope[3];
    }
    catch { /* Standalone definition IDs are plain strings. */ }
    return { ...state, version: 1, selected_skill_id: localId, active_skill_id: localId,
        active_step_id: state.active_node_id ?? undefined, slots_json: state.slots,
        awaiting_input_json: state.pending_wait, successful_tool_names: [] };
}
export class PortableSopHostClient {
    runtime;
    bindings;
    scope;
    constructor(runtime, bindings = [], scope) {
        this.runtime = runtime;
        this.bindings = bindings;
        this.scope = scope;
    }
    async prepare(input) {
        const scope = input.context;
        if (!scope)
            throw new PortableSopRuntimeError("SOP_SCOPE_REQUIRED", "Runtime requires host session and turn identifiers.");
        const selected = input.state.active_skill_id ?? input.state.selected_skill_id;
        const definition = input.bundle.sops.find(item => (item.id ?? item.skill_id) === selected);
        const sopId = this.scope ? JSON.stringify(["staffdeck", this.scope.tenantId, this.scope.agentId, selected]) : selected;
        const response = await this.runtime.prepare({ ...scope, protocolVersion: "3.0", sopId,
            version: typeof definition?.version === "string" ? definition.version : undefined });
        const state = response.state;
        const step = response.step;
        const requirements = step.capabilityRequirements;
        const requiredTools = [...new Set([...step.requiredCapabilityIds, ...requirements.filter(item => item.required)
                    .map(item => item.capability_id)])].map(id => this.bindings.find(binding => binding.capabilityId === id)?.toolName ?? id);
        return { state: projectRuntimeState(state), step: {
                ...step, skillId: selected, skillName: selected, version: state.sop_version,
                knownSlots: state.slots, allowedNextStepIds: step.allowedNextNodeIds,
                requiredToolNames: [...new Set(requiredTools)],
                transitions: step.transitions.map(edge => ({ ...edge,
                    nextStepId: edge.nextNodeId, targetStep: edge.targetNode })),
            } };
    }
    async submit(input) {
        const scope = input.context;
        if (!scope)
            throw new PortableSopRuntimeError("SOP_SCOPE_REQUIRED", "Runtime requires host session and turn identifiers.");
        const response = await this.runtime.submit({ ...scope, protocolVersion: "3.0",
            proposal: input.proposal, receipts: input.receipts ?? [] });
        const state = response.state;
        const result = response.result;
        return { state: projectRuntimeState(state), result: { status: state.status, replyFragment: String(result.reply ?? ""),
                slotUpdates: input.proposal.slotUpdates ?? {}, nextStepId: state.active_node_id,
                structuredResult: result.structuredResult, events: [] } };
    }
}
