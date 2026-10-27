import { logLoopCatch } from "../loop/catchLogging.js";
/** Runs one admitted turn; task identity, history and network subscribers stay with their owners. */
export function createGatewayTurnExecution(options) {
    const { gateway, onEvent } = options;
    const input = structuredClone(options.input);
    if (!input.sessionKey?.trim() || !input.runId?.trim())
        throw new Error("A turn requires session and run identity");
    let started = false;
    let ended = false;
    let stopRequested = false;
    let cancellation;
    let cancellationSettled;
    let cancelFailure;
    let hasCancelFailure = false;
    let problem;
    let terminal;
    let disposal;
    const unknown = (reason, cause) => {
        problem ??= Object.freeze({ kind: "unknown", reason, ...(cause === undefined ? {} : { cause }) });
    };
    const cancel = (reason = "gateway_execution_cancelled") => {
        stopRequested = true;
        if (cancellation)
            return cancellation;
        const shouldAbort = started && !ended;
        cancellation = Promise.resolve().then(async () => {
            if (!shouldAbort)
                return { sessionKey: input.sessionKey, runId: input.runId,
                    request: "no_active_turn", cleanup: "unknown" };
            const abort = gateway.abortTurnWithConfirmation;
            if (!abort)
                throw new Error("Exact turn cancellation is unavailable");
            const result = await abort.call(gateway, { sessionKey: input.sessionKey, runId: input.runId, reason });
            if (result.sessionKey !== input.sessionKey || result.runId !== input.runId) {
                throw new Error("Cancellation confirmation does not match the original turn");
            }
            if (result.request !== "requested" || result.cleanup !== "normal_path_completed") {
                unknown("cancellation_unconfirmed");
            }
            return result;
        });
        cancellationSettled = cancellation.then(() => { }, cause => {
            logLoopCatch("gateway-turn-execution:cancel", cause, "warn", { sessionId: input.sessionKey, runId: input.runId });
            hasCancelFailure = true;
            cancelFailure = cause;
            unknown("cancellation_unconfirmed", cause);
        });
        return cancellation;
    };
    const finished = Promise.resolve().then(async () => {
        if (stopRequested)
            return Object.freeze({ kind: "unknown", reason: "cancelled_before_start" });
        started = true;
        try {
            for await (const event of gateway.submitTurn(input)) {
                if (event.runId !== input.runId) {
                    unknown("event_identity_mismatch");
                    void cancel("gateway_event_identity_mismatch");
                    continue;
                }
                if (event.type === "turn_completed") {
                    if (terminal) {
                        unknown("duplicate_terminal");
                        void cancel("gateway_duplicate_terminal");
                    }
                    else
                        terminal = structuredClone(event);
                    continue;
                }
                if (problem)
                    continue;
                try {
                    await onEvent(event);
                }
                catch (cause) {
                    logLoopCatch("gateway-turn-execution:consumer", cause, "warn", { sessionId: input.sessionKey, runId: input.runId });
                    unknown("consumer_failed", cause);
                    void cancel("gateway_event_consumer_failed");
                }
            }
        }
        catch (cause) {
            logLoopCatch("gateway-turn-execution:run", cause, "warn", { sessionId: input.sessionKey, runId: input.runId });
            unknown("execution_failed", cause);
            void cancel("gateway_execution_failed");
        }
        finally {
            ended = true;
        }
        // EOF includes the original iterator's finally/cleanup. Cancellation may still be finalizing.
        await cancellationSettled;
        if (!terminal)
            unknown("missing_terminal");
        if (problem)
            return Object.freeze({ ...problem, ...(terminal ? { terminal } : {}) });
        try {
            await onEvent(terminal);
        }
        catch (cause) {
            logLoopCatch("gateway-turn-execution:terminal", cause, "warn", { sessionId: input.sessionKey, runId: input.runId });
            return Object.freeze({ kind: "unknown", reason: "consumer_failed", cause, terminal });
        }
        return Object.freeze({ kind: "terminal", terminal: terminal });
    });
    return Object.freeze({ finished, cancel, dispose(reason = "gateway_execution_disposed") {
            if (disposal)
                return disposal;
            const cancelling = ended ? Promise.resolve() : cancel(reason).then(() => { }, () => { });
            disposal = (async () => {
                await Promise.all([cancelling, finished]);
                if (hasCancelFailure)
                    throw cancelFailure;
            })();
            return disposal;
        } });
}
