import { useMemo, useSyncExternalStore } from 'react';

type UiPreferences = {
  autoExpandTools: boolean;
  showThinking: boolean;
  inlineThinking: boolean;
  autoScrollToBottom: boolean;
  sendByCtrlEnter: boolean;
  sidebarVisible: boolean;
};

type UiPreferenceKey = keyof UiPreferences;

type SetPreferenceAction = {
  type: 'set';
  key: UiPreferenceKey;
  value: unknown;
};

type SetManyPreferencesAction = {
  type: 'set_many';
  value?: Partial<Record<UiPreferenceKey, unknown>>;
};

type ResetPreferencesAction = {
  type: 'reset';
  value?: Partial<UiPreferences>;
};

type UiPreferencesAction =
  | SetPreferenceAction
  | SetManyPreferencesAction
  | ResetPreferencesAction;

const DEFAULTS: UiPreferences = {
  autoExpandTools: false,
  showThinking: true,
  inlineThinking: false,
  autoScrollToBottom: true,
  sendByCtrlEnter: false,
  sidebarVisible: true,
};

const PREFERENCE_KEYS = Object.keys(DEFAULTS) as UiPreferenceKey[];
const VALID_KEYS = new Set<UiPreferenceKey>(PREFERENCE_KEYS); // prevents unknown keys from being written
const SYNC_EVENT = 'ui-preferences:sync';

type SyncEventDetail = {
  storageKey: string;
  sourceId: string;
  persisted?: boolean;
  value: Partial<Record<UiPreferenceKey, unknown>>;
};

const parseBoolean = (value: unknown, fallback: boolean): boolean => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    if (value === 'true') return true;
    if (value === 'false') return false;
  }

  return fallback;
};

const readLegacyPreference = (key: UiPreferenceKey, fallback: boolean): boolean => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;

    // Supports values written by both JSON.stringify and plain strings.
    const parsed = JSON.parse(raw);
    return parseBoolean(parsed, fallback);
  } catch {
    return fallback;
  }
};

const readPreferences = (storageKey: string, fallback?: UiPreferences): UiPreferences => {
  if (typeof window === 'undefined') {
    return DEFAULTS;
  }

  try {
    const raw = localStorage.getItem(storageKey);

    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const parsedRecord = parsed as Record<string, unknown>;

        return PREFERENCE_KEYS.reduce((acc, key) => {
          acc[key] = parseBoolean(parsedRecord[key], DEFAULTS[key]);
          return acc;
        }, { ...DEFAULTS });
      }
    }
  } catch {
    // Fall back to legacy keys when unified key is missing or invalid.
  }

  if (fallback) return fallback;
  return PREFERENCE_KEYS.reduce((acc, key) => {
    acc[key] = readLegacyPreference(key, DEFAULTS[key]);
    return acc;
  }, { ...DEFAULTS });
};

function reducer(state: UiPreferences, action: UiPreferencesAction): UiPreferences {
  switch (action.type) {
    case 'set': {
      const { key, value } = action;
      if (!VALID_KEYS.has(key)) {
        return state;
      }

      const nextValue = parseBoolean(value, state[key]);
      if (state[key] === nextValue) {
        return state;
      }

      return { ...state, [key]: nextValue };
    }
    case 'set_many': {
      const updates = action.value || {};
      let changed = false;
      const nextState = { ...state };

      for (const key of PREFERENCE_KEYS) {
        if (!(key in updates)) continue;

        const value = updates[key];
        const nextValue = parseBoolean(value, state[key]);
        if (nextState[key] !== nextValue) {
          nextState[key] = nextValue;
          changed = true;
        }
      }

      return changed ? nextState : state;
    }
    case 'reset':
      return { ...DEFAULTS, ...(action.value || {}) };
    default:
      return state;
  }
}

function createPreferenceSource(storageKey: string) {
  let snapshot = readPreferences(storageKey);
  let memoryOnly = false;
  const sourceId = `ui-preferences-${Math.random().toString(36).slice(2)}`;

  const subscribe = (notify: () => void) => {
    const apply = (value: SyncEventDetail['value']) => {
      const next = reducer(snapshot, { type: 'set_many', value });
      if (next === snapshot) return;
      snapshot = next;
      notify();
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key !== null && event.key !== storageKey) return;
      // Other windows can issue another write before this event is delivered.
      // Read the current value and never echo a storage event back to disk.
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      memoryOnly = false;
      apply(readPreferences(storageKey, event.newValue === null ? undefined : snapshot));
    };
    const handleSyncEvent = (event: Event) => {
      const detail = (event as CustomEvent<SyncEventDetail>).detail;
      if (detail?.storageKey === storageKey && detail.value && typeof detail.value === 'object') {
        memoryOnly = detail.persisted === false;
        apply(detail.value);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener(SYNC_EVENT, handleSyncEvent);
    // Cover changes between render and subscription without publishing on mount.
    if (!memoryOnly) apply(readPreferences(storageKey));
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener(SYNC_EVENT, handleSyncEvent);
    };
  };

  const dispatch = (action: UiPreferencesAction) => {
    if (typeof window === 'undefined') return;
    // Merge an edit with writes that may still be queued as storage events.
    const current = memoryOnly ? snapshot : readPreferences(storageKey, snapshot);
    const next = reducer(current, action);
    if (next === current && PREFERENCE_KEYS.every(key => snapshot[key] === current[key])) return;
    let persisted = true;
    try {
      if (next !== current) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Reading may still succeed after a quota error. Do not let a later edit
      // restore the stale persisted value over the in-memory preferences.
      persisted = false;
    }
    // Includes the initiating view, so consecutive actions in a single event
    // always reduce against the latest value, even before React renders again.
    window.dispatchEvent(new CustomEvent<SyncEventDetail>(SYNC_EVENT, {
      detail: { storageKey, sourceId, value: next, persisted },
    }));
  };
  return { subscribe, getSnapshot: () => snapshot, dispatch };
}

export function useUiPreferences(storageKey = 'uiPreferences') {
  const source = useMemo(() => createPreferenceSource(storageKey), [storageKey]);
  const state = useSyncExternalStore(source.subscribe, source.getSnapshot, source.getSnapshot);
  const { dispatch } = source;

  const setPreference = (key: UiPreferenceKey, value: unknown) => {
    dispatch({ type: 'set', key, value });
  };

  const setPreferences = (value: Partial<Record<UiPreferenceKey, unknown>>) => {
    dispatch({ type: 'set_many', value });
  };

  const resetPreferences = (value?: Partial<UiPreferences>) => {
    dispatch({ type: 'reset', value });
  };

  return {
    preferences: state,
    setPreference,
    setPreferences,
    resetPreferences,
    dispatch,
  };
}
