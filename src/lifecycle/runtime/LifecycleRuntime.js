import { HookRuntime } from "../../extension/hooks/execution/HookRuntime.js";
import { copyHookExecutionIdentity, createHookInput } from "../../extension/hooks/protocol/input.js";
import { emptyLifecycleDispatchResult } from "../protocol/payloads.js";
import { constructionScope, domainModuleAssembly } from "../../agent/runtime/DomainModuleAssembly.js";
export class LifecycleRuntime {
    hooks;
    moduleAssembly;
    constructor(hooks = new HookRuntime()) {
        this.hooks = hooks;
        this.moduleAssembly = domainModuleAssembly({ moduleId: "LifecycleRuntime", implementation: this, scope: constructionScope(), methods: ["dispatch", "dispose"],
            dependencies: [{ port: "HookRuntime", value: hooks, methods: ["run", "dispose"] }], state: [], entities: [],
            lifecycle: { activate: "constructor", ready: "borrowed HookRuntime validated", stopAccepting: "HookRuntime disposal", drain: "HookRuntime disposal", dispose: "original HookRuntime disposal", rollback: "no additional resources" } });
    }
    dispose() {
        return this.hooks.dispose();
    }
    /** Subscribe to volatile execution transitions without exposing HookRuntime itself. */
    subscribeHookExecutionEvents(handler) {
        return this.hooks.subscribeExecutionEvents(handler);
    }
    completeAsyncHook(id, completion = {}) {
        return this.hooks.completeAsyncHook(id, completion);
    }
    cancelAsyncHook(id) {
        return this.hooks.cancelAsyncHook(id);
    }
    collectAsyncHookResponses() {
        return this.hooks.collectAsyncResponses();
    }
    removeDeliveredAsyncHookResponses() {
        this.hooks.removeDeliveredAsyncResponses();
    }
    async dispatch(input) {
        const execution = copyHookExecutionIdentity(input.execution, input.baseInput);
        const hookInput = createHookInput(input.event, input.baseInput, input.payload);
        const hookResult = await this.hooks.run({
            event: input.event,
            hookInput,
            matchQuery: input.matchQuery,
            cwd: input.baseInput.cwd,
            env: input.env,
            signal: input.signal,
            ...(execution ? { execution } : {}),
        });
        return {
            effects: hookResult.effects,
            messages: createMessagesFromEffects(hookResult.effects),
            events: hookResult.events,
            blockingErrors: hookResult.blockingErrors,
            nonBlockingErrors: hookResult.nonBlockingErrors,
            pendingAsyncHooks: hookResult.pendingAsyncHooks,
        };
    }
}
export class NullLifecycleRuntime extends LifecycleRuntime {
    constructor() {
        super(new HookRuntime({}));
    }
    async dispatch() {
        return emptyLifecycleDispatchResult();
    }
}
function createMessagesFromEffects(effects) {
    const messages = [];
    for (const effect of effects) {
        if (effect.type === "additional_context") {
            messages.push({
                role: "user",
                content: [
                    {
                        type: "text",
                        text: `<hook_context source="${effect.source}">\n${effect.content}\n</hook_context>`,
                    },
                ],
                metadata: { synthetic: true, purpose: "hook_context" },
            });
        }
    }
    return messages;
}
