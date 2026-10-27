import { createNodeInstructionStoragePort, createNodeToolResultSpillPort, } from "../context/index.js";
/**
 * Project-generation composition for ContextRuntime storage capabilities.
 *
 * It owns only provider selection. InstructionDiscovery retains layer order
 * and prompt policy, ToolResultBudget retains replacement policy, and each
 * Agent session retains its context/turn state. The default remains native
 * Node I/O; explicit providers are useful for isolated deployments without
 * leaking concrete filesystem construction into session consumers.
 */
export class ProjectContextStorageBundle {
    options;
    constructor(options = {}) {
        this.options = options;
    }
    stage() {
        return {
            instructionStorage: this.options.instructionStorage ?? createNodeInstructionStoragePort(),
            toolResultSpill: this.options.toolResultSpill ?? createNodeToolResultSpillPort(),
        };
    }
}
