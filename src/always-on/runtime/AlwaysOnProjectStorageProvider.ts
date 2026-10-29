import { resolveAlwaysOnPaths, type AlwaysOnPaths } from "../storage/AlwaysOnPaths.js";
import { DiscoveryPlanStore } from "../storage/DiscoveryPlanStore.js";
import { WorkCycleStore } from "../storage/WorkCycleStore.js";
import { AlwaysOnEventStore } from "../storage/AlwaysOnEventStore.js";
import { DiscoveryReportStore } from "../storage/DiscoveryReportStore.js";
import { DiscoveryStateStore } from "../storage/DiscoveryStateStore.js";
import { resolve } from 'node:path';
import type { DomainModuleAssemblySnapshot } from '../../agent/runtime/DomainModuleAssembly.js';
import { combineDomainModuleAssemblySnapshots } from '../../agent/runtime/DomainModuleAssembly.js';
import { nativeAutomationStorageAssembly } from './NativeAutomationStorageAssembly.js';

/** The durable Always-On resources owned by one project provider instance. */
export type AlwaysOnProjectStorage = {
  moduleAssembly?: DomainModuleAssemblySnapshot;
  paths: AlwaysOnPaths;
  stateStore: DiscoveryStateStorePort;
  planStore: DiscoveryPlanStorePort;
  cycleStore: WorkCycleStorePort;
  reportStore: DiscoveryReportStorePort;
  eventStore: AlwaysOnEventStorePort;
};

/**
 * The state operations owned by the Always-On runtime.
 *
 * Keep this as a structural Definition rather than exposing
 * `DiscoveryStateStore`: the native class has private path state, which
 * would otherwise prevent a non-filesystem provider from implementing it.
 */
export type DiscoveryStateStorePort = Pick<
  DiscoveryStateStore,
  | "read"
  | "markFireStarted"
  | "markFireCompleted"
  | "setActiveWorkCycleId"
  | "setDormant"
  | "clearDormant"
>;

/** Durable discovery-plan operations used by runtime and plan-tool consumers. */
export type DiscoveryPlanStorePort = Pick<
  DiscoveryPlanStore,
  | "readIndex"
  | "writePlanMarkdown"
  | "readPlanMarkdown"
  | "upsert"
  | "updateStatus"
  | "getRecord"
>;

/** Durable work-cycle operations used by scheduler, runtime, and workspace flow. */
export type WorkCycleStorePort = Pick<
  WorkCycleStore,
  "getRecord" | "create" | "addPlan" | "updateStatus"
> & Partial<Pick<WorkCycleStore, "migrateFromLegacy">>;

/** Durable report operations used by turn projection and report-tool consumers. */
export type DiscoveryReportStorePort = Pick<
  DiscoveryReportStore,
  "writeReport" | "appendRunEvent" | "appendHistory"
>;

/** Append-only phase-event operation used by the Always-On runtime. */
export type AlwaysOnEventStorePort = Pick<AlwaysOnEventStore, "appendEvent">;

export type AlwaysOnProjectStorageProviderInput = {
  pilotHome: string;
  projectKey: string;
};

/**
 * Durable Always-On storage Definition.
 *
 * Runtime scheduling, active run contexts, workspace handles, and Gateway
 * control remain consumers of these resources. The provider only chooses the
 * project record store family and its canonical path layout.
 */
export type AlwaysOnProjectStorageProvider = {
  getModuleAssemblySnapshot?(): DomainModuleAssemblySnapshot;
  create(input: AlwaysOnProjectStorageProviderInput): AlwaysOnProjectStorage;
};

/** Native filesystem composition for one project Always-On state family. */
export function createNativeAlwaysOnProjectStorageProvider(): AlwaysOnProjectStorageProvider {
  let assembly: DomainModuleAssemblySnapshot;
  const provider: AlwaysOnProjectStorageProvider = {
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
      ] as const;
      const resources = definitions.map(([moduleId, value, methods, entity]) => nativeAutomationStorageAssembly({
        moduleId, value, methods, projectKey: resolve(input.projectKey), dependencies: assembly,
        state: [{ entity, field: 'native project records', kind: 'authority', source: paths.projectDir,
          revision: 'original persisted run/cycle/plan/event identity', persistenceOwner: moduleId }],
        lifecycle: { activate: 'Construct native store without opening persistent handles', ready: 'Original read/write validates selected records',
          stopAccepting: 'AlwaysOnRuntime original admission guard', drain: 'Runtime awaits original operations',
          dispose: 'Filesystem operations and SQLite write locks close in original finally; no long-lived store handle',
          rollback: 'Original operation cleanup; scheduler/workspace/residual discovery locks remain Runtime-owned' } }));
      return { ...storage, moduleAssembly: combineDomainModuleAssemblySnapshots(resources) };
    },
  };
  assembly = nativeAutomationStorageAssembly({ moduleId: 'AlwaysOnProjectStorageProvider', value: provider, methods: ['create'], state: [],
    lifecycle: { activate: 'Select native five-store factory', ready: 'Original stores selected for exact project',
      stopAccepting: 'Runtime admission guard', drain: 'Original Runtime owns admitted operations',
      dispose: 'Factory owns no persistent handles', rollback: 'Native creation refusal propagates to original owner' } });
  return provider;
}
