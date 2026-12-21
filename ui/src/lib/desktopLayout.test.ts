// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  vi.resetModules();
});

it('migrates only missing, valid device keys and never rewrites origin data at startup', async () => {
  const { initializeDesktopLayout, readLayoutItem } = await import('./desktopLayout');
  const setLayout = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('pilotdeckDesktop', { getLayout: async () => ({ 'sidebar-v2-width': '248' }), setLayout });
  localStorage.setItem('sidebar-v2-width', '220');
  localStorage.setItem('sidebar-v2-projects-conversations-split', '0.63');
  localStorage.setItem('pilotdeck-settings', '{"projectSortOrder":"name","other":1}');
  localStorage.setItem('codeEditorWordWrap', 'true');
  localStorage.setItem('codeEditorFontSize', '999');
  localStorage.setItem('auth', 'ignored');
  const before = { ...localStorage };
  await initializeDesktopLayout();
  expect(readLayoutItem('sidebar-v2-width')).toBe('248');
  expect(setLayout).toHaveBeenCalledExactlyOnceWith({
    'sidebar-v2-projects-conversations-split-v2': '0.63',
    projectSortOrder: 'name',
    codeEditorWordWrap: 'true',
  });
  expect({ ...localStorage }).toEqual(before);
});

it('restores edits at a new origin and leaves an untouched default split unset', async () => {
  const { initializeDesktopLayout, readLayoutItem, saveLayoutItem } = await import('./desktopLayout');
  const disk = {};
  const setLayout = vi.fn(async patch => { Object.assign(disk, patch); });
  vi.stubGlobal('pilotdeckDesktop', { getLayout: async () => disk, setLayout });
  localStorage.setItem('sidebar-v2-projects-conversations-split', '0.5');
  await initializeDesktopLayout();
  expect(setLayout).not.toHaveBeenCalled();
  await saveLayoutItem('pilotdeck:files-panel-order', 'assistant-first');
  await saveLayoutItem('pilotdeck:dashboard-panel-width', '560');
  await saveLayoutItem('codeEditorFontSize', '16');
  localStorage.clear();
  await initializeDesktopLayout();
  expect(readLayoutItem('pilotdeck:files-panel-order')).toBe('assistant-first');
  expect(readLayoutItem('pilotdeck:dashboard-panel-width')).toBe('560');
  expect(readLayoutItem('codeEditorFontSize')).toBe('16');
  expect(setLayout).toHaveBeenCalledTimes(3);
});

it('continues to use browser storage without a desktop bridge', async () => {
  const { initializeDesktopLayout, readLayoutItem, saveLayoutItem } = await import('./desktopLayout');
  await initializeDesktopLayout();
  await saveLayoutItem('sidebar-v2-width', '248');
  expect(localStorage.getItem('sidebar-v2-width')).toBe('248');
  localStorage.setItem('sidebar-v2-width', '290');
  expect(readLayoutItem('sidebar-v2-width')).toBe('290');
});

it('preserves the last committed values when a device write fails and can retry', async () => {
  const { initializeDesktopLayout, saveLayoutItem, readLayoutItem } = await import('./desktopLayout');
  const setLayout = vi.fn().mockRejectedValueOnce(new Error('write failed')).mockResolvedValue(undefined);
  vi.stubGlobal('pilotdeckDesktop', { getLayout: async () => ({ codeEditorFontSize: '16' }), setLayout });
  localStorage.setItem('codeEditorFontSize', '14');
  await initializeDesktopLayout();
  await expect(saveLayoutItem('codeEditorFontSize', '18')).rejects.toThrow('write failed');
  expect(readLayoutItem('codeEditorFontSize')).toBe('16');
  expect(localStorage.getItem('codeEditorFontSize')).toBe('14');
  await saveLayoutItem('codeEditorFontSize', '18');
  expect(setLayout).toHaveBeenCalledTimes(2);
  expect(readLayoutItem('codeEditorFontSize')).toBe('18');
  expect(localStorage.getItem('codeEditorFontSize')).toBe('18');
});
