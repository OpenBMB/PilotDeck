// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from '../../i18n/testInstance';
import { api, authenticatedFetch } from '../../utils/api';
import RemoteWorkspaceControls from './RemoteWorkspaceControls';
const status = { state: 'connected', manual: false };
let publish: (state: string) => void;
vi.mock('../../utils/api', () => ({ authenticatedFetch: vi.fn(), api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
beforeEach(() => {
  vi.mocked(authenticatedFetch).mockImplementation(async () => new Response(new ReadableStream({
    start(controller) {
      publish = state => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ type: 'status', state, manual: status.manual })}\n\n`));
      publish(status.state);
    },
  })));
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
  fireEvent.click(await screen.findByRole('button', { name: 'Connected' }));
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
  const trigger = await screen.findByRole('button', { name: status.state === 'disconnected' ? 'Disconnected' : /Connected/ });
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
  expect(authenticatedFetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
  await screen.findByText('Reconnected · 17 ms');
  expect(api.post).toHaveBeenCalledWith('/remote/projects/remote%20one/reconnect', {});
  expect(authenticatedFetch).toHaveBeenCalledTimes(1);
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
  expect(authenticatedFetch).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('button', { name: 'Reconnect' }) as HTMLButtonElement).disabled).toBe(false);
});

it('reflects a failed check in the header until a new live status arrives', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new Error('Probe failed'));
  const trigger = await showMenu();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh connection status' }));
  await screen.findByText('Probe failed');
  expect(trigger.textContent).toBe('Disconnected');
  publish('connected');
  await waitFor(() => expect(trigger.textContent).toBe('Connected'));
  expect(screen.queryByText('Probe failed')).toBeNull();
});

it('keeps a pending forward and its outcome across back navigation', async () => {
  vi.mocked(api.get).mockImplementation(async () => Response.json({ ports: [] }));
  let finish!: (response: Response) => void;
  vi.mocked(api.post).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await showMenu();
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Port forwarding' }));
  open();
  fireEvent.change(screen.getByLabelText('Server port'), { target: { value: '3000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Forward port' }));
  fireEvent.click(screen.getByRole('button', { name: 'Back to connection' }));
  open();
  expect((screen.getByRole('button', { name: 'Forward port' }) as HTMLButtonElement).disabled).toBe(true);
  finish(Response.json({ error: 'Port in use' }, { status: 400 }));
  await screen.findByText('Port in use');
  expect((screen.getByLabelText('Server port') as HTMLInputElement).value).toBe('3000');
  expect(api.post).toHaveBeenCalledOnce();
});

it('keeps the working status when only the replacement fails', async () => {
  vi.mocked(api.post).mockRejectedValueOnce(new Error('Replacement refused'));
  const trigger = await showMenu();
  fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
  await screen.findByText('Replacement refused');
  expect(trigger.textContent).toBe('Connected');
  expect(authenticatedFetch).toHaveBeenCalledTimes(1);
});
