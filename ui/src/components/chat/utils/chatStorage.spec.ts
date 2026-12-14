import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDraftInputStorageKey, PILOTDECK_SETTINGS_KEY, safeLocalStorage } from './chatStorage';

describe('getDraftInputStorageKey', () => {
  it('scopes drafts to a project and conversation', () => {
    expect(getDraftInputStorageKey('general', 'session-a'))
      .toBe('draft_input_general:session-a');
    expect(getDraftInputStorageKey('general', 'session-b'))
      .toBe('draft_input_general:session-b');
  });

  it('uses a separate key for a new conversation', () => {
    expect(getDraftInputStorageKey('general', null))
      .toBe('draft_input_general:new');
  });
});

describe('draft recovery when browser storage fills up', () => {
  const draft = getDraftInputStorageKey('demo', 'session-a');
  const other = getDraftInputStorageKey('demo', 'session-b');
  const receipt = draft + ':queue-attempt';
  const quotaError = new DOMException('Storage is full', 'QuotaExceededError');

  function fillLocalStorage() {
    const write = Storage.prototype.setItem;
    return vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (this === localStorage) throw quotaError;
      write.call(this, key, value);
    });
  }

  afterEach(() => {
    vi.restoreAllMocks();
    safeLocalStorage.removeItem(draft);
    safeLocalStorage.removeItem(receipt);
    localStorage.clear();
    sessionStorage.clear();
  });

  it('never evicts drafts or pending queue receipts to make room for settings', () => {
    localStorage.setItem(draft, 'unsent');
    localStorage.setItem(other, 'another conversation');
    localStorage.setItem(receipt, 'original run');
    fillLocalStorage();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    safeLocalStorage.setItem(PILOTDECK_SETTINGS_KEY, '{}');
    expect(localStorage.getItem(draft)).toBe('unsent');
    expect(localStorage.getItem(other)).toBe('another conversation');
    expect(localStorage.getItem(receipt)).toBe('original run');
    expect(safeLocalStorage.getItem(PILOTDECK_SETTINGS_KEY)).toBeNull();
  });

  it('restores the latest edit and queue identity on same-tab reload without overwriting durable copies', async () => {
    localStorage.setItem(draft, 'older');
    localStorage.setItem(other, 'untouched');
    const full = fillLocalStorage();
    safeLocalStorage.setItem(draft, 'editing');
    safeLocalStorage.setItem(draft, 'newest');
    safeLocalStorage.setItem(receipt, 'pending run');
    expect(localStorage.getItem(draft)).toBe('older');
    expect(localStorage.getItem(other)).toBe('untouched');
    vi.resetModules();
    const { safeLocalStorage: reloaded } = await import('./chatStorage');
    expect(reloaded.getItem(draft)).toBe('newest');
    expect(reloaded.getItem(receipt)).toBe('pending run');
    reloaded.removeItem(receipt);
    expect(reloaded.getItem(receipt)).toBeNull();
    full.mockRestore();
    reloaded.setItem(draft, 'persisted');
    expect(reloaded.getItem(draft)).toBe('persisted');
    expect(localStorage.getItem(draft)).toBe('persisted');
    expect(sessionStorage.length).toBe(0);
  });

  it('clears a sent draft from all storage even when local writes still fail', () => {
    localStorage.setItem(draft, 'older');
    fillLocalStorage();
    safeLocalStorage.setItem(draft, 'sent');
    expect(safeLocalStorage.getItem(draft)).toBe('sent');
    safeLocalStorage.removeItem(draft);
    expect(safeLocalStorage.getItem(draft)).toBeNull();
    expect(localStorage.getItem(draft)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('keeps the newest draft across conversation switches when both stores are full', () => {
    localStorage.setItem(draft, 'older');
    const full = fillLocalStorage();
    safeLocalStorage.setItem(draft, 'intermediate');
    full.mockImplementation(() => { throw quotaError; });
    safeLocalStorage.setItem(draft, 'latest edit');
    expect(safeLocalStorage.getItem(other)).toBeNull();
    expect(safeLocalStorage.getItem(draft)).toBe('latest edit');
    safeLocalStorage.removeItem(draft);
    expect(safeLocalStorage.getItem(draft)).toBeNull();
  });

  it('keeps local drafts usable if tab storage is disabled', () => {
    const denied = () => { throw new DOMException('Storage disabled', 'SecurityError'); };
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(denied);
    safeLocalStorage.setItem(draft, 'persisted');
    expect(safeLocalStorage.getItem(draft)).toBe('persisted');
    fillLocalStorage();
    safeLocalStorage.setItem(draft, 'unsaved edit');
    expect(safeLocalStorage.getItem(draft)).toBe('unsaved edit');
    safeLocalStorage.removeItem(draft);
    expect(safeLocalStorage.getItem(draft)).toBeNull();
  });
});
