// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from '../../i18n/testInstance';
import { api } from '../../utils/api';
import RemoteWorkspaceControls from './RemoteWorkspaceControls';
const status = vi.hoisted(() => ({ state: 'connected', manual: false, retry: vi.fn() }));
vi.mock('./useRemoteWorkspace', () => ({ useRemoteWorkspace: () => status }));
vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  status.state = 'connected'; status.manual = false;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });
it('adds an explicit forward, opens its local URL and stops only that forward', async () => {
  let ports: any[] = [];
  const response = (data: unknown) => ({ ok: true, json: async () => data }) as Response;
  vi.mocked(api.get).mockImplementation(async () => response({ ports }));
  vi.mocked(api.post).mockImplementation(async () => { ports = [{ id: 'port-id', remotePort: 3000, localPort: 43123, state: 'connected' }]; return response(ports[0]); });
  vi.mocked(api.delete).mockImplementation(async () => { ports = []; return response({ deleted: true }); });
  const i18n = await createTestI18n();
  render(<I18nextProvider i18n={i18n}><RemoteWorkspaceControls project={{ name: 'fixture', displayName: 'Fixture', fullPath: '/local/metadata', location: { kind: 'ssh', connectionId: 'host-id', rootPath: '/srv/app' } }} /></I18nextProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Connected' }));
  fireEvent.click(screen.getByRole('button', { name: 'Port forwarding' }));
  fireEvent.change(screen.getByLabelText('Server port'), { target: { value: '3000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Forward port' }));
  await waitFor(() => expect(screen.getByRole('link', { name: 'Open in browser' }).getAttribute('href')).toBe('http://127.0.0.1:43123'));
  expect(api.post).toHaveBeenCalledWith('/remote/connections/host-id/ports', { remotePort: 3000, localPort: 0 });
  fireEvent.click(screen.getByRole('button', { name: 'Stop forwarding port 43123' }));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Open in browser' })).toBeNull());
  expect(api.delete).toHaveBeenCalledWith('/remote/connections/host-id/ports/port-id');
});

async function showMenu() {
  const i18n = await createTestI18n();
  render(<I18nextProvider i18n={i18n}><RemoteWorkspaceControls project={{
    name: 'remote one', displayName: 'Demo', fullPath: '/private/metadata', executionHost: 'Development', remoteLabel: 'dev:/srv/app',
    location: { kind: 'ssh', connectionId: 'host-id', rootPath: '/srv/app' },
  }} /></I18nextProvider>);
  const trigger = screen.getByRole('button');
  fireEvent.click(trigger);
  expect(screen.getByText('Development')).toBeTruthy();
  expect(screen.queryByText(/\/srv\/app/)).toBeNull();
  expect(screen.queryByText('/private/metadata')).toBeNull();
  return trigger;
}

it('checks the selected root on demand and reconnects separately without polling tasks', async () => {
  vi.mocked(api.post).mockImplementation(async () => Response.json({ elapsedMs: 17 }));
  const trigger = await showMenu();
  expect(screen.queryByRole('button', { name: 'Remote background tasks' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh connection status' }));
  expect((screen.getByRole('button', { name: 'Reconnect' }) as HTMLButtonElement).disabled).toBe(true);
  await screen.findByText('Project reachable · 17 ms');
  expect(api.post).toHaveBeenCalledWith('/remote/projects/remote%20one/check', {});
  expect(status.retry).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
  await screen.findByText('Reconnected · 17 ms');
  expect(api.post).toHaveBeenCalledWith('/remote/projects/remote%20one/reconnect', {});
  expect(status.retry).toHaveBeenCalledOnce();
  expect(api.get).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it('keeps manual refresh details in the menu and returns from ports to the same panel', async () => {
  status.manual = true;
  vi.mocked(api.get).mockResolvedValue(Response.json({ ports: [] }));
  await showMenu();
  expect(screen.getByText('Auto-refresh paused')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Port forwarding' }));
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Back to connection' }));
  expect(screen.getByRole('dialog', { name: 'SSH connection' })).toBeTruthy();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps reconnect available after failure and shows the error', async () => {
  status.state = 'disconnected';
  vi.mocked(api.post).mockRejectedValueOnce(new Error('Server unavailable'));
  await showMenu();
  fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
  expect((await screen.findByRole('alert')).textContent).toBe('Server unavailable');
  expect(status.retry).not.toHaveBeenCalled();
  expect((screen.getByRole('button', { name: 'Reconnect' }) as HTMLButtonElement).disabled).toBe(false);
});
