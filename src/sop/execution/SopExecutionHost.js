import { randomUUID } from "node:crypto";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
import { RuntimeObservation } from "../../agent/runtime/observation/RuntimeObservation.js";
/** Owns effects only. Scheduling, leases and state transitions belong to Runtime. */
export class SopExecutionHost {
    client;
    execute;
    diagnostic;
    parallelism;
    heartbeatMs;
    observationForCall;
    moduleAssembly;
    workerId = randomUUID();
    stopped = false;
    loop;
    disposal;
    active = new Map();
    constructor(client, execute, diagnostic = () => { }, parallelism = 32, heartbeatMs = 10_000, observationForCall) {
        this.client = client;
        this.execute = execute;
        this.diagnostic = diagnostic;
        this.parallelism = parallelism;
        this.heartbeatMs = heartbeatMs;
        this.observationForCall = observationForCall;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "SopExecutionHost", implementation: this, scope: constructionScope(), methods: ["start", "dispose"],
            dependencies: [{ port: "SopExecutionClient", value: client, methods: ["preflight", "request"] }], state: [], entities: ["sop.call"],
            lifecycle: { activate: "start", ready: "v4 preflight and health before claim", stopAccepting: "stopped flag before abort", drain: "poll and active original calls", dispose: "shared disposal", rollback: "preflight fails before claim" } });
    }
    start() {
        if (this.stopped)
            return Promise.reject(new Error("SOP Host is stopped."));
        return this.startup ??= this.activate();
    }
    startup;
    async activate() {
        await this.client.preflight();
        if (this.stopped)
            return;
        const health = await this.client.request("/healthz");
        if (this.stopped)
            return;
        if (Number.isSafeInteger(health.maxConcurrency) && health.maxConcurrency > 0)
            this.parallelism = health.maxConcurrency;
        this.loop = this.poll();
    }
    dispose() {
        return this.disposal ??= this.drain();
    }
    async drain() {
        this.stopped = true;
        for (const { controller } of this.active.values())
            controller.abort();
        // Startup owns readiness requests until they settle, even if stop wins.
        await this.startup?.catch(() => undefined);
        await this.loop;
        await Promise.all([...this.active.values()].map(value => value.promise));
    }
    async poll() {
        while (!this.stopped) {
            try {
                if (this.active.size < this.parallelism) {
                    const response = await this.client.request("/v4/worker/claim", undefined, { workerId: this.workerId, limit: this.parallelism - this.active.size });
                    for (const call of response.calls) {
                        const controller = new AbortController();
                        if (this.stopped)
                            controller.abort();
                        const promise = this.run(call, controller).catch(this.diagnostic).finally(() => this.active.delete(call.id));
                        this.active.set(call.id, { controller, promise });
                    }
                }
            }
            catch (error) {
                this.diagnostic(error);
            }
            if (!this.stopped)
                await new Promise(resolve => setTimeout(resolve, 100));
        }
    }
    async run(call, controller) {
        const observation = this.observationForCall?.(call) ?? RuntimeObservation.current();
        const observe = (action, phase) => observation?.child({ runId: call.runId, operationId: call.id }).record("lifecycle", "sop.call.changed", {
            entityChange: { entity: { type: "sop.call", id: call.id, owner: "sop-execution-host", scope: "project" }, action, phase,
                afterRevision: call.attempt, related: [{ type: "sop.run", id: call.runId, owner: "sop-runtime", scope: "project" }] },
        });
        observe("claimed", "started");
        let heartbeat;
        const timer = setInterval(() => {
            if (heartbeat)
                return;
            heartbeat = this.client.request(`/v4/calls/${call.id}/heartbeat`, undefined, { leaseToken: call.lease.token })
                .then(response => { if (response.cancelRequested)
                controller.abort(); })
                .catch(error => { controller.abort(error); }).finally(() => { heartbeat = undefined; });
        }, this.heartbeatMs);
        let result;
        try {
            controller.signal.throwIfAborted();
            result = await this.execute(call, controller.signal);
        }
        catch (error) {
            result = { status: "result_unknown", error: { code: "SOP_HOST_EXECUTION_UNKNOWN", message: error instanceof Error ? error.message : String(error) } };
        }
        finally {
            clearInterval(timer);
            await heartbeat;
        }
        // A lost submit response is retried with the exact same request and lease.
        const body = { ...result, requestId: `${call.id}:${call.attempt}:result`, leaseToken: call.lease.token };
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                await this.client.request(`/v4/calls/${call.id}/submit`, undefined, body);
                observe("submitted", result.status === "result_unknown" ? "result_unknown" : "confirmed");
                return;
            }
            catch (error) {
                if (error.code === "SOP_LEASE_STALE")
                    throw error;
                if (["SOP_V4_INVALID", "SOP_INPUT_MISSING", "SOP_CONCURRENCY_INVALID", "SOP_INVOCATION_LIMIT", "INVALID_TRANSITION", "NEXT_NODE_REQUIRED"].includes(error.code ?? "")) {
                    await this.client.request(`/v4/calls/${call.id}/submit`, undefined, {
                        requestId: `${body.requestId}:invalid`, leaseToken: call.lease.token, status: "result_unknown",
                        model: result.model, usage: result.usage, error: { code: "SOP_NODE_RESULT_INVALID", message: String(error) },
                    });
                    return;
                }
                if (attempt === 2) {
                    observe("submit_unconfirmed", "result_unknown");
                    throw error;
                }
            }
        }
    }
}
