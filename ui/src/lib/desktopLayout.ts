import { layoutFields, normalizeLayout } from '../../../apps/desktop/src/layoutPreferences';

let desktop: Record<string, string> | undefined;

function legacyItem(key: string) {
  try {
    if (key === 'projectSortOrder') {
      return JSON.parse(localStorage.getItem('pilotdeck-settings') ?? '{}')?.projectSortOrder;
    }
    const value = localStorage.getItem(key);
    if (key === 'sidebar-v2-projects-conversations-split-v2' && value === null) {
      const legacy = localStorage.getItem('sidebar-v2-projects-conversations-split');
      return Number(legacy) === 0.5 ? null : legacy;
    }
    return value;
  } catch {
    return null;
  }
}

export async function initializeDesktopLayout() {
  const bridge = window.pilotdeckDesktop;
  if (!bridge?.getLayout || !bridge.setLayout) return;
  try {
    const stored = normalizeLayout(await bridge.getLayout());
    desktop = stored;
    const missing = Object.keys(layoutFields).filter(key => !(key in stored));
    const migrated = normalizeLayout(Object.fromEntries(missing.map(key => [key, legacyItem(key)])));
    if (Object.keys(migrated).length) {
      Object.assign(desktop, migrated);
      await bridge.setLayout(migrated);
    }
  } catch (error) {
    console.warn('Could not initialize desktop layout', error);
  }
}

export function readLayoutItem(key: string): string | null {
  return desktop?.[key] ?? legacyItem(key) ?? null;
}

export function saveLayoutItem(key: string, value: string) {
  if (desktop && desktop[key] !== value && layoutFields[key]?.(value)) {
    desktop[key] = value;
    void window.pilotdeckDesktop?.setLayout?.({ [key]: value }).catch(error => {
      console.warn('Could not save desktop layout', error);
    });
  }
  // Keep web and older desktop clients working. Project sorting shares its
  // legacy JSON key with unrelated settings, merged by useProjectSortOrder.
  if (key !== 'projectSortOrder') localStorage.setItem(key, value);
}
