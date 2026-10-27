import { MODULE_PROTOCOL_VERSION, validateModuleMessage, } from "../agent/modules/protocol.js";
import { logCaughtError } from "./catchLogging.js";
export class HttpModuleClient {
    fetchImpl;
    binding;
    manifestPromise;
    cachedManifest;
    sequence = 0;
    constructor(binding, fetchImpl = fetch) {
        this.fetchImpl = fetchImpl;
        this.binding = { ...binding, methods: [...binding.methods] };
    }
    call = async (input) => {
        const deadline = Date.now() + (this.binding.timeoutMs ?? 10_000);
        if (input.abortSignal?.aborted)
            throw transportError("MODULE_ABORTED", "Module request was cancelled before dispatch.", false);
        const messageId = `module-http-${++this.sequence}`;
        const { recordFailure: _recordFailure, readOnly, abortSignal, ...requestInput } = input;
        const request = {
            ...requestInput,
            kind: "request",
            method: "module_call",
            messageId,
        };
        const body = JSON.stringify(request);
        // Capture the wire and local options before discovery yields to the caller.
        if (!this.cachedManifest)
            this.cachedManifest = await this.loadManifest(abortSignal, deadline);
        const credentialEnv = this.binding.credentialEnv;
        const credential = credentialEnv ? process.env[credentialEnv]?.trim() : undefined;
        if (credentialEnv && !credential) {
            throw protocolError("Knowledge module account credential is not configured.");
        }
        const response = await this.requestJson(this.binding.callPath, {
            method: "POST",
            headers: { "content-type": "application/json", ...(credential ? { authorization: `Bearer ${credential}` } : {}) },
            body,
        }, true, abortSignal, deadline, !readOnly);
        try {
            const validation = validateModuleMessage(response);
            if (!validation.ok || !isModuleResponse(response)) {
                throw protocolError(validation.ok ? "Module call did not return a response envelope." : validation.message);
            }
            validateResponseSemantics(response);
            if (response.inReplyTo !== messageId || (response.requestId !== undefined && response.requestId !== request.requestId)) {
                throw protocolError("Module response correlation does not match the request.");
            }
            return response;
        }
        catch (error) {
            if (!readOnly && isModuleError(error))
                Object.assign(error, { outcome: "result_unknown" });
            throw error;
        }
    };
    async manifest() {
        if (!this.cachedManifest) {
            this.manifestPromise ??= this.loadManifest().catch((error) => {
                logCaughtError("module.manifest.load", error);
                this.manifestPromise = undefined;
                throw error;
            });
            this.cachedManifest = await this.manifestPromise;
        }
        return { ...this.cachedManifest, methods: [...this.cachedManifest.methods] };
    }
    async loadManifest(signal, deadline) {
        const value = await this.requestJson(this.binding.manifestPath, { method: "GET" }, false, signal, deadline);
        if (!isRecord(value))
            throw protocolError("Module manifest must be an object.");
        if (value.protocolVersion !== MODULE_PROTOCOL_VERSION
            || value.implementationId !== this.binding.implementationId
            || value.contract !== this.binding.contract
            || value.transport !== this.binding.transport
            || !Array.isArray(value.methods)
            || !value.methods.every((method) => typeof method === "string")) {
            throw protocolError("Module manifest identity, protocol, contract, transport, or methods are incompatible.");
        }
        const methods = [...value.methods];
        const missing = this.binding.methods.find((method) => !methods.includes(method));
        if (missing)
            throw protocolError(`Module manifest does not provide required method '${missing}'.`);
        return {
            protocolVersion: MODULE_PROTOCOL_VERSION,
            implementationId: this.binding.implementationId,
            contract: this.binding.contract,
            transport: this.binding.transport,
            methods,
        };
    }
    async requestJson(path, init, acceptStructuredError = false, callerSignal, deadline = Date.now() + (this.binding.timeoutMs ?? 10_000), mutation = acceptStructuredError) {
        if (callerSignal?.aborted)
            throw transportError("MODULE_ABORTED", "Module request was cancelled before dispatch.", false);
        const remaining = deadline - Date.now();
        if (remaining <= 0)
            throw transportError("MODULE_TIMEOUT", "Module operation budget expired before dispatch.", false);
        const controller = new AbortController();
        let timedOut = false;
        let dispatched = false;
        const timeout = setTimeout(() => {
            timedOut = true;
            controller.abort();
        }, remaining);
        const abortForCaller = () => controller.abort();
        callerSignal?.addEventListener("abort", abortForCaller, { once: true });
        try {
            const endpoint = new URL(path, ensureTrailingSlash(this.binding.endpoint));
            dispatched = true;
            const response = await this.fetchImpl(endpoint, {
                ...init,
                signal: controller.signal,
            });
            const value = await response.json().catch((error) => {
                logCaughtError("module.response.parse", error);
                return undefined;
            });
            if (timedOut || Date.now() >= deadline) {
                timedOut = true;
                throw transportError("MODULE_TIMEOUT", "Module operation budget expired while reading the response.", dispatched && mutation);
            }
            if (callerSignal?.aborted || controller.signal.aborted) {
                throw transportError("MODULE_ABORTED", "Module request was cancelled.", dispatched && mutation);
            }
            if (!response.ok && !(acceptStructuredError && isModuleResponse(value) && value.ok === false)) {
                throw new Error(`Module HTTP request failed with status ${response.status}.`);
            }
            if (value === undefined)
                throw protocolError("Module HTTP response must contain JSON.");
            return value;
        }
        catch (error) {
            timedOut ||= Date.now() >= deadline;
            logCaughtError("module.http.request", error, () => !timedOut && (callerSignal?.aborted || controller.signal.aborted) ? "debug" : "warn");
            if (timedOut) {
                throw transportError("MODULE_TIMEOUT", `Module HTTP request exceeded ${this.binding.timeoutMs ?? 10_000}ms.`, dispatched && mutation);
            }
            if (callerSignal?.aborted || controller.signal.aborted) {
                throw transportError("MODULE_ABORTED", "Module request was cancelled.", dispatched && mutation);
            }
            if (isModuleError(error)) {
                if (dispatched && mutation)
                    Object.assign(error, { outcome: "result_unknown" });
                throw error;
            }
            throw transportError("MODULE_TRANSPORT_UNAVAILABLE", "Module HTTP request could not be completed.", dispatched && mutation);
        }
        finally {
            clearTimeout(timeout);
            callerSignal?.removeEventListener("abort", abortForCaller);
        }
    }
}
function isModuleResponse(value) {
    return isRecord(value) && value.kind === "response";
}
function validateResponseSemantics(response) {
    if (response.final !== undefined && typeof response.final !== "boolean") {
        throw protocolError("Module response final must be a boolean.");
    }
    if (response.payload !== undefined && !isRecord(response.payload)) {
        throw protocolError("Module response payload must be an object.");
    }
    if (response.ok) {
        if (response.code !== undefined || response.error !== undefined || response.outcome === "failed") {
            throw protocolError("Successful module response contains failure fields.");
        }
        return;
    }
    if (typeof response.code !== "string" || !response.code || !isRecord(response.error)) {
        throw protocolError("Failed module response requires code and error details.");
    }
    if (response.error.code !== response.code
        || typeof response.error.message !== "string"
        || !response.error.message
        || !["safe", "unsafe", "retry_after_status"].includes(String(response.error.retryability))) {
        throw protocolError("Failed module response error fields are inconsistent.");
    }
}
function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}
function ensureTrailingSlash(value) {
    return value.endsWith("/") ? value : `${value}/`;
}
function protocolError(message) {
    return Object.assign(new Error(message), { code: "MODULE_PROTOCOL_INCOMPATIBLE" });
}
function transportError(code, message, unknown) {
    return Object.assign(new Error(message), { code, ...(unknown ? { outcome: "result_unknown" } : {}) });
}
function isModuleError(value) {
    return value instanceof Error && typeof value.code === "string";
}
