import { logUiCatch } from "../lib/catchLog";
import { useEffect, useMemo, useState } from 'react';
import { assembleFrontend, resolveFrontendChoices } from './assemble';
import { generatedFrontendModules, generatedFrontendProfile, generatedProjectBindingFrontendModules } from './generated/frontend-modules';
import { slots, type Assembly, type Binding, type CompositionProfile, type Slot } from './contracts';
import { registerPermissionPanels } from '../components/chat/tools/configs/permissionPanelRegistry';
import { authenticatedFetch } from '../utils/api';
import type { ModuleAssemblyRecord } from '../../../src/composition/moduleAssembly';

let activeAssembly: Assembly | null = null;

export function getActiveAssembly(): Assembly | null {
  return activeAssembly;
}

export function setActiveAssembly(next: Assembly | null): void {
  activeAssembly = next;
}

/** Activate registry-backed contributions and return their deterministic cleanup. */
export function activateAssembly(assembly: Assembly, runtime?: RuntimeCapabilities | null): () => Promise<void> {
  frontendAssemblyRecords(assembly);
  const runtimeUnavailable = runtime !== null && runtime !== undefined
    && (runtime.gatewayState !== 'ready' || (runtime.unavailableSlots?.length ?? 0) > 0);
  const registeredAssembly = runtimeUnavailable
    ? {
      ...assembly,
      chatExtensions: assembly.chatExtensions.filter((extension) => !extension.requiresRuntime),
      permissionPanels: assembly.permissionPanels.filter((panel) => !panel.requiresRuntime),
    }
    : assembly;
  setActiveAssembly(registeredAssembly);
  let disposed = false;
  let disposal: Promise<void> | undefined;
  const pending: Promise<void>[] = [];
  const initialized: typeof assembly.selections = [];
  const cleanups: Array<() => void | Promise<void>> = [];
  cleanups.push(registerPermissionPanels(registeredAssembly.permissionPanels.map((panel) => ({
    toolNames: panel.toolNames,
    component: panel.component as any,
  }))));
  const stop = (): Promise<void> => {
    if (disposal) return disposal;
    disposed = true;
    if (getActiveAssembly() === registeredAssembly) setActiveAssembly(null);
    const unregister = cleanups.shift();
    let unregistered: Promise<void>;
    try { unregistered = Promise.resolve(unregister?.()); }
    catch (error) { unregistered = Promise.reject(error); }
    disposal = (async () => {
      const failures = (await Promise.allSettled([...pending, unregistered]))
        .flatMap(result => result.status === 'rejected' ? [result.reason] : []);
      for (const cleanup of [...cleanups].reverse()) {
        try { await cleanup(); } catch (error) { failures.push(error); }
      }
      for (const selection of [...initialized].reverse()) {
        try { await selection.frontend.lifecycle?.dispose?.(); } catch (error) { failures.push(error); }
      }
      if (failures.length) throw new AggregateError(failures, 'Frontend assembly cleanup failed.');
    })();
    return disposal;
  };
  try {
    for (const selection of [...assembly.selections, ...(assembly.businessSelections ?? [])]) {
      initialized.push(selection as typeof assembly.selections[number]);
      const result = selection.frontend.lifecycle?.init?.({ assembly });
      if (result && typeof (result as Promise<unknown>).then === 'function') {
        const task = Promise.resolve(result).then(cleanup => { if (typeof cleanup === 'function') cleanups.push(cleanup); });
        pending.push(task);
        void task.catch(cause => {
          logUiCatch('composition.lifecycle.init', cause);
          if (!disposed) void stop().catch(error => logUiCatch('composition.lifecycle.rollback', error));
        });
      } else if (typeof result === 'function') cleanups.push(result);
    }
  } catch (cause) {
    void stop().catch(error => logUiCatch('composition.lifecycle.rollback', error));
    throw cause;
  }
  return stop;
}

