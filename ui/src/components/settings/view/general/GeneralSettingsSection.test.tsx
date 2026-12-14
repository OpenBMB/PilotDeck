// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect, it, vi } from 'vitest';
import enSettings from '../../../../i18n/locales/en/settings.json';
import { createTestI18n } from '../../../../i18n/testInstance';
import CodeEditorSection from './CodeEditorSection';
import GeneralSettingsSection from './GeneralSettingsSection';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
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
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(success).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener('pilotdeck:settings-success', success);
  }
});
