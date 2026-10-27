export class GatewaySessionPermissionModeRegistry {
    modes = new Map();
    get(sessionKey) {
        return this.modes.get(sessionKey)?.current;
    }
    getBase(sessionKey) {
        return this.modes.get(sessionKey)?.baseBeforePlan;
    }
    set(sessionKey, mode) {
        this.modes.set(sessionKey, { current: mode });
    }
    transition(sessionKey, mode, fallbackBase) {
        const previous = this.modes.get(sessionKey);
        if (mode === "plan") {
            this.modes.set(sessionKey, {
                current: mode,
                baseBeforePlan: previous?.baseBeforePlan ?? previous?.current ?? fallbackBase,
            });
            return;
        }
        this.modes.set(sessionKey, { current: mode });
    }
    clear(sessionKey) {
        this.modes.delete(sessionKey);
    }
    dispose() {
        this.modes.clear();
    }
}
