import { RuntimeObservation } from "../runtime/observation/RuntimeObservation.js";
import { logLoopCatch } from "../loop/catchLogging.js";
export class LifecycleUnitEvents {
    warningPrefix;
    handlers = new Set();
    constructor(warningPrefix = "[lifecycle:unit-observer]") {
        this.warningPrefix = warningPrefix;
    }
    subscribe(handler) {
        this.handlers.add(handler);
        return () => { this.handlers.delete(handler); };
    }
    emit(event) {
        RuntimeObservation.current()?.lifecycle(event);
        for (const handler of [...this.handlers]) {
            try {
                const result = handler(Object.freeze({ ...event }));
                if (result)
                    void Promise.resolve(result).catch(error => this.warn(error, event));
            }
            catch (error) {
                this.warn(error, event);
            }
        }
    }
    warn(error, event) {
        logLoopCatch("lifecycle-unit:observer", error, "warn", { ...event, path: this.warningPrefix });
    }
}
