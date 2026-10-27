import { join } from "node:path";
import { SopStateStore } from "./SopStateStore.js";
import { PortableSopRuntimeClient } from "./PortableSopRuntimeClient.js";
/** Host-side lifecycle control. It never changes StaffDeck's SOP transition engine. */
export class StaffDeckSopControlPlane {
    resolveProfile;
    stores = new Map();
    constructor(resolveProfile) {
        this.resolveProfile = resolveProfile;
    }
    async status(input) {
        return this.store(input.projectKey).status(input.sessionKey);
    }
    async authority(input) {
        return this.store(input.projectKey).authority(input.sessionKey, input.expectedRevision);
    }
    async resume(input) {
        return this.store(input.projectKey).resume({
            sessionId: input.sessionKey,
            requestId: input.requestId,
            waitId: input.waitId,
            source: input.source,
            message: input.message,
            ...(input.expectedRevision === undefined ? {} : { expectedRevision: input.expectedRevision }),
            ...(input.slotUpdates ? { slotUpdates: input.slotUpdates } : {}),
            ...(input.authority ? { authority: input.authority } : {}),
        });
    }
    store(projectKey) {
        const profile = this.resolveProfile(projectKey);
        if (!profile)
            throw controlError("SOP_MODULE_DISABLED", "The StaffDeck SOP module is not enabled for this project.");
        const root = join(profile.stateRoot, "sessions");
        let store = this.stores.get(root);
        if (!store) {
            store = new SopStateStore(root, "contract" in profile && profile.contract === "sop.lifecycle/v3"
                ? new PortableSopRuntimeClient(profile.endpoint, { timeoutMs: profile.timeoutMs }) : undefined);
            this.stores.set(root, store);
        }
        return store;
    }
}
function controlError(code, message) {
    return Object.assign(new Error(message), { code });
}
