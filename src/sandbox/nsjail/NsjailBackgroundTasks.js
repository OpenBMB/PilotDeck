import { logCatch } from "../../tool/catchLogging.js";
/** The port instance is the trusted owner; tool identities never select it. */
export function bindNsjailBackgroundTasks(runtime, binding, assertActive) {
    const owner = Object.freeze({ sessionKey: binding.sessionKey, sandboxKey: binding.sandboxKey, generation: binding.generation });
    const owners = new Map();
    const access = { sessionId: binding.sessionKey };
    const owns = (id) => owners.get(id) === owner;
    let pendingStarts = 0;
    const deferredCompletions = [];
    const methods = {
        async start(spec) {
            assertActive();
            pendingStarts++;
            try {
                const task = await runtime.start({ ...spec, sessionId: binding.sessionKey });
                owners.set(task.taskId, owner);
                assertActive();
                return task;
            }
            finally {
                if (--pendingStarts === 0)
                    for (const deliver of deferredCompletions.splice(0))
                        deliver();
            }
        },
        list(filter) {
            assertActive();
            return runtime.list(filter, access).filter((task) => owns(task.taskId));
        },
        get(id) { assertActive(); return owns(id) ? runtime.get(id, access) : undefined; },
        getOutput(id, offset, maxBytes) {
            assertActive();
            if (!owns(id))
                throw new Error(`Unknown taskId: ${id}`);
            return runtime.getOutput(id, offset, maxBytes, access);
        },
        async wait(id, options) {
            assertActive();
            if (!owns(id))
                return undefined;
            const result = await runtime.wait(id, options, access);
            assertActive();
            return result;
        },
        async stop(id, options) {
            assertActive();
            if (!owns(id))
                throw new Error(`Unknown taskId: ${id}`);
            await runtime.stop(id, options, access);
        },
        subscribeCompletionEvents(handler) {
            assertActive();
            return runtime.subscribeCompletionEvents((event) => {
                const deliver = () => {
                    try {
                        assertActive();
                    }
                    catch (caughtError) {
                        logCatch("warn", "sandbox.nsjail.NsjailBackgroundTasks.deliver.catch52", caughtError);
                        return;
                    }
                    if (owns(event.taskId))
                        handler(event);
                };
                if (!owns(event.taskId) && pendingStarts > 0)
                    deferredCompletions.push(deliver);
                else
                    deliver();
            });
        },
    };
    return new Proxy(runtime, {
        get(target, property) {
            if (property in methods)
                return methods[property];
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
}