/** Browser-local equivalent records, checked before publishing any contributions. */
export function frontendAssemblyRecords(assembly: Assembly): readonly ModuleAssemblyRecord[] {
  const selections = [...assembly.selections, ...(assembly.businessSelections ?? [])];
  const ids = new Set<string>();
  for (const { frontend } of selections) {
    if (!frontend.id?.trim() || !frontend.contract?.trim() || ids.has(frontend.id)) throw new Error('Invalid frontend assembly identity.');
    ids.add(frontend.id);
    if (frontend.frontendApiVersion && frontend.frontendApiVersion !== 'frontend-module/v1') throw new Error('Unsupported frontend module API.');
    for (const slot of frontend.requires ?? []) if (!assembly.selections.some(selection => selection.slot === slot)) throw new Error(`Missing frontend dependency: ${slot}`);
    for (const method of ['init', 'dispose'] as const) if (frontend.lifecycle?.[method] !== undefined && typeof frontend.lifecycle[method] !== 'function') throw new Error(`Invalid frontend lifecycle ${method}.`);
  }
  return selections.map(({ frontend }) => ({
    moduleId: frontend.id, instanceId: frontend.id, contract: 'FrontendModule', contractVersion: '1',
    implementationId: frontend.id, owner: 'activateAssembly', scope: { kind: 'process', id: 'browser-assembly' }, instancePolicy: 'single',
    provides: [{ port: 'frontend-module', version: '1', methods: ['init', 'dispose'].filter(method => typeof frontend.lifecycle?.[method as 'init' | 'dispose'] === 'function'), capabilities: frontend.requiresCapabilities ?? [] }],
    requires: (frontend.requires ?? []).map(slot => ({ providerId: assembly.selections.find(selection => selection.slot === slot)!.frontend.id, port: 'frontend-module', version: '1', methods: [] })),
    requiredCapabilities: [], optionalCapabilities: [], safetyCapabilities: [], alternatives: [],
    state: [{ entity: 'frontend.assembly', field: 'contributions', kind: 'projection', source: 'Selected frontend catalog', revision: 'Exact assembly object identity', persistenceOwner: 'none; browser process only' }],
    lifecycle: { activate: 'Validate before publishing contributions.', ready: 'Await optional lifecycle init.', stopAccepting: 'Synchronously unregister this exact generation.',
      drain: 'Await admitted init and returned cleanup.', dispose: 'Await cleanup and reverse lifecycle dispose once.', rollback: 'Initialization failure removes contributions and drains acquired resources.' },
    observation: { tracking: 'incomplete', producer: 'activateAssembly', entities: ['frontend.assembly'], queryScope: 'Browser local only.',
      gaps: 'Browser has no authenticated host entity sink; this is an explicit local projection, not persisted host history.' },
  }));
}

export type RuntimeModule = {
  enabled: boolean;
  hostAdapter?: 'pilotdeck' | 'staffdeck';
  provider?: string;
  implementationId?: string;
  frontendModule?: string;
  contract?: string;
  transport?: string;
  methods?: string[];
};

export type RuntimeCapabilities = {
  projectBindings?: boolean;
  modules: Partial<Record<Slot, RuntimeModule>>;
  gatewayCapabilities: string[];
  gatewayState?: 'ready' | 'unavailable';
  unavailableSlots?: Slot[];
};

/**
 * The server is authoritative at runtime. A static build can only describe
 * what it was assembled for, so the shell must check the live projection
 * before exposing module-owned controls.
 */
export async function readRuntimeCapabilities(
  fetchImpl: typeof fetch = authenticatedFetch,
  endpoint = '/api/modules/runtime',
): Promise<RuntimeCapabilities> {
  const response = await fetchImpl(endpoint, { headers: { accept: 'application/json' } });
  const body = await response.json().catch((__pilotdeckCaught) =>{ logUiCatch("ui.ui/src/composition/runtime.ts:79", __pilotdeckCaught); return  undefined; });
  if (!response.ok || !isRecord(body)) {
    throw new Error(`Runtime module capabilities are unavailable (HTTP ${response.status}).`);
  }
  const modules = isRecord(body.modules) ? body.modules : {};
  return {
    projectBindings: body.projectBindings === true,
    modules: modules as Partial<Record<Slot, RuntimeModule>>,
    gatewayCapabilities: Array.isArray(body.gatewayCapabilities)
      ? body.gatewayCapabilities.filter((item): item is string => typeof item === 'string')
      : [],
    gatewayState: body.runtime?.gatewayState === 'ready' ? 'ready' : 'unavailable',
    unavailableSlots: Array.isArray(body.runtime?.unavailableSlots)
      ? body.runtime.unavailableSlots.filter((item: unknown): item is Slot => slots.includes(item as Slot))
      : [],
  };
}

export function validateRuntimeCapabilities(assembly: Assembly, runtime: RuntimeCapabilities): string[] {
  const errors: string[] = [];
  const expectedBindings = assembly.bindings ?? Object.fromEntries(assembly.selections.map((selection) => [selection.slot, selection.binding]));
  for (const slot of slots) {
    const expected = expectedBindings[slot];
    if (!expected) continue;
    const actual = runtime.modules[slot];
    if (!actual || actual.enabled !== expected.enabled) {
      errors.push(`Runtime module state differs for ${slot}.`);
      continue;
    }
    if (!expected.enabled) continue;
    const selection = assembly.selections.find((candidate) => candidate.slot === slot);
    const backendOnlySop = slot === 'sop' && expected.contract === 'sop.lifecycle/v4';
    if (!selection && !backendOnlySop) {
      errors.push(`Frontend assembly is missing enabled slot ${slot}.`);
      continue;
    }
    if (expected.provider && actual.provider !== expected.provider) {
      errors.push(`Runtime provider differs for ${slot}.`);
    }
    for (const field of ['implementationId', 'frontendModule', 'contract', 'transport', 'hostAdapter'] as const) {
      const expectedValue = expected[field];
      const canonical = (value: unknown) => slot === 'knowledge' && field === 'frontendModule' && value === 'staffdeck.knowledge' ? 'knowledge-core' : value;
      if (expectedValue !== undefined && canonical(actual[field]) !== canonical(expectedValue)) {
        errors.push(`Runtime ${field} differs for ${slot}.`);
      }
    }
    for (const capability of selection?.frontend.requiresCapabilities ?? []) {
      if (expected.provider !== 'pilotdeck' && !actual.methods?.includes(capability)) {
        errors.push(`${selection!.frontend.id} requires runtime capability ${capability}.`);
      }
    }
  }
  return errors;
}

