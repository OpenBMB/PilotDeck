import { parseHookOutput } from "./parseHookOutput.js";
export class AsyncHookRegistry {
    hooks = new Map();
    state = "active";
    generation = 0;
    get lifecycleState() {
        return this.state;
    }
    register(hook) {
        if (this.state !== "active") {
            throw new Error(`Cannot register an async hook; registry is ${this.state}.`);
        }
        const generation = ++this.generation;
        hook.generation = generation;
        const registeredHook = structuredClone({ ...hook, generation });
        const admittedId = registeredHook.id;
        this.hooks.set(admittedId, registeredHook);
        const registry = this;
        let active = true;
        return {
            id: admittedId,
            generation,
            get active() { return active && registry.hooks.get(admittedId) === registeredHook; },
            dispose: () => {
                if (!active)
                    return;
                active = false;
                if (this.hooks.get(admittedId) === registeredHook)
                    this.hooks.delete(admittedId);
            },
        };
    }
    list() {
        return structuredClone([...this.hooks.values()]);
    }
    describe(id) {
        const hook = this.hooks.get(id);
        if (!hook || hook.generation === undefined)
            return undefined;
        return {
            id: hook.id,
            generation: hook.generation,
            hookName: hook.hookName,
            hookEvent: hook.hookEvent,
            startedAt: new Date(hook.startedAt),
        };
    }
    /**
     * Resume a pending hook only when its external owner has produced a
     * terminal result. Late completions after cancellation/disposal are ignored.
     */
    complete(id, completion = {}) {
        if (this.state !== "active")
            return false;
        const hook = this.hooks.get(id);
        if (!hook || hook.responseDelivered || hook.completion)
            return false;
        const stdout = completion.stdout ?? hook.stdout;
        const output = completion.output ?? parseHookOutput(stdout);
        if (output.type === "async")
            return false;
        hook.completion = {
            stdout,
            stderr: completion.stderr ?? hook.stderr,
            output: structuredClone(output),
        };
        return true;
    }
    /** Cancel a pending hook without manufacturing a successful response. */
    cancel(id) {
        if (this.state !== "active")
            return false;
        return this.hooks.delete(id);
    }
    collectResponses() {
        const responses = [];
        for (const hook of this.hooks.values()) {
            if (hook.responseDelivered || !hook.completion) {
                continue;
            }
            hook.responseDelivered = true;
            responses.push({
                id: hook.id,
                hookName: hook.hookName,
                hookEvent: hook.hookEvent,
                stdout: hook.completion.stdout,
                stderr: hook.completion.stderr,
                output: structuredClone(hook.completion.output),
                rewake: hook.asyncRewake === true && isBlockingOutput(hook.completion.output),
            });
        }
        return responses;
    }
    removeDelivered() {
        for (const hook of this.hooks.values()) {
            if (hook.responseDelivered) {
                this.hooks.delete(hook.id);
            }
        }
    }
    clear() {
        this.hooks.clear();
    }
    async dispose() {
        if (this.state === "disposed")
            return;
        this.state = "draining";
        this.clear();
        this.state = "disposed";
    }
}
function isBlockingOutput(output) {
    return output.type === "sync" && (output.continue === false || output.decision === "block");
}
