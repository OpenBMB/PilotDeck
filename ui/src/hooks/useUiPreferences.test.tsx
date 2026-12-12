import { act, cleanup, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useUiPreferences } from './useUiPreferences';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('reads legacy preferences without writing on mount, then saves a local change only once', () => {
  localStorage.setItem('autoExpandTools', 'true');
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const chat = renderHook(() => useUiPreferences(), { wrapper: StrictMode });
  const settings = renderHook(() => useUiPreferences(), { wrapper: StrictMode });
  expect(chat.result.current.preferences.autoExpandTools).toBe(true);
  expect(write).not.toHaveBeenCalled();
  act(() => settings.result.current.setPreference('autoExpandTools', false));
  expect(chat.result.current.preferences.autoExpandTools).toBe(false);
  expect(write).toHaveBeenCalledTimes(1);
  expect(JSON.parse(localStorage.getItem('uiPreferences')!)).toEqual(settings.result.current.preferences);
});

it('does not overwrite a newer preference when a delayed storage event arrives', () => {
  const { result } = renderHook(() => useUiPreferences());
  const stale = JSON.stringify({ showThinking: false, autoExpandTools: true });
  const current = JSON.stringify({ showThinking: true, autoExpandTools: true });
  localStorage.setItem('uiPreferences', current);
  const write = vi.spyOn(Storage.prototype, 'setItem');
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'uiPreferences', newValue: stale })));
  expect(localStorage.getItem('uiPreferences')).toBe(current);
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'uiPreferences', newValue: current })));
  expect(result.current.preferences).toMatchObject({ showThinking: true, autoExpandTools: true });
  expect(write).not.toHaveBeenCalled();
});

it('reads the requested key without copying preferences from the previous key', () => {
  localStorage.setItem('work', JSON.stringify({ autoExpandTools: true }));
  localStorage.setItem('personal', JSON.stringify({ autoExpandTools: false, sendByCtrlEnter: true }));
  const { result, rerender } = renderHook(key => useUiPreferences(key), { initialProps: 'work' });
  expect(result.current.preferences.autoExpandTools).toBe(true);
  rerender('personal');
  expect(result.current.preferences).toMatchObject({ autoExpandTools: false, sendByCtrlEnter: true });
  act(() => result.current.resetPreferences({ showThinking: false }));
  expect(result.current.preferences).toMatchObject({ autoExpandTools: false, sendByCtrlEnter: false, showThinking: false });
  expect(JSON.parse(localStorage.getItem('work')!).autoExpandTools).toBe(true);
});

it('combines same-turn changes from different views and keeps unrelated keys independent', () => {
  const settings = renderHook(() => useUiPreferences());
  const chat = renderHook(() => useUiPreferences());
  const other = renderHook(() => useUiPreferences('other'));
  act(() => {
    settings.result.current.setPreferences({ autoExpandTools: true, inlineThinking: 'true' });
    chat.result.current.dispatch({ type: 'set', key: 'showThinking', value: false });
  });
  expect(chat.result.current.preferences).toMatchObject({ autoExpandTools: true, inlineThinking: true, showThinking: false });
  expect(settings.result.current.preferences).toEqual(chat.result.current.preferences);
  expect(other.result.current.preferences).toMatchObject({ autoExpandTools: false, inlineThinking: false, showThinking: true });
  expect(JSON.parse(localStorage.getItem('uiPreferences')!)).toEqual(chat.result.current.preferences);
});

it('shares edits with reopened settings during quota errors and persists them together on recovery', () => {
  localStorage.setItem('uiPreferences', JSON.stringify({ showThinking: false }));
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); });
  const settings = renderHook(() => useUiPreferences());
  const chat = renderHook(() => useUiPreferences());
  act(() => settings.result.current.setPreference('sendByCtrlEnter', true));
  settings.unmount();
  const reopened = renderHook(() => useUiPreferences(), { wrapper: StrictMode });
  expect(reopened.result.current.preferences.sendByCtrlEnter).toBe(true);
  expect(renderHook(() => useUiPreferences('other')).result.current.preferences.sendByCtrlEnter).toBe(false);
  act(() => reopened.result.current.setPreference('autoExpandTools', true));
  expect(chat.result.current.preferences).toMatchObject({ showThinking: false, sendByCtrlEnter: true, autoExpandTools: true });
  expect(write).toHaveBeenCalledTimes(2);
  write.mockRestore();
  act(() => chat.result.current.setPreference('inlineThinking', true));
  expect(reopened.result.current.preferences).toEqual(chat.result.current.preferences);
  expect(JSON.parse(localStorage.getItem('uiPreferences')!)).toEqual(chat.result.current.preferences);
});

it('preserves another window’s latest change when editing a different key before the storage event', () => {
  const { result } = renderHook(() => useUiPreferences());
  localStorage.setItem('uiPreferences', JSON.stringify({ autoExpandTools: true }));
  act(() => result.current.setPreference('showThinking', false));
  expect(result.current.preferences).toMatchObject({ autoExpandTools: true, showThinking: false });
  expect(JSON.parse(localStorage.getItem('uiPreferences')!)).toEqual(result.current.preferences);
});
