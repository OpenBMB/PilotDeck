export class ImChatSessionState {
    maxPendingTurns;
    pendingTurns = new Map();
    generations = new Map();
    activeRuns = new Map();
    constructor(options) {
        this.maxPendingTurns = options.maxPendingTurns;
    }
    generation(chatId) {
        return this.generations.get(chatId) ?? 0;
    }
    isCurrent(chatId, generation) {
        return this.generation(chatId) === generation;
    }
    resetForNewSession(chatId) {
        this.generations.set(chatId, this.generation(chatId) + 1);
        this.pendingTurns.delete(chatId);
        this.activeRuns.delete(chatId);
    }
    queueTurn(chatId, turn) {
        const pending = this.pendingTurns.get(chatId) ?? [];
        pending.push(turn);
        if (pending.length > this.maxPendingTurns) {
            pending.splice(0, pending.length - this.maxPendingTurns);
        }
        this.pendingTurns.set(chatId, pending);
    }
    shiftTurn(chatId) {
        const pending = this.pendingTurns.get(chatId);
        const next = pending?.shift();
        if (pending && pending.length === 0) {
            this.pendingTurns.delete(chatId);
        }
        return next;
    }
    setActiveRun(chatId, run) {
        this.activeRuns.set(chatId, run);
    }
    activeRun(chatId) {
        return this.activeRuns.get(chatId);
    }
    clearActiveRun(chatId) {
        this.activeRuns.delete(chatId);
    }
}
