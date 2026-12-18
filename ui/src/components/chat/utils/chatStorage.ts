import type { PilotDeckSettings } from '../types/types';
import { authenticatedFetch } from '../../../utils/api.js';

export const PILOTDECK_SETTINGS_KEY = 'pilotdeck-settings';
const DRAFT_PREFIX = 'draft_input_';

export const getDraftInputStorageKey = (
  projectName: string,
  sessionId?: string | null,
): string => `${DRAFT_PREFIX}${projectName}:${sessionId || 'new'}`;

// Drafts and their :queue-attempt receipts are user data. Keep the last
// durable copy intact and prefer newer tab-local edits until saved or sent.
const inMemoryDrafts = new Map<string, string>();

function clearDraftFallback(key: string) {
  if (!key.startsWith(DRAFT_PREFIX)) return;
  inMemoryDrafts.delete(key);
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Session storage can be disabled independently of local storage.
  }
}

export const safeLocalStorage = {
  setItem: (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      if (!key.startsWith(DRAFT_PREFIX)) {
        console.error('localStorage error:', error);
        return;
      }
      try {
        sessionStorage.setItem(key, value);
        inMemoryDrafts.delete(key);
      } catch {
        inMemoryDrafts.set(key, value);
      }
      return;
    }
    clearDraftFallback(key);
  },
  getItem: (key: string): string | null => {
    if (key.startsWith(DRAFT_PREFIX)) {
      const pending = inMemoryDrafts.get(key);
      if (pending !== undefined) return pending;
      try {
        const saved = sessionStorage.getItem(key);
        if (saved !== null) return saved;
      } catch {
        // A missing tab-local store must not hide the durable draft.
      }
    }
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.error('localStorage getItem error:', error);
      return null;
    }
  },
  removeItem: (key: string) => {
    try {
      localStorage.removeItem(key);
    } catch (error) {
      console.error('localStorage removeItem error:', error);
    }
    clearDraftFallback(key);
  },
};

// When localStorage has no cached permission settings, fall back to the
// conservative default (false). The authoritative value lives on disk
// (~/.pilotdeck/permissions.json) and is synced to localStorage when the
// Settings page loads or after a save round-trip. This avoids the old
// problem where a browser cache clear silently re-enabled bypass mode.

export function getPilotDeckSettings(): PilotDeckSettings {
  const raw = safeLocalStorage.getItem(PILOTDECK_SETTINGS_KEY);
  if (!raw) {
    return {
      allowedTools: [],
      askTools: [],
      reviewTools: [],
      disallowedTools: [],
      skipPermissions: false,
      projectSortOrder: 'date',
    };
  }

  try {
    const parsed = JSON.parse(raw);
    return {
      ...parsed,
      allowedTools: Array.isArray(parsed.allowedTools) ? parsed.allowedTools : [],
      reviewTools: Array.isArray(parsed.reviewTools) ? parsed.reviewTools : [],
      askTools: Array.isArray(parsed.askTools) ? parsed.askTools : [],
      disallowedTools: Array.isArray(parsed.disallowedTools) ? parsed.disallowedTools : [],
      skipPermissions:
        typeof parsed.skipPermissions === 'boolean'
          ? parsed.skipPermissions
          : false,
      projectSortOrder: parsed.projectSortOrder || 'date',
    };
  } catch {
    return {
      allowedTools: [],
      askTools: [],
      reviewTools: [],
      disallowedTools: [],
      skipPermissions: false,
      projectSortOrder: 'date',
    };
  }
}

export async function fetchPilotDeckPermissionSettings(): Promise<PilotDeckSettings> {
  const response = await authenticatedFetch('/api/settings/permissions');
  if (!response.ok) {
    throw new Error(`Failed to fetch permission settings: HTTP ${response.status}`);
  }
  const data = await response.json();
  return mergePermissionSettings(data.success === false ? null : data.permissions);
}

export async function savePilotDeckPermissionSettings(
  updates: Partial<PilotDeckSettings>,
): Promise<PilotDeckSettings> {
  const response = await authenticatedFetch('/api/settings/permissions', {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
  if (!response.ok) {
    throw new Error(`Failed to save permission settings: HTTP ${response.status}`);
  }
  const data = await response.json();
  const next = mergePermissionSettings(data.success === false ? null : data.permissions);
  safeLocalStorage.setItem(PILOTDECK_SETTINGS_KEY, JSON.stringify({
    ...getPilotDeckSettings(),
    ...next,
  }));
  window.dispatchEvent(new Event('pilotdeck-settings-changed'));
  return next;
}

// Each successful response contains the complete rule lists. Merging them
// with this browser's previous lists would restore deleted or moved rules.
function mergePermissionSettings(value: unknown): PilotDeckSettings {
  const current = getPilotDeckSettings();
  const parsed = value as Partial<PilotDeckSettings> | null;
  const validRules = (rules: unknown): rules is string[] =>
    Array.isArray(rules) && rules.every(item => typeof item === 'string');
  if (!parsed || !validRules(parsed.allowedTools) || !validRules(parsed.disallowedTools)
    || (parsed.reviewTools !== undefined && !validRules(parsed.reviewTools))
    || (parsed.askTools !== undefined && !validRules(parsed.askTools)) || typeof parsed.skipPermissions !== 'boolean') {
    throw new Error('Invalid permission settings response.');
  }
  return {
    ...current,
    projectRules: parsed.projectRules ?? {},
    allowedTools: parsed.allowedTools,
    askTools: parsed.askTools ?? [],
    reviewTools: parsed.reviewTools ?? [],
    disallowedTools: parsed.disallowedTools,
    mode: parsed.mode === 'autoReview' ? 'autoReview' : parsed.skipPermissions ? 'bypassPermissions' : 'default',
    skipPermissions: parsed.skipPermissions,
    lastUpdated: parsed.lastUpdated,
  };
}
