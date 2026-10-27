import { logCaughtError } from "../../../composition/catchLogging.js";
import { parseHookOutput } from "./parseHookOutput.js";
export class CallbackHookExecutor {
    callbacks = new Map();
    generation = 0;
    state = "active";
    inFlight = 0;
    drainPromise;
    resolveDrain;
    get lifecycleState() {
        return this.state;
    }
    register(name, handler) {
        this.assertActive("register a callback hook");
        const normalized = name.trim();
        if (normalized.length === 0)
            throw new Error("Callback hook name must not be empty.");
        this.callbacks.get(normalized)?.registration.deactivate();
        const generation = ++this.generation;
        let registration;
        registration = new CallbackHookRegistrationImpl(normalized, generation, () => {
            const current = this.callbacks.get(normalized);
            if (current?.registration !== registration)
                return;
            this.callbacks.delete(normalized);
        });
        this.callbacks.set(normalized, { handler, registration });
        return registration;
    }
    unregister(name) {
        this.assertActive("unregister a callback hook");
        const entry = this.callbacks.get(name);
        if (!entry)
            return false;
        this.callbacks.delete(name);
        entry.registration.deactivate();
        return true;
    }
    async dispose() {
        if (this.state === "disposed")
            return;
        this.state = "draining";
        for (const entry of this.callbacks.values())
            entry.registration.deactivate();
        this.callbacks.clear();
        if (this.inFlight > 0) {
            this.drainPromise ??= new Promise((resolve) => {
                this.resolveDrain = resolve;
            });
            await this.drainPromise;
        }
        this.state = "disposed";
    }
    async execute(options) {
        const entry = this.callbacks.get(options.hook.name);
        if (!entry) {
            return {
                stdout: "",
                stderr: `Callback hook ${options.hook.name} is not registered.`,
                outcome: "non_blocking_error",
                output: { type: "sync" },
            };
        }
        this.inFlight += 1;
        try {
            const result = await entry.handler({ hookInput: structuredClone(options.hookInput), signal: options.signal });
            if (typeof result === "string") {
                return {
                    stdout: result,
                    stderr: "",
                    exitCode: 0,
                    outcome: "success",
                    output: parseHookOutput(result),
                };
            }
            return {
                stdout: "",
                stderr: "",
                exitCode: 0,
                outcome: "success",
                output: result ?? { type: "sync" },
            };
        }
        catch (error) {
            logCaughtError("hook.callback.execute", error, () => options.signal?.aborted ? "debug" : "warn", { sessionId: options.hookInput.sessionId });
            return {
                stdout: "",
                stderr: error instanceof Error ? error.message : String(error),
                outcome: "non_blocking_error",
                output: { type: "sync" },
            };
        }
        finally {
            this.inFlight -= 1;
            if (this.state === "draining" && this.inFlight === 0) {
                this.resolveDrain?.();
                this.resolveDrain = undefined;
                this.drainPromise = undefined;
            }
        }
    }
    assertActive(action) {
        if (this.state !== "active") {
            throw new Error(`Cannot ${action}; callback hook executor is ${this.state}.`);
        }
    }
}
class CallbackHookRegistrationImpl {
    name;
    generation;
    remove;
    activeState = true;
    constructor(name, generation, remove) {
        this.name = name;
        this.generation = generation;
        this.remove = remove;
    }
    get active() {
        return this.activeState;
    }
    dispose() {
        if (!this.activeState)
            return;
        this.activeState = false;
        this.remove();
    }
    deactivate() {
        this.activeState = false;
    }
}
