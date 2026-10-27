import { createNativePlanTodoRuntime, } from "../plan-todo/index.js";
import { createPlanFileManager, } from "../tool/index.js";
import { combineModuleAssemblyAssociations, readModuleAssemblyAssociation, validateModuleAssemblyAssociation } from "./ModuleAssemblyAssociation.js";
/**
 * Composes the existing plan-file and durable plan/todo consumers for one
 * session. Project execution storage and session event/projection ownership
 * remain with their existing providers.
 */
export class SessionPlanTodoBundle {
    options;
    constructor(options) {
        this.options = options;
    }
    compose() {
        const producerAssembly = readModuleAssemblyAssociation(this.options.storage);
        if (producerAssembly) {
            for (const [value, port, method] of [
                [this.options.storage.transcript, "AgentTranscriptWriter", "recordSessionEvent"],
                [this.options.storage.projections, "SessionProjectionDriver", "snapshot"],
            ]) {
                if (!producerAssembly.bindings.some(binding => binding.value === value
                    && !binding.record.owner.startsWith("borrowed;")
                    && binding.record.provides.some(provided => provided.port === port && provided.methods.includes(method)))) {
                    throw new TypeError(`Selected session storage has no original ${port} producer binding.`);
                }
            }
        }
        const nativeOptions = {
            sessionId: this.options.sessionKey,
            transcript: this.options.storage.transcript,
            projections: this.options.storage.projections,
            observation: this.options.observation,
            ...(producerAssembly ? { moduleAssembly: producerAssembly } : {}),
        };
        const planTodoManager = createNativePlanTodoRuntime(nativeOptions);
        const nativeAssembly = validateModuleAssemblyAssociation(planTodoManager.getModuleAssemblySnapshot());
        const moduleAssembly = producerAssembly
            ? combineModuleAssemblyAssociations([producerAssembly, nativeAssembly]) : nativeAssembly;
        return {
            moduleAssembly,
            planFileManager: createPlanFileManager({
                projectRoot: this.options.projectRoot,
                storage: this.options.planStorage,
            }),
            planTodoManager,
        };
    }
}
