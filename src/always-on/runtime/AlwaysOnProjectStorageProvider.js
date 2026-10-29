import { resolveAlwaysOnPaths } from "../storage/AlwaysOnPaths.js";
import { DiscoveryPlanStore } from "../storage/DiscoveryPlanStore.js";
import { WorkCycleStore } from "../storage/WorkCycleStore.js";
import { AlwaysOnEventStore } from "../storage/AlwaysOnEventStore.js";
import { DiscoveryReportStore } from "../storage/DiscoveryReportStore.js";
import { DiscoveryStateStore } from "../storage/DiscoveryStateStore.js";
import { resolve } from 'node:path';
import { combineDomainModuleAssemblySnapshots } from '../../agent/runtime/DomainModuleAssembly.js';
import { nativeAutomationStorageAssembly } from './NativeAutomationStorageAssembly.js';
/** Native filesystem composition for one project Always-On state family. */
export function createNativeAlwaysOnProjectStorageProvider() {
    let assembly;
    const provider = {
        getModuleAssemblySnapshot: () => assembly,
        create(input) {
            const paths = resolveAlwaysOnPaths(input);
            const storage = {
                paths,
                stateStore: new DiscoveryStateStore(paths),
                planStore: new DiscoveryPlanStore(paths),
                cycleStore: new WorkCycleStore(paths),
                reportStore: new DiscoveryReportStore(paths),
                eventStore: new AlwaysOnEventStore(paths),
            };
            const definitions = [
                ['DiscoveryStateStorePort', storage.stateStore, ['read', 'markFireStarted', 'markFireCompleted', 'setActiveWorkCycleId', 'setDormant', 'clearDormant'], 'always-on.discovery-state'],
                ['DiscoveryPlanStorePort', storage.planStore, ['readIndex', 'writePlanMarkdown', 'readPlanMarkdown', 'upsert', 'updateStatus', 'getRecord'], 'always-on.plan'],
                ['WorkCycleStorePort', storage.cycleStore, ['getRecord', 'create', 'addPlan', 'updateStatus', 'migrateFromLegacy'], 'always-on.cycle'],
                ['DiscoveryReportStorePort', storage.reportStore, ['writeReport', 'appendRunEvent', 'appendHistory'], 'always-on.report'],
                ['AlwaysOnEventStorePort', storage.eventStore, ['appendEvent'], 'always-on.phase'],
            ];
            const resources = definitions.map(([moduleId, value, methods, entity]) => nativeAutomationStorageAssembly({
                moduleId, value, methods, projectKey: resolve(input.projectKey), dependencies: assembly,
                state: [{ entity, field: 'native project records', kind: 'authority', source: paths.projectDir,
                        revision: 'original persisted run/cycle/plan/event identity', persistenceOwner: moduleId }],
                lifecycle: { activate: 'Construct native store without opening persistent handles', ready: 'Original read/write validates selected records',
                    stopAccepting: 'AlwaysOnRuntime original admission guard', drain: 'Runtime awaits original operations',
                    dispose: 'Filesystem operations and SQLite write locks close in original finally; no long-lived store handle',
                    rollback: 'Original operation cleanup; scheduler/workspace/residual discovery locks remain Runtime-owned' }
            }));
            return { ...storage, moduleAssembly: combineDomainModuleAssemblySnapshots(resources) };
        },
    };
    assembly = nativeAutomationStorageAssembly({ moduleId: 'AlwaysOnProjectStorageProvider', value: provider, methods: ['create'], state: [],
        lifecycle: { activate: 'Select native five-store factory', ready: 'Original stores selected for exact project',
            stopAccepting: 'Runtime admission guard', drain: 'Original Runtime owns admitted operations',
            dispose: 'Factory owns no persistent handles', rollback: 'Native creation refusal propagates to original owner' } });
    return provider;
}
