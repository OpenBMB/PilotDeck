import { readLayoutItem, saveLayoutItem } from '../lib/desktopLayout';
import { useSyncExternalStore } from 'react';

const key = 'pilotdeck-settings';
const changed = 'pilotdeck-settings-changed';
export type ProjectSortOrder = 'name' | 'date';

function readOrder(): ProjectSortOrder {
  return readLayoutItem('projectSortOrder') === 'name' ? 'name' : 'date';
}

function subscribe(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) update();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changed, update);
  };
}

export function useProjectSortOrder() {
  return useSyncExternalStore(subscribe, readOrder, readOrder);
}

export async function saveProjectSortOrder(projectSortOrder: ProjectSortOrder) {
  try {
    await saveLayoutItem('projectSortOrder', projectSortOrder);
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {
    return false;
  }
}
