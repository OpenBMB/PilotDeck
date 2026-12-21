import i18n from 'i18next';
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

function writeLocal(key: string, value: string) {
  if (key !== 'projectSortOrder') {
    localStorage.setItem(key, value);
    return;
  }
  const settings: unknown = JSON.parse(localStorage.getItem('pilotdeck-settings') ?? '{}');
  const previous = settings && typeof settings === 'object' && !Array.isArray(settings) ? settings : {};
  localStorage.setItem('pilotdeck-settings', JSON.stringify({
    ...previous, projectSortOrder: value, lastUpdated: new Date().toISOString(),
  }));
}

export async function saveLayoutItem(key: string, value: string) {
  const save = window.pilotdeckDesktop?.setLayout;
  if (!save) {
    writeLocal(key, value);
    return;
  }

  // Only a committed device value survives a change of localhost port.
  if (!layoutFields[key]?.(value)) throw new Error('Invalid layout preference');
  await save({ [key]: value });
  desktop ??= {};
  desktop[key] = value;
  try {
    writeLocal(key, value);
  } catch {
    // A full browser cache cannot invalidate a successful device write.
  }
}

export function savePanelPreference(key: string, value: string) {
  void saveLayoutItem(key, value).catch(() => {
    window.dispatchEvent(new CustomEvent('pilotdeck:toast', {
      detail: { kind: 'error', message: i18n.t('settings:saveStatus.error') },
    }));
  });
}