export function assertRuntimeCapabilities(assembly: Assembly, runtime: RuntimeCapabilities): void {
  const errors = validateRuntimeCapabilities(assembly, runtime);
  if (errors.length > 0) throw new Error(`Frontend/runtime composition mismatch: ${errors.join(' ')}`);
}

function isRecord(value: unknown): value is Record<string, any> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function bindingFingerprint(binding: Binding): string {
  return [binding.provider, binding.implementationId, binding.contract, binding.transport].filter(Boolean).join(':');
}

export type ModuleCompositionState = {
  assembly: Assembly | null;
  profile: CompositionProfile;
  loading: boolean;
  error: string | null;
  runtime: RuntimeCapabilities | null;
  runtimeWarning: string | null;
};

const staticProfile: CompositionProfile = generatedFrontendProfile as unknown as CompositionProfile;

export function assembleProfile(profile: CompositionProfile, projectBindings = false): Assembly {
  // Project bindings are selected by the live server after the static profile
  // was built. Keep their public adapters available for that explicit mode;
  // ordinary builds still use only the generated catalog.
  const catalog = projectBindings
    ? [...generatedFrontendModules, ...generatedProjectBindingFrontendModules]
      .filter((value, index, rows) => rows.findIndex(row => row.id === value.id) === index)
    : generatedFrontendModules;
  return assembleFrontend(profile, catalog, resolveFrontendChoices(profile, catalog));
}

export function resolveModuleCompositionState(
  profile: CompositionProfile,
  runtime: RuntimeCapabilities | null,
  error: string | null,
): ModuleCompositionState {
  try {
    if (runtime?.projectBindings) profile = { ...profile, modules: { ...profile.modules,
      sop: runtime.modules.sop as Binding, knowledge: runtime.modules.knowledge as Binding } };
    const assembly = assembleProfile(profile, runtime?.projectBindings);
    // Static imports are not an authorization to activate a module. Keep
    // every module-owned contribution dormant until the server projection
    // has confirmed that this exact assembly is available.
    if (error) return { assembly: null, profile, loading: false, error, runtime, runtimeWarning: null };
    if (!runtime) return { assembly: null, profile, loading: true, error: null, runtime, runtimeWarning: null };
    assertRuntimeCapabilities(assembly, runtime);
    return {
      assembly,
      profile,
      loading: false,
      error: null,
      runtime,
      runtimeWarning: (runtime.unavailableSlots?.length ?? 0) > 0
        ? `Runtime reload required for: ${(runtime.unavailableSlots ?? []).join(', ')}. Workflow chat actions are disabled until restart.`
        : runtime.gatewayState !== 'ready'
          ? 'Chat runtime is unavailable. Management pages remain available; workflow chat actions are disabled.'
          : null,
    };
  } catch (cause) {
      logUiCatch("ui.ui/src/composition/runtime.ts:184", cause);
    return { assembly: null, profile, loading: false, error: cause instanceof Error ? cause.message : String(cause), runtime, runtimeWarning: null };
  }
}

/** Production shell hook: static imports are build-time selected; live bindings are runtime-authoritative. */
export function useModuleComposition(): ModuleCompositionState {
  const [runtime, setRuntime] = useState<RuntimeCapabilities | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void readRuntimeCapabilities()
      .then((next) => { if (!cancelled) { setRuntime(next); setError(null); } })
      .catch((cause) => { logUiCatch("ui/src/composition/runtime.ts:198", cause);  if (!cancelled) setError(cause instanceof Error ? cause.message : String(cause)); });
    const refresh = () => {
      cancelled = true;
      setRuntime(null);
      setError(null);
      setRefreshKey((current) => current + 1);
    };
    window.addEventListener('pilotdeck:module-runtime-changed', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('pilotdeck:module-runtime-changed', refresh);
    };
  }, [refreshKey]);

  const state = useMemo(
    () => resolveModuleCompositionState(staticProfile, runtime, error),
    [runtime, error],
  );

  useEffect(() => {
    if (!state.assembly || state.error) {
      setActiveAssembly(null);
      return;
    }
    const stop = activateAssembly(state.assembly, state.runtime);
    return () => { void stop().catch(cause => logUiCatch('composition.lifecycle.dispose', cause)); };
  }, [state.assembly, state.error, state.runtime]);

  return state;
}
