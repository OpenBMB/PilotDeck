import { logCaughtError } from "../../composition/catchLogging.js";
import { DialogGatewayError } from "../dialog/errors.js";
/**
 * Native coordinator for a prepared replacement transaction.
 *
 * It owns only live reservations, submit claims, and timeout scheduling.
 * Durable transcript rewrite/finalization and Router/Agent lifecycle are
 * delegated to their existing providers through narrow ports.
 */
export class GatewayTurnReplacementCoordinator {
    options;
    pending = new Map();
    transcriptWriteReservations = new Set();
    timeoutMs;
    warn;
    constructor(options) {
        this.options = options;
        this.timeoutMs = Math.max(1, options.timeoutMs);
        this.warn = options.warn ?? ((message, error) => console.warn(message, error));
    }
    reserveTranscriptWrite(sessionKey, operation) {
        if (this.hasTranscriptWriteReservation(sessionKey) || this.pending.has(sessionKey)) {
            throw new DialogGatewayError("SESSION_BUSY", `Cannot ${operation} while another transcript update is pending.`);
        }
        this.transcriptWriteReservations.add(sessionKey);
    }
    releaseTranscriptWrite(sessionKey) {
        this.transcriptWriteReservations.delete(sessionKey);
    }
    hasTranscriptWriteReservation(sessionKey) {
        return this.transcriptWriteReservations.has(sessionKey);
    }
    async replaceLastTurn(input) {
        const replaceLastTurn = this.requireReplace();
        if (typeof input.replacementTurnId !== "string" || !input.replacementTurnId.trim()) {
            throw new DialogGatewayError("replace_invalid_input", "replacementTurnId is required.");
        }
        if (this.hasTranscriptWriteReservation(input.sessionKey) || this.pending.has(input.sessionKey)) {
            throw new DialogGatewayError("replace_turn_pending", "A replacement transaction is already pending for this session.");
        }
        const activeRunId = this.options.session.activeTurnRunId(input.sessionKey);
        if (activeRunId && activeRunId !== input.expectedTurnId) {
            throw new DialogGatewayError("replace_turn_conflict", "The selected message is no longer the active turn.", { activeRunId, expectedTurnId: input.expectedTurnId });
        }
        const finalizeLastTurnReplacement = this.requireFinalizeForReplace();
        this.transcriptWriteReservations.add(input.sessionKey);
        let result;
        try {
            if (activeRunId) {
                await this.options.session.abortExpectedTurn(input.sessionKey, activeRunId);
            }
            // Stop the session-owned writer and background metadata work before the
            // storage provider rewrites the durable transcript tail.
            await this.options.session.closeSession(input.sessionKey);
            result = await replaceLastTurn(input);
            this.pending.set(input.sessionKey, {
                transactionId: result.transactionId,
                replacementTurnId: input.replacementTurnId,
                projectKey: input.projectKey,
                phase: "prepared",
            });
            this.scheduleTimeout(input.sessionKey);
            return result;
        }
        catch (error) {
            logCaughtError("gateway/client/GatewayTurnReplacementCoordinator.GatewayTurnReplacementCoordinator.replaceLastTurn:118", error, "warn", () => ({ sessionId: input?.sessionKey }));
            this.clearPending(input.sessionKey);
            if (result) {
                await finalizeLastTurnReplacement({
                    sessionKey: input.sessionKey,
                    projectKey: input.projectKey,
                    transactionId: result.transactionId,
                    action: "rollback",
                }).catch((caughtError) => { logCaughtError("gateway/client/GatewayTurnReplacementCoordinator.GatewayTurnReplacementCoordinator.replaceLastTurn:121", caughtError, () => caughtError instanceof Error && (caughtError.name === "AbortError" || caughtError.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey })); return undefined; });
            }
            throw error;
        }
        finally {
            this.transcriptWriteReservations.delete(input.sessionKey);
        }
    }
    claimForSubmit(sessionKey, runId) {
        const pending = this.pending.get(sessionKey);
        if (!pending)
            return "none";
        if (pending.replacementTurnId !== runId || pending.phase !== "prepared")
            return "conflict";
        pending.phase = "submitting";
        if (pending.timeout) {
            clearTimeout(pending.timeout);
            pending.timeout = undefined;
        }
        return "claimed";
    }
    releaseSubmitClaim(sessionKey, runId) {
        const pending = this.pending.get(sessionKey);
        if (!pending || pending.replacementTurnId !== runId || pending.phase !== "submitting")
            return;
        if (pending.accepted)
            return;
        pending.phase = "prepared";
        this.scheduleTimeout(sessionKey);
    }
    async commitAcceptedInput(sessionKey, runId) {
        const pending = this.pending.get(sessionKey);
        if (!pending || pending.replacementTurnId !== runId || pending.phase !== "submitting")
            return;
        pending.accepted = true;
        if (this.options.deferFinalizationUntilDrained && this.options.session.hasActiveTurn(sessionKey))
            return;
        await this.completeSubmit(sessionKey, runId);
    }
    async completeSubmit(sessionKey, runId) {
        const pending = this.pending.get(sessionKey);
        const finalizeLastTurnReplacement = this.options.storage?.finalizeLastTurnReplacement;
        if (!pending
            || pending.replacementTurnId !== runId
            || pending.phase !== "submitting"
            || !pending.accepted
            || !finalizeLastTurnReplacement
            || (this.options.deferFinalizationUntilDrained && this.options.session.hasActiveTurn(sessionKey))) {
            return;
        }
        pending.phase = "finalizing";
        if (pending.timeout)
            clearTimeout(pending.timeout);
        try {
            if (this.options.deferFinalizationUntilDrained)
                await this.options.session.closeSession(sessionKey);
            await finalizeLastTurnReplacement({
                sessionKey,
                projectKey: pending.projectKey,
                transactionId: pending.transactionId,
                action: "commit",
            });
        }
        catch (error) {
            // Durable acceptance cannot roll back; retain the transaction for commit retry.
            logCaughtError("gateway/client/GatewayTurnReplacementCoordinator.ts:189", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.warn("[pilotdeck] failed to remove accepted replacement backup:", error) });
            pending.phase = "submitting";
            return;
        }
        finally {
            if (pending.phase === "finalizing")
                this.clearPending(sessionKey);
        }
    }
    async finalizeLastTurnReplacement(input) {
        const finalizeLastTurnReplacement = this.requireFinalize();
        const pending = this.pending.get(input.sessionKey);
        if (!pending || pending.transactionId !== input.transactionId) {
            throw new DialogGatewayError("replace_transaction_conflict", "The replacement transaction is no longer pending.");
        }
        const retryAcceptedCommit = pending.phase === "submitting" && pending.accepted && input.action === "commit";
        if (pending.phase !== "prepared" && !retryAcceptedCommit) {
            throw new DialogGatewayError("replace_transaction_pending", "The replacement transaction is already being finalized.");
        }
        pending.phase = "finalizing";
        if (pending.timeout)
            clearTimeout(pending.timeout);
        try {
            if (input.action === "rollback" || this.options.deferFinalizationUntilDrained) {
                if (this.options.session.hasActiveTurn(input.sessionKey)) {
                    throw new DialogGatewayError("replace_transaction_active", "The replacement cannot be finalized while its turn is active.");
                }
                await this.options.session.closeSession(input.sessionKey);
            }
            const result = await finalizeLastTurnReplacement(input);
            this.clearPending(input.sessionKey);
            return result;
        }
        catch (error) {
            logCaughtError("gateway/client/GatewayTurnReplacementCoordinator.GatewayTurnReplacementCoordinator.finalizeLastTurnReplacement:228", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", () => ({ sessionId: input?.sessionKey }));
            pending.phase = pending.accepted ? "submitting" : "prepared";
            if (!pending.accepted)
                this.scheduleTimeout(input.sessionKey);
            throw error;
        }
    }
    dispose() {
        for (const pending of this.pending.values()) {
            if (pending.timeout)
                clearTimeout(pending.timeout);
        }
        this.pending.clear();
        this.transcriptWriteReservations.clear();
    }
    requireReplace() {
        const replaceLastTurn = this.options.storage?.replaceLastTurn;
        if (!replaceLastTurn) {
            throw new Error("replace_last_turn is not configured. Wire `replaceLastTurn` via createLocalGateway.");
        }
        return replaceLastTurn;
    }
    requireFinalizeForReplace() {
        const finalizeLastTurnReplacement = this.options.storage?.finalizeLastTurnReplacement;
        if (!finalizeLastTurnReplacement) {
            throw new Error("finalize_last_turn_replacement is required when replace_last_turn is configured.");
        }
        return finalizeLastTurnReplacement;
    }
    requireFinalize() {
        const finalizeLastTurnReplacement = this.options.storage?.finalizeLastTurnReplacement;
        if (!finalizeLastTurnReplacement) {
            throw new Error("finalize_last_turn_replacement is not configured. Wire `finalizeLastTurnReplacement` via createLocalGateway.");
        }
        return finalizeLastTurnReplacement;
    }
    scheduleTimeout(sessionKey) {
        const pending = this.pending.get(sessionKey);
        if (!pending || pending.phase !== "prepared")
            return;
        if (pending.timeout)
            clearTimeout(pending.timeout);
        pending.timeout = setTimeout(() => {
            void this.rollbackExpired(sessionKey, pending.transactionId);
        }, this.timeoutMs);
        pending.timeout.unref?.();
    }
    clearPending(sessionKey) {
        const pending = this.pending.get(sessionKey);
        if (pending?.timeout)
            clearTimeout(pending.timeout);
        this.pending.delete(sessionKey);
    }
    async rollbackExpired(sessionKey, transactionId) {
        const pending = this.pending.get(sessionKey);
        const finalizeLastTurnReplacement = this.options.storage?.finalizeLastTurnReplacement;
        if (!pending || !finalizeLastTurnReplacement || pending.transactionId !== transactionId || pending.phase !== "prepared")
            return;
        if (this.options.session.hasActiveTurn(sessionKey)) {
            this.scheduleTimeout(sessionKey);
            return;
        }
        pending.phase = "finalizing";
        try {
            await this.options.session.closeSession(sessionKey);
            await finalizeLastTurnReplacement({
                sessionKey,
                projectKey: pending.projectKey,
                transactionId: pending.transactionId,
                action: "rollback",
            });
            this.clearPending(sessionKey);
        }
        catch (error) {
            pending.phase = "prepared";
            logCaughtError("gateway/client/GatewayTurnReplacementCoordinator.ts:310", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {}, { warn: () => this.warn("[pilotdeck] failed to roll back expired replacement transaction:", error) });
            this.scheduleTimeout(sessionKey);
        }
    }
}
