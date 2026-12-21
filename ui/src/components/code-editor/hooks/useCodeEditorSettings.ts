import { readLayoutItem, saveLayoutItem } from '../../../lib/desktopLayout';
import { useSyncExternalStore } from 'react';

const keys = {
  wordWrap: 'codeEditorWordWrap',
  showMinimap: 'codeEditorShowMinimap',
  lineNumbers: 'codeEditorLineNumbers',
  fontSize: 'codeEditorFontSize',
} as const;

const changed = 'codeEditorSettingsChanged';
export const editorFontSizes = ['10', '11', '12', '13', '14', '15', '16', '18', '20'];
const defaults = { wordWrap: false, showMinimap: true, lineNumbers: true, fontSize: '14' };
type Settings = typeof defaults;

function subscribe(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || Object.values(keys).some(key => key === event.key)) update();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(changed, update);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(changed, update);
  };
}

function read(key: keyof Settings) {
  try {
    return readLayoutItem(keys[key]);
  } catch {
    return null;
  }
}

function useFlag(key: Exclude<keyof Settings, 'fontSize'>) {
  return useSyncExternalStore(subscribe, () => {
    const value = read(key);
    return value === 'true' || (value !== 'false' && defaults[key]);
  }, () => defaults[key]);
}

// Both the General page and the lazy editor read the same preferences.
// Mounting a reader or receiving another window's change must never write.
export function useCodeEditorSettings() {
  const fontSize = useSyncExternalStore(subscribe, () => {
    const value = read('fontSize');
    return value && editorFontSizes.includes(value) ? value : defaults.fontSize;
  }, () => defaults.fontSize);
  return {
    wordWrap: useFlag('wordWrap'),
    showMinimap: useFlag('showMinimap'),
    lineNumbers: useFlag('lineNumbers'),
    fontSize,
  };
}

export async function saveCodeEditorSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  try {
    await saveLayoutItem(keys[key], String(value));
    window.dispatchEvent(new Event(changed));
    return true;
  } catch {
    return false;
  }
}
