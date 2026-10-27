import { loadPilotConfig } from "../../pilot/config/loadPilotConfig.js";
import { listModelCatalog, normalizeSessionModelSelection, restoreSessionModelSelection, validateExplicitModelSelection, validateModelSelection, } from "../../gateway/dialog/modelCatalog.js";
/** Native catalog/config policy provider for session model selection. */
export class NativeSessionModelSelectionPolicy {
    env;
    constructor(env = process.env) {
        this.env = env;
    }
    listCatalog(input) {
        return listModelCatalog(input, this.env);
    }
    normalizeSelection(selection) {
        return normalizeSessionModelSelection(selection);
    }
    restoreSelection(projectKey, selection) {
        return restoreSessionModelSelection(projectKey, selection, this.env);
    }
    validateSelection(projectKey, selection) {
        validateModelSelection(projectKey, selection, this.env);
    }
    validateExplicit(projectKey, selection) {
        validateExplicitModelSelection(projectKey, selection, this.env);
    }
    resolveDefault(projectKey) {
        const config = loadPilotConfig({ projectRoot: projectKey, env: this.env }).config;
        return {
            provider: config.agent.model.provider,
            model: config.agent.model.model,
            source: config.router?.enabled ? "router" : "default",
        };
    }
}
