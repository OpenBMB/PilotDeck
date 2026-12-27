// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it, vi } from 'vitest';
import enSettings from '../../../../i18n/locales/en/settings.json';
import { createTestI18n } from '../../../../i18n/testInstance';
import CodeEditorSection from './CodeEditorSection';
import GeneralSettingsSection from './GeneralSettingsSection';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

async function openGeneral() {
  const i18n = await createTestI18n();
  i18n.addResourceBundle('en', 'settings', enSettings);
  return render(
    <I18nextProvider i18n={i18n}>
      <GeneralSettingsSection />
      <CodeEditorSection />
    </I18nextProvider>,
  );
}

it('normalizes invalid editor values without rewriting untouched preferences or permission settings', async () => {
  localStorage.setItem('codeEditorFontSize', 'NaN');
  localStorage.setItem('pilotdeck-settings', JSON.stringify({ allowedTools: ['fixture'] }));
  const write = vi.spyOn(Storage.prototype, 'setItem');
  await openGeneral();
  expect(write).not.toHaveBeenCalled();
  const size = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Font Size' });
  expect(size.value).toBe('14');
  fireEvent.change(screen.getByRole('combobox', { name: 'Project Sorting' }), { target: { value: 'name' } });
  expect(JSON.parse(localStorage.getItem('pilotdeck-settings')!)).toMatchObject({
    allowedTools: ['fixture'], projectSortOrder: 'name',
  });
  fireEvent.click(screen.getByRole('switch', { name: 'Word Wrap' }));
  expect(localStorage.getItem('codeEditorWordWrap')).toBe('true');
  expect(localStorage.getItem('codeEditorFontSize')).toBe('NaN');
  expect(write).toHaveBeenCalledTimes(2);
});

it('keeps the last stored controls and reports failed updates instead of showing a success toast', async () => {
  const success = vi.fn();
  window.addEventListener('pilotdeck:settings-success', success);
  try {
    await openGeneral();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('read only'); });
    const size = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Font Size' });
    fireEvent.change(size, { target: { value: '20' } });
    expect(size.value).toBe('14');
    const minimap = screen.getByRole('switch', { name: 'Show Minimap' });
    fireEvent.click(minimap);
    expect(minimap.getAttribute('aria-checked')).toBe('true');
    fireEvent.change(screen.getByRole('combobox', { name: 'Project Sorting' }), { target: { value: 'name' } });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    expect(success).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('pilotdeck:settings-success', success);
  }
});

it('reports rejected desktop writes without publishing unsaved settings or language changes', async () => {
  const success = vi.fn();
  const toast = vi.fn();
  const fail = vi.fn().mockRejectedValue(new Error('write failed'));
  vi.stubGlobal('pilotdeckDesktop', { setLayout: fail, setAppearance: fail });
  window.addEventListener('pilotdeck:settings-success', success);
  window.addEventListener('pilotdeck:toast', toast);
  try {
    await openGeneral();
    const size = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Font Size' });
    const sort = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Project Sorting' });
    const language = screen.getByRole<HTMLSelectElement>('combobox', { name: enSettings.account.languageLabel });
    fireEvent.change(size, { target: { value: '18' } });
    fireEvent.change(sort, { target: { value: 'name' } });
    fireEvent.change(language, { target: { value: 'zh-CN' } });
    await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(2));
    expect(toast).toHaveBeenCalledTimes(1);
    expect(success).not.toHaveBeenCalled();
    expect(size.value).toBe('14');
    expect(sort.value).toBe('date');
    expect(language.value).toBe('en');
    expect(localStorage.getItem('pilotdeck-settings')).toBeNull();
  } finally {
    window.removeEventListener('pilotdeck:settings-success', success);
    window.removeEventListener('pilotdeck:toast', toast);
  }
});
