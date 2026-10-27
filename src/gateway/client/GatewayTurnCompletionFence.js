/** Native in-memory completion fence for live Gateway turns. */
export class GatewayTurnCompletionFence {
    bySession = new Map();
    begin(sessionKey, runId) {
        let resolve;
        const done = new Promise((resolveDone) => {
            resolve = resolveDone;
        });
        const controller = new AbortController();
        let confirm;
        const confirmation = new Promise(settle => { confirm = settle; });
        const handle = { runId, signal: controller.signal, done, confirmation, controller, resolve, confirm };
        this.bySession.set(sessionKey, handle);
        return handle;
    }
    isCurrent(sessionKey, handle) {
        return this.bySession.get(sessionKey) === handle;
    }
    cancel(sessionKey, reason, runId) {
        const handle = this.bySession.get(sessionKey);
        if (!handle || (runId !== undefined && handle.runId !== runId))
            return false;
        handle.controller.abort(reason);
        return true;
    }
    complete(sessionKey, handle) {
        if (this.bySession.get(sessionKey) === handle) {
            this.bySession.delete(sessionKey);
        }
        handle.resolve();
    }
    async waitForCompletion(sessionKey) {
        await this.bySession.get(sessionKey)?.done;
    }
    capture(sessionKey, runId) {
        const handle = this.bySession.get(sessionKey);
        return handle?.runId === runId ? handle : undefined;
    }
    settleConfirmation(handle, outcome) {
        handle.confirm(outcome);
    }
}
