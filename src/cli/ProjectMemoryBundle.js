import { createEdgeClawMemoryProviderFromConfig, } from "../context/index.js";
/**
 * Project-scoped native memory provider composition. It owns only the
 * provider/service construction and exact close operation; maintenance
 * scheduling belongs to the application-owned maintenance controller.
 */
export class ProjectMemoryBundle {
    options;
    resources = {};
    providerDisposer;
    staged = false;
    disposePromise;
    constructor(options) {
        this.options = options;
    }
    stage() {
        if (this.staged) {
            throw new Error("ProjectMemoryBundle.stage called more than once.");
        }
        if (this.disposePromise) {
            throw new Error("ProjectMemoryBundle is already disposing.");
        }
        this.staged = true;
        const { createProvider, providerFactory, ...input } = this.options;
        const created = providerFactory
            ? providerFactory(this.options)
            : (() => {
                const native = (createProvider ?? createEdgeClawMemoryProviderFromConfig)(input);
                return native
                    ? {
                        memory: native.provider,
                        maintenance: native.service,
                        management: native.service,
                        dispose: () => native.service.close(),
                    }
                    : undefined;
            })();
        if (created) {
            this.resources = {
                memory: created.memory,
                memoryService: created.maintenance,
                memoryManagement: created.management,
                ...(!providerFactory && !createProvider ? { memoryMaintenanceRequiresScope: true } : {}),
            };
            this.providerDisposer = created.dispose;
        }
        return this.resources;
    }
    dispose() {
        return this.disposePromise ??= Promise.resolve().then(async () => {
            await this.providerDisposer?.();
        });
    }
}
