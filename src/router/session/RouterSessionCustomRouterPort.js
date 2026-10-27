export class RouterSessionCustomRouterRegistry {
    registrations = new Map();
    state_ = "active";
    get state() {
        return this.state_;
    }
    register(sessionId, routers) {
        this.assertActive();
        const mapped = new Map();
        for (const router of routers) {
            const id = router.id.trim();
            if (id.length === 0) {
                throw new Error(`Cannot register a custom router with an empty id for session ${sessionId}.`);
            }
            if (mapped.has(id)) {
                throw new Error(`Duplicate custom router '${id}' for session ${sessionId}.`);
            }
            mapped.set(id, router);
        }
        const registration = { routers: mapped };
        this.registrations.set(sessionId, registration);
        let released = false;
        return {
            release: () => {
                if (released)
                    return;
                released = true;
                if (this.registrations.get(sessionId) === registration) {
                    this.registrations.delete(sessionId);
                }
            },
        };
    }
    lookupRouter(extensionId, sessionId) {
        if (this.state_ !== "active" || !sessionId)
            return undefined;
        return this.registrations.get(sessionId)?.routers.get(extensionId);
    }
    clear() {
        this.registrations.clear();
    }
    dispose() {
        if (this.state_ === "disposed")
            return;
        this.clear();
        this.state_ = "disposed";
    }
    assertActive() {
        if (this.state_ !== "active") {
            throw new Error("Router session custom-router registry is disposed.");
        }
    }
}
export function createNativeRouterSessionCustomRouterPort() {
    return new RouterSessionCustomRouterRegistry();
}
