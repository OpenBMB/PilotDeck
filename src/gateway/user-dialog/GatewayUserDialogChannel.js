import { logCaughtError } from "../../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { acceptsFormDialogAnswer } from "../../tool/dialog/FormDialogSchema.js";
const LIVE_OWNER_RENEW_INTERVAL_MS = 100;
/**
 * Bridges an opt-in native tool request to a Gateway event/RPC round trip.
 * The bus owns request identity and completion; this adapter only projects
 * the tool request into the public Gateway protocol.
 */
export class GatewayUserDialogChannel {
    options;
    uuid;
    generation;
    constructor(options) {
        this.options = options;
        this.uuid = options.uuid ?? randomUUID;
        this.generation = randomUUID();
    }
    requestInput(request) {
        return this.request("input", request, (value) => typeof value === "string", (requestId) => ({
            type: "user_dialog_request",
            requestId,
            dialogKind: "input",
            toolCallId: request.toolCallId,
            toolName: request.toolName,
            prompt: request.prompt,
            ...(request.placeholder ? { placeholder: request.placeholder } : {}),
            ...(request.allowEmpty === true ? { allowEmpty: true } : {}),
        }));
    }
    requestSelect(request) {
        const values = new Set(request.choices.map((choice) => choice.value));
        return this.request("select", request, (value) => typeof value === "string" && values.has(value), (requestId) => ({
            type: "user_dialog_request",
            requestId,
            dialogKind: "select",
            toolCallId: request.toolCallId,
            toolName: request.toolName,
            prompt: request.prompt,
            choices: request.choices.map((choice) => ({ ...choice })),
            ...(request.defaultValue !== undefined ? { defaultValue: request.defaultValue } : {}),
        }));
    }
    requestConfirm(request) {
        return this.request("confirm", request, (value) => typeof value === "boolean", (requestId) => ({
            type: "user_dialog_request",
            requestId,
            dialogKind: "confirm",
            toolCallId: request.toolCallId,
            toolName: request.toolName,
            prompt: request.prompt,
            ...(request.confirmLabel !== undefined ? { confirmLabel: request.confirmLabel } : {}),
            ...(request.cancelLabel !== undefined ? { cancelLabel: request.cancelLabel } : {}),
            ...(request.defaultValue !== undefined ? { defaultValue: request.defaultValue } : {}),
        }));
    }
    requestForm(request) {
        return this.request("form", request, (value) => acceptsFormDialogAnswer(request.schema, value), (requestId) => ({
            type: "user_dialog_request",
            requestId,
            dialogKind: "form",
            toolCallId: request.toolCallId,
            toolName: request.toolName,
            prompt: request.prompt,
            schema: structuredClone(request.schema),
        }));
    }
    request(dialogKind, request, accepts, event) {
        const requestId = this.uuid();
        const ownerId = this.uuid();
        const { bus, emit, sessionKey } = this.options;
        const requestEvent = { ...event(requestId), wait: {
                id: requestId, owner: "gateway-user-dialog-channel",
                scope: { sessionId: sessionKey, ...(this.options.projectKey ? { projectKey: this.options.projectKey } : {}) },
                ...(request.toolCallId ? { operationId: request.toolCallId } : {}), generation: this.generation,
                reason: "user-input", inputKind: dialogKind,
                recovery: this.options.journal || this.options.store ? "next-turn-context" : "process-local",
                confirmation: "process-local",
            } };
        return new Promise((resolve, reject) => {
            let abortHandler;
            let registered = false;
            let cancelledBeforeRegistration = false;
            let settled = false;
            let polling = false;
            let ownerClaimed = false;
            let journalRecorded = false;
            let storeRecorded = false;
            let settlement;
            let pollDrain;
            let pollTimer;
            const clearAbort = () => {
                if (abortHandler && request.signal)
                    request.signal.removeEventListener("abort", abortHandler);
            };
            const stopPolling = () => {
                if (pollTimer)
                    clearInterval(pollTimer);
                pollTimer = undefined;
            };
            const stored = {
                request: structuredClone(requestEvent),
                createdAt: new Date().toISOString(),
            };
            const persist = async () => {
                this.options.journal?.record(requestEvent);
                journalRecorded = this.options.journal !== undefined;
                if (this.options.store && this.options.storeKey) {
                    await this.options.store.put(this.options.storeKey, stored);
                    storeRecorded = true;
                    if (this.options.claimStoredOwner) {
                        ownerClaimed = await this.options.claimStoredOwner(requestId, ownerId);
                        if (!ownerClaimed) {
                            throw new Error(`Gateway user-dialog owner lease was unavailable for ${requestId}.`);
                        }
                    }
                }
            };
            const settle = async () => {
                await pollDrain;
                const errors = [];
                if (ownerClaimed) {
                    ownerClaimed = false;
                    try {
                        await this.options.releaseStoredOwner?.(requestId, ownerId);
                    }
                    catch (error) {
                        errors.push(error);
                    }
                }
                if (journalRecorded) {
                    try {
                        this.options.journal?.remove(requestId);
                        journalRecorded = false;
                    }
                    catch (error) {
                        errors.push(error);
                    }
                }
                if (storeRecorded && this.options.store && this.options.storeKey) {
                    try {
                        await this.options.store.remove(this.options.storeKey, requestId);
                        storeRecorded = false;
                    }
                    catch (error) {
                        errors.push(error);
                    }
                }
                if (errors.length === 1)
                    throw errors[0];
                if (errors.length)
                    throw new AggregateError(errors, "Dialog cleanup failed.");
            };
            const cancel = (reason) => {
                if (!registered) {
                    cancelledBeforeRegistration = true;
                    clearAbort();
                    return;
                }
                try {
                    const pending = bus.consume(sessionKey, requestId, "cancelled");
                    emit({ type: "user_dialog_cancelled", requestId, dialogKind, reason });
                    pending?.resolve({ type: "cancelled", reason });
                }
                catch (error) {
                    logCaughtError("gateway/user-dialog/GatewayUserDialogChannel.GatewayUserDialogChannel.request.cancel:174", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey, requestId: requestId });
                    settled = true;
                    stopPolling();
                    clearAbort();
                    void Promise.resolve(settlement).then(() => reject(error), cleanupError => {
                        reject(cleanupError === error ? error
                            : new AggregateError([error, cleanupError], "Dialog cancellation and cleanup failed."));
                    });
                }
            };
            if (request.signal) {
                abortHandler = () => cancel("aborted");
                request.signal.addEventListener("abort", abortHandler, { once: true });
            }
            void (async () => {
                try {
                    await persist();
                    if (cancelledBeforeRegistration || request.signal?.aborted) {
                        settlement = settle();
                        await settlement;
                        if (!settled) {
                            settled = true;
                            clearAbort();
                            resolve({ type: "cancelled", reason: "aborted" });
                        }
                        return;
                    }
                    bus.register(sessionKey, {
                        requestId,
                        dialogKind,
                        toolCallId: request.toolCallId,
                        toolName: request.toolName,
                        event: requestEvent,
                        accepts,
                        resolve: (answer) => {
                            if (settled)
                                return;
                            settled = true;
                            stopPolling();
                            clearAbort();
                            void Promise.resolve(settlement).then(() => resolve(answer), reject);
                        },
                        reject: (error) => {
                            if (settled)
                                return;
                            settled = true;
                            stopPolling();
                            clearAbort();
                            void Promise.resolve(settlement).then(() => reject(error), cleanupError => {
                                reject(cleanupError === error ? error
                                    : new AggregateError([error, cleanupError], "Dialog rejection and cleanup failed."));
                            });
                        },
                        onSettled: () => {
                            stopPolling();
                            settlement = settle();
                            void settlement.catch((caughtError) => { logCaughtError("gateway/user-dialog/GatewayUserDialogChannel.GatewayUserDialogChannel.request:218", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey, requestId: requestId }); });
                        },
                    });
                    registered = true;
                    if (settled || cancelledBeforeRegistration || request.signal?.aborted) {
                        const pending = bus.consume(sessionKey, requestId, "settled_during_registration");
                        await settlement;
                        if (!settled)
                            pending?.resolve({ type: "cancelled", reason: "aborted" });
                        return;
                    }
                    emit(requestEvent);
                    if (settled)
                        return;
                    if (this.options.takeStoredAnswer) {
                        const poll = async () => {
                            if (polling || settled || !registered)
                                return;
                            polling = true;
                            let finishPoll;
                            pollDrain = new Promise(resolve => { finishPoll = resolve; });
                            let answer;
                            try {
                                try {
                                    if (ownerClaimed && this.options.renewStoredOwner) {
                                        const renewed = await this.options.renewStoredOwner(requestId, ownerId);
                                        if (!renewed || settled)
                                            return;
                                    }
                                    answer = await this.options.takeStoredAnswer(requestId);
                                }
                                finally {
                                    // Release physical I/O before this poll can consume its own answer.
                                    finishPoll();
                                    pollDrain = undefined;
                                }
                                if (!answer || settled)
                                    return;
                                const pending = bus.consume(sessionKey, requestId, "cross_gateway_answer");
                                if (!pending)
                                    return;
                                if (answer.result.behavior === "answered" && !accepts(answer.result.value)) {
                                    pending.reject(new Error(`Cross-Gateway ${dialogKind} dialog result does not match the pending dialog contract.`));
                                    return;
                                }
                                pending.resolve(answer.result.behavior === "answered"
                                    ? { type: "answered", value: answer.result.value }
                                    : { type: "cancelled", ...(answer.result.reason ? { reason: answer.result.reason } : {}) });
                            }
                            catch (error) {
                                logCaughtError("gateway/user-dialog/GatewayUserDialogChannel.GatewayUserDialogChannel.request.poll:243", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey, requestId: requestId });
                                // A temporary host-store read failure must not abort a native
                                // waiting tool. The next poll may observe a healthy store.
                                void error;
                            }
                            finally {
                                polling = false;
                            }
                        };
                        pollTimer = setInterval(() => { void poll(); }, LIVE_OWNER_RENEW_INTERVAL_MS);
                        void poll();
                    }
                    if (request.signal?.aborted)
                        cancel("aborted");
                }
                catch (error) {
                    logCaughtError("gateway/user-dialog/GatewayUserDialogChannel.GatewayUserDialogChannel.request:255", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", { sessionId: sessionKey, requestId: requestId });
                    stopPolling();
                    clearAbort();
                    if (!registered && !settlement && (journalRecorded || storeRecorded || ownerClaimed)) {
                        try {
                            await settle();
                        }
                        catch (cleanupError) {
                            reject(new AggregateError([error, cleanupError], "Dialog persistence and cleanup failed."));
                            return;
                        }
                    }
                    if (settled)
                        return;
                    settled = true;
                    stopPolling();
                    clearAbort();
                    if (registered) {
                        try {
                            bus.consume(sessionKey, requestId, "publication_failed");
                            await settlement;
                        }
                        catch (cleanupError) {
                            reject(cleanupError === error ? error
                                : new AggregateError([error, cleanupError], "Dialog publication and cleanup failed."));
                            return;
                        }
                    }
                    reject(error instanceof Error ? error : new Error(String(error)));
                }
            })();
        });
    }
}
