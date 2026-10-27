import { logCaughtError } from "../composition/catchLogging.js";
import { randomUUID } from "node:crypto";
import { validateModuleAssembly } from "../composition/moduleAssembly.js";
import { createAlwaysOnManager, createStandaloneAlwaysOnControl, SessionConfigOverrides, } from "../always-on/index.js";
import { createCronManager, } from "../cron/index.js";
import { createProjectSessionReadSideBundle, } from "../session/index.js";
import { combineModuleAssemblyAssociations, collectModuleAssemblyAssociations, readModuleAssemblyAssociation, } from "./ModuleAssemblyAssociation.js";
/**
 * Application-owned bundle for project automation providers.
 *
 * It owns only composition generations and lifecycle order. Native managers
 * retain their scheduler, storage, active-run, and drain ownership; Gateway
 * remains a narrow-port consumer.
 */
export class ProjectAutomationBundle {
    options;
    sessionOverrides;
    sessionCatalog;
    sessionTranscriptReader;
    makeAlwaysOn;
    makeCron;
    makeStandaloneAlwaysOnControl;
    generation;
    attachment;
    started = false;
    stopPromise;
    lifecycleTail = Promise.resolve();
    lifecyclePending = 0;
    stopping = false;
    startupCleanupErrors = [];
    needsFreshGeneration = false;
    fallbackControls = new Map();
    generationRecords = new WeakMap();
    generationOwnership = new WeakMap();
    publishedFallback;
    generationSnapshots = new WeakMap();
    failedGenerationSnapshots = new Map();
    selectedProducerAssembly;
    constructor(options) {
        this.options = options;
        this.sessionOverrides = options.sessionOverrides ?? new SessionConfigOverrides();
        const readSide = createProjectSessionReadSideBundle(options);
        this.sessionCatalog = readSide.catalog;
        this.sessionTranscriptReader = readSide.transcriptReader;
        this.selectedProducerAssembly = combineModuleAssemblyAssociations([
            ...(options.moduleAssembly ? [options.moduleAssembly] : []),
            collectModuleAssemblyAssociations([readSide, this.sessionCatalog, this.sessionTranscriptReader,
                ...[options.storageProvider, options.alwaysOnStorageProvider, options.cronStorageProvider].filter((value) => !!value)]),
        ]);
        this.makeAlwaysOn = options.createAlwaysOnManager ?? createAlwaysOnManager;
        this.makeCron = options.createCronManager ?? createCronManager;
        this.makeStandaloneAlwaysOnControl = options.createStandaloneAlwaysOnControl ?? createStandaloneAlwaysOnControl;
        this.generation = this.stage(options.config);
    }
    /** Static contribution needed while `createLocalGateway()` builds its first project runtime. */
    getInitialGatewayOptions() {
        return {
            automationAssemblySource: this,
            extraTools: this.getTools(this.generation),
            sessionOverrides: this.sessionOverrides,
            cron: this.generation.cron,
        };
    }
    getModuleAssemblySnapshot() {
        return combineModuleAssemblyAssociations([this.failedGenerationSnapshots.get(this.generation) ?? this.generationAssembly(this.generation),
            ...this.failedGenerationSnapshots.values()]);
    }
    generationAssembly(generation) {
        const inputs = [this.selectedProducerAssembly, ...(this.attachment?.moduleAssembly ? [this.attachment.moduleAssembly] : [])];
        const managers = [];
        const constructionDependencies = [];
        const roots = new Set(this.attachment?.moduleAssembly?.records ?? []);
        for (const binding of this.selectedProducerAssembly.bindings) {
            if (!roots.has(binding.record) && !binding.record.owner.startsWith("borrowed;") && !managers.includes(binding.record))
                managers.push(binding.record);
        }
        const fallback = new Set(this.fallbackControls.keys());
        if (this.publishedFallback)
            fallback.add(this.publishedFallback);
        for (const provider of [generation.alwaysOn, generation.cron, ...fallback]) {
            if (!provider)
                continue;
            const snapshot = readModuleAssemblyAssociation(provider);
            if (!snapshot) {
                if (fallback.has(provider))
                    continue;
                throw new Error("Selected automation provider has not delivered its original module assembly metadata.");
            }
            const manager = snapshot.bindings.find(binding => binding.value === provider);
            if (!manager) {
                throw new Error("Selected automation manager identity is absent from its module assembly metadata.");
            }
            for (const binding of snapshot.bindings) {
                if (!roots.has(binding.record) && !binding.record.owner.startsWith("borrowed;") && !managers.includes(binding.record)) {
                    managers.push(binding.record);
                }
                if (!fallback.has(provider) && binding.value === provider && !roots.has(binding.record) && !binding.record.owner.startsWith("borrowed;")
                    && !constructionDependencies.includes(binding.record))
                    constructionDependencies.push(binding.record);
            }
            inputs.push(snapshot);
        }
        let record = this.generationRecords.get(generation);
        if (!record) {
            const id = randomUUID();
            record = Object.freeze({
                moduleId: "ProjectAutomationBundle", instanceId: `automation:${id}`, implementationId: "ProjectAutomationBundle",
                contract: "ProjectAutomationBundle", contractVersion: "1", scope: { kind: "operation", id },
                instancePolicy: "single", owner: "ProjectAutomationBundle",
                provides: [{ port: "ProjectAutomationBundle", version: "1", methods: ["start", "reload", "stop"], capabilities: [] }],
                requires: constructionDependencies.flatMap(manager => manager.provides.map(port => ({
                    providerId: manager.instanceId, port: port.port, version: port.version, methods: port.methods,
                }))),
                requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
                state: [{ entity: "automation.generation", field: "selection", kind: "ephemeral",
                        source: "Exact staged manager instances", revision: id, persistenceOwner: "none; original managers own business stores" }],
                lifecycle: { activate: "bind exact facade; start Always-On then Cron", ready: "both original starts complete before publication",
                    stopAccepting: "original stopping guard and control unpublication", drain: "original lifecycle tail; Cron then Always-On stop",
                    dispose: "original stopGeneration; no metadata-driven disposal", rollback: "original candidate drain and previous generation restoration" },
                observation: { tracking: "incomplete", producer: "ProjectAutomationBundle", entities: [],
                    queryScope: "Selected local generation", gaps: "Metadata associates selected instances; no business history or remote readiness certification." },
            });
            const providers = combineModuleAssemblyAssociations(inputs);
            record = validateModuleAssembly([...providers.records, record]).find(selected => selected.instanceId === record.instanceId);
            this.generationRecords.set(generation, record);
        }
        let relations = this.generationOwnership.get(record);
        if (!relations) {
            relations = new Map();
            this.generationOwnership.set(record, relations);
        }
        const ownership = managers.map(member => {
            let relation = relations.get(member);
            if (!relation) {
                relation = Object.freeze({ owner: record, member });
                relations.set(member, relation);
            }
            return relation;
        });
        inputs.push({ records: [record], bindings: [{ value: this, record }], ownership });
        const snapshot = combineModuleAssemblyAssociations(inputs);
        this.generationSnapshots.set(generation, snapshot);
        return snapshot;
    }
    /** Attach the only turn facade consumed by native automation providers. */
    attach(attachment) {
        if (this.attachment) {
            throw new Error("ProjectAutomationBundle.attach may only be called once.");
        }
        this.attachment = attachment;
        this.bindGeneration(this.generation, { alwaysOnChanged: true, cronChanged: true });
    }
    /** Start providers in dependency order, publishing only an all-started generation. */
    async start() {
        if (this.startupCleanupErrors.length > 0)
            await this.stop();
        const previousStop = this.stopPromise;
        if (previousStop) {
            await previousStop;
            if (this.stopPromise && this.stopPromise !== previousStop) {
                throw new Error("Project automation is stopping.");
            }
            if (this.stopPromise === previousStop)
                this.stopPromise = undefined;
        }
        return this.admitLifecycle(() => this.startOwnedGeneration());
    }
    async startOwnedGeneration() {
        if (this.started)
            return this.status(this.generation);
        this.requireAttachment();
        let publicationAttempted = false;
        try {
            if (this.needsFreshGeneration) {
                this.generation = this.stage(this.generation.config);
                this.needsFreshGeneration = false;
                this.bindGeneration(this.generation, { alwaysOnChanged: true, cronChanged: true });
            }
            await this.startGeneration(this.generation, { alwaysOnChanged: true, cronChanged: true });
            publicationAttempted = true;
            this.publishGeneration(this.generation);
            this.started = true;
            return this.status(this.generation);
        }
        catch (error) {
            logCaughtError("cli/ProjectAutomationBundle.ProjectAutomationBundle.start:177", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            const cleanupError = await this.stopGeneration(this.generation, { alwaysOnChanged: true, cronChanged: true });
            this.needsFreshGeneration = true;
            if (publicationAttempted) {
                try {
                    this.unpublish();
                }
                catch (unpublishError) {
                    cleanupError.push(unpublishError);
                }
            }
            this.startupCleanupErrors = cleanupError;
            throw combineFailure("Project automation startup failed.", error, ...cleanupError);
        }
    }
    /**
     * Replace changed provider families without making Gateway or SessionRuntime
     * an owner of their business state. Build failures leave the prior generation
     * untouched; start failures rebuild and restore the prior changed providers.
     */
    reload(input) {
        return this.admitLifecycle(() => this.reloadOwnedGeneration(input));
    }
    async reloadOwnedGeneration(input) {
        const changes = {
            alwaysOnChanged: input.alwaysOnChanged,
            cronChanged: input.cronChanged,
        };
        if (!changes.alwaysOnChanged && !changes.cronChanged) {
            return this.status(this.generation);
        }
        const previous = this.generation;
        // Construction is intentionally effect-free. A malformed new config cannot
        // tear down a working provider generation.
        const candidate = this.stage(input.config, previous, changes);
        if (!this.started) {
            this.generation = candidate;
            if (this.attachment)
                this.bindGeneration(candidate, changes);
            return this.status(candidate);
        }
        this.requireAttachment();
        // Stop forwarding Gateway controls to a provider that is about to drain.
        this.publishGeneration({
            config: input.config,
            alwaysOn: changes.alwaysOnChanged ? undefined : previous.alwaysOn,
            cron: changes.cronChanged ? undefined : previous.cron,
        });
        const previousStopError = await this.stopGeneration(previous, changes);
        if (previousStopError.length > 0) {
            throw new AggregateError(previousStopError, "Project automation reload could not stop the previous generation; no replacement was started.");
        }
        try {
            this.bindGeneration(candidate, changes);
            await this.startGeneration(candidate, changes);
            this.generation = candidate;
            this.publishGeneration(candidate);
            return this.status(candidate);
        }
        catch (error) {
            logCaughtError("cli/ProjectAutomationBundle.ProjectAutomationBundle.reload:233", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
            const candidateStopError = await this.stopGeneration(candidate, changes);
            let restored;
            try {
                restored = this.stage(previous.config, previous, changes);
                this.bindGeneration(restored, changes);
                await this.startGeneration(restored, changes);
                this.generation = restored;
                this.publishGeneration(restored);
            }
            catch (restoreError) {
                logCaughtError("cli/ProjectAutomationBundle.ProjectAutomationBundle.reload:241", restoreError, () => restoreError instanceof Error && (restoreError.name === "AbortError" || restoreError.name === "SidecarAbortError") ? "debug" : "warn", {});
                const restoreStopError = restored ? await this.stopGeneration(restored, changes) : [];
                this.generation = {
                    config: input.config,
                    alwaysOn: changes.alwaysOnChanged ? undefined : previous.alwaysOn,
                    cron: changes.cronChanged ? undefined : previous.cron,
                };
                const unpublishErrors = [];
                try {
                    this.publishGeneration(this.generation);
                }
                catch (unpublishError) {
                    unpublishErrors.push(unpublishError);
                }
                throw combineFailure("Project automation reload failed and the previous generation could not be restored.", error, ...candidateStopError, restoreError, ...restoreStopError, ...unpublishErrors);
            }
            throw combineFailure("Project automation reload failed; the previous generation was restored.", error, ...candidateStopError);
        }
    }
    /** Stop in reverse dependency order and remove Gateway control consumers. */
    stop() {
        if (this.stopPromise)
            return this.stopPromise;
        if (!this.started && this.lifecyclePending === 0 && this.startupCleanupErrors.length === 0)
            return Promise.resolve();
        this.stopping = true;
        let resolveStop;
        let rejectStop;
        this.stopPromise = new Promise((resolve, reject) => { resolveStop = resolve; rejectStop = reject; });
        this.sealFallbackControls();
        void this.stopOwnedGeneration().then(resolveStop, rejectStop);
        return this.stopPromise;
    }
    admitLifecycle(operation) {
        if (this.stopping)
            return Promise.reject(new Error("Project automation is stopping."));
        const pending = this.lifecyclePending > 0;
        this.lifecyclePending++;
        const previous = this.lifecycleTail;
        let resolveResult;
        let rejectResult;
        const result = new Promise((resolve, reject) => { resolveResult = resolve; rejectResult = reject; });
        this.lifecycleTail = result.then(() => undefined, () => undefined);
        const settled = result.finally(() => { this.lifecyclePending--; });
        // Register ownership before provider callbacks can synchronously reenter stop.
        const invoke = () => {
            if (this.startupCleanupErrors.length > 0) {
                rejectResult(this.startupCleanupErrors.length === 1 ? this.startupCleanupErrors[0]
                    : new AggregateError(this.startupCleanupErrors, "Project automation provider cleanup failed."));
                return;
            }
            void operation().then(resolveResult, rejectResult);
        };
        if (pending)
            void previous.then(invoke);
        else
            invoke();
        return settled;
    }
    async stopOwnedGeneration() {
        const errors = [];
        const unpublishErrors = [];
        let unpublished = false;
        try {
            if (this.lifecyclePending > 0)
                await this.lifecycleTail;
            if (this.fallbackControls.size > 0) {
                unpublished = true;
                try {
                    this.unpublish();
                }
                catch (error) {
                    unpublishErrors.push(error);
                }
            }
            errors.push(...(this.startupCleanupErrors.length > 0 ? this.startupCleanupErrors
                : await this.stopGeneration(this.generation, { alwaysOnChanged: true, cronChanged: true })));
        }
        finally {
            this.started = false;
            this.needsFreshGeneration = true;
            try {
                if (!unpublished)
                    this.unpublish();
            }
            catch (error) {
                errors.push(error);
            }
            finally {
                this.stopping = false;
            }
        }
        errors.push(...unpublishErrors);
        if (errors.length === 1)
            throw errors[0];
        if (errors.length > 1)
            throw new AggregateError(errors, "Project automation provider cleanup failed.");
    }
    stage(config, previous, changes = { alwaysOnChanged: true, cronChanged: true }) {
        return {
            config,
            alwaysOn: previous && !changes.alwaysOnChanged
                ? previous.alwaysOn
                : this.createAlwaysOn(config.alwaysOn),
            cron: previous && !changes.cronChanged
                ? previous.cron
                : this.createCron(config.cron),
        };
    }
    createAlwaysOn(config) {
        if (!config || !Object.values(config.projects).some((project) => project.enabled))
            return undefined;
        const options = {
            config,
            pilotHome: this.options.pilotHome,
            sessionOverrides: this.sessionOverrides,
            logger: this.options.alwaysOnLogger,
            telemetry: this.options.telemetry,
            entityObservationSink: this.options.entityObservationSink,
            onWorktreeCreated: this.options.onWorktreeCreated,
            onWorktreeRemoved: this.options.onWorktreeRemoved,
            onTurnEvent: this.options.onAlwaysOnTurnEvent,
            sessionCatalog: this.sessionCatalog,
            sessionTranscriptReader: this.sessionTranscriptReader,
            alwaysOnStorageProvider: this.options.alwaysOnStorageProvider,
            moduleAssembly: this.selectedProducerAssembly,
        };
        return this.makeAlwaysOn(options);
    }
    createCron(config) {
        if (!config)
            return undefined;
        const options = {
            config,
            pilotHome: this.options.pilotHome,
            sessionOverrides: this.sessionOverrides,
            logger: this.options.cronLogger,
            telemetry: this.options.telemetry,
            entityObservationSink: this.options.entityObservationSink,
            onTurnEvent: this.options.onCronTurnEvent,
            onResultDelivery: this.options.onCronResultDelivery,
            cronStorageProvider: this.options.cronStorageProvider,
            moduleAssembly: this.selectedProducerAssembly,
        };
        return this.makeCron(options);
    }
    bindGeneration(generation, changes) {
        const attachment = this.requireAttachment();
        if (changes.alwaysOnChanged && generation.alwaysOn) {
            generation.alwaysOn.bindAgentGateway(attachment.agentGateway, {
                isProjectBusy: attachment.isProjectBusy, moduleAssembly: attachment.moduleAssembly,
            });
        }
        if (changes.cronChanged && generation.cron) {
            generation.cron.bindAgentGateway(attachment.agentGateway, { moduleAssembly: attachment.moduleAssembly });
        }
    }
    async startGeneration(generation, changes) {
        if (this.attachment?.moduleAssembly)
            this.generationAssembly(generation);
        if (changes.alwaysOnChanged && generation.alwaysOn)
            await generation.alwaysOn.start();
        if (changes.cronChanged && generation.cron)
            await generation.cron.start();
    }
    /** Stops Cron before Always-On so producer dependencies drain in reverse startup order. */
    async stopGeneration(generation, changes) {
        const failures = [];
        let retained = this.generationSnapshots.get(generation);
        if (retained) {
            try {
                retained = this.generationAssembly(generation);
            }
            catch {
                // A refused metadata publication must not be reported as an original cleanup failure.
            }
        }
        if (changes.cronChanged && generation.cron) {
            try {
                await generation.cron.stop();
            }
            catch (error) {
                logCaughtError("cli/ProjectAutomationBundle.ProjectAutomationBundle.stopGeneration:342", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                failures.push(error);
            }
        }
        if (changes.alwaysOnChanged && generation.alwaysOn) {
            try {
                await generation.alwaysOn.stop();
            }
            catch (error) {
                logCaughtError("cli/ProjectAutomationBundle.ProjectAutomationBundle.stopGeneration:349", error, () => error instanceof Error && (error.name === "AbortError" || error.name === "SidecarAbortError") ? "debug" : "warn", {});
                failures.push(error);
            }
        }
        failures.push(...await this.drainFallbackControls());
        if (failures.length && retained)
            this.failedGenerationSnapshots.set(generation, retained);
        else
            this.failedGenerationSnapshots.delete(generation);
        return failures;
    }
    sealFallbackControls() {
        for (const [control, pending] of this.fallbackControls) {
            if (pending)
                continue;
            // Register the shared drain before a provider can synchronously reenter.
            let resolveStop;
            let rejectStop;
            const stop = new Promise((resolve, reject) => { resolveStop = resolve; rejectStop = reject; });
            this.fallbackControls.set(control, stop);
            void stop.catch(() => { });
            try {
                Promise.resolve(control.stop()).then(resolveStop, rejectStop);
            }
            catch (error) {
                rejectStop(error);
            }
        }
    }
    async drainFallbackControls() {
        this.sealFallbackControls();
        const controls = [...this.fallbackControls];
        const outcomes = await Promise.allSettled(controls.map(([, pending]) => pending));
        const errors = [];
        outcomes.forEach((outcome, index) => {
            if (outcome.status === "rejected")
                errors.push(outcome.reason);
            else
                this.fallbackControls.delete(controls[index][0]);
        });
        return errors;
    }
    publishGeneration(generation) {
        const attachment = this.requireAttachment();
        const fallback = generation.alwaysOn ? undefined : this.createFallbackAlwaysOnControl(generation.config);
        // Metadata validation must happen before the original control is published.
        if (fallback) {
            const snapshot = readModuleAssemblyAssociation(fallback);
            if (snapshot) {
                if (!snapshot.bindings.some(binding => binding.value === fallback)) {
                    throw new Error("Selected fallback identity is absent from its module assembly metadata.");
                }
                combineModuleAssemblyAssociations([this.selectedProducerAssembly,
                    ...(attachment.moduleAssembly ? [attachment.moduleAssembly] : []), snapshot]);
            }
        }
        this.publishedFallback = fallback;
        attachment.updateSubsystems({
            extraTools: this.getTools(generation),
            sessionOverrides: this.sessionOverrides,
            cron: generation.cron,
            alwaysOnControl: generation.alwaysOn ?? fallback,
        });
    }
    unpublish() {
        if (!this.attachment)
            return;
        this.attachment.updateSubsystems({
            extraTools: [],
            sessionOverrides: this.sessionOverrides,
            cron: undefined,
            alwaysOnControl: undefined,
        });
        this.publishedFallback = undefined;
    }
    createFallbackAlwaysOnControl(config) {
        const attachment = this.requireAttachment();
        const options = {
            moduleAssembly: combineModuleAssemblyAssociations([this.selectedProducerAssembly,
                ...(attachment.moduleAssembly ? [attachment.moduleAssembly] : [])]),
            entityObservationSink: this.options.entityObservationSink,
            agentGateway: attachment.agentGateway,
            pilotHome: this.options.pilotHome,
            sessionOverrides: this.sessionOverrides,
            alwaysOnConfig: config.alwaysOn,
            telemetry: this.options.telemetry,
            onTurnEvent: this.options.onAlwaysOnTurnEvent,
            alwaysOnStorageProvider: this.options.alwaysOnStorageProvider,
            sessionCatalog: this.sessionCatalog,
            sessionTranscriptReader: this.sessionTranscriptReader,
        };
        const control = this.makeStandaloneAlwaysOnControl(options);
        if ("stop" in control && typeof control.stop === "function") {
            const owned = control;
            if (!this.fallbackControls.has(owned))
                this.fallbackControls.set(owned, undefined);
            if (this.stopping)
                this.sealFallbackControls();
        }
        return control;
    }
    getTools(generation) {
        return [
            ...(generation.alwaysOn?.getTools() ?? []),
            ...(generation.cron?.getTools() ?? []),
        ];
    }
    status(generation) {
        return { alwaysOn: generation.alwaysOn !== undefined, cron: generation.cron !== undefined };
    }
    requireAttachment() {
        if (!this.attachment)
            throw new Error("ProjectAutomationBundle must attach an agent gateway before lifecycle operations.");
        return this.attachment;
    }
}
export function createProjectAutomationBundle(options) {
    return new ProjectAutomationBundle(options);
}
function combineFailure(message, primary, ...cleanupErrors) {
    return new AggregateError([primary, ...cleanupErrors], message, { cause: primary });
}
