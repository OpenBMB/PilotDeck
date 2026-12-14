import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { createTestI18n } from '../../i18n/testInstance';
import en from '../../i18n/locales/en/settings.json';
import Settings from './Settings';

vi.mock('../../utils/api', () => ({
  authenticatedFetch: async (url: string) => {
    if (url === '/api/settings/general-workspace') {
      return Response.json({ directory: '', effectiveDirectory: '/workspace', defaultDirectory: '/workspace' });
    }
    return Response.json({
      exists: true, path: '/test/config.yaml', raw: '{}', revision: 'test',
      validation: { valid: true, errors: [], warnings: [] },
    });
  },
}));
vi.mock('../../contexts/WebSocketContext', () => ({ useWebSocket: () => ({ subscribe: () => () => {} }) }));
afterEach(() => { cleanup(); localStorage.clear(); });

function SettingsPage() {
  const { section } = useParams();
  const { pathname, search } = useLocation();
  return <>
    <Settings section={section} onClose={vi.fn()} />
    <output data-testid="route">{pathname + search}</output>
  </>;
}

async function openSettings(path: string) {
  const i18n = await createTestI18n();
  i18n.addResourceBundle('en', 'settings', en);
  render(<I18nextProvider i18n={i18n}>
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/settings/:section?" element={<SettingsPage />} /></Routes>
    </MemoryRouter>
  </I18nextProvider>);
}

it('opens General on the first selection from another settings section on mobile', async () => {
  await openSettings('/settings/advanced');
  const sidebar = screen.getByRole('complementary');
  const content = screen.getByRole('heading', { level: 1, name: 'System' }).closest<HTMLElement>('.settings-main')!;
  expect(sidebar.classList.contains('mobile-hidden')).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Back to settings' }));
  expect(sidebar.classList.contains('mobile-hidden')).toBe(false);
  expect(content.classList.contains('mobile-hidden')).toBe(true);
  const nav = within(sidebar);
  expect(nav.getByRole('button', { name: 'Model Pool' })).toBeTruthy();
  expect(nav.queryByRole('button', { name: /Agent Model|settingsPage.menu.agentModel/ })).toBeNull();
  fireEvent.click(nav.getByRole('button', { name: 'General' }));
  expect(screen.getByTestId('route').textContent).toBe('/settings');
  expect(content.classList.contains('mobile-hidden')).toBe(false);
  expect(sidebar.classList.contains('mobile-hidden')).toBe(true);
  expect((await within(content).findByRole<HTMLSelectElement>('combobox', { name: 'Display Language' })).value).toBe('en');
});

it.each([
  ['/settings/image-generation', '/settings/multimodal-generation', 'Images'],
  ['/settings/video-generation', '/settings/multimodal-generation?tab=video', 'Video'],
])('redirects %s to its matching multimodal tab', async (initial, expected, name) => {
  await openSettings(initial);
  const active = await screen.findByRole('tab', { name, selected: true });
  expect(screen.getByTestId('route').textContent).toBe(expected);
  expect(screen.getByRole('button', { name: 'Multimodal', current: 'page' })).toBeTruthy();
  expect(screen.getByRole('tabpanel', { name }).id).toBe(active.getAttribute('aria-controls'));
});
