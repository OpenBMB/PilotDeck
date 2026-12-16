// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { I18nextProvider } from 'react-i18next';
import { createTestI18n } from '../../i18n/testInstance';
import { api } from '../../utils/api';
import RemoteWorkspaceControls from './RemoteWorkspaceControls';
vi.mock('./useRemoteWorkspace', () => ({ useRemoteWorkspace: () => ({ state: 'connected' }) }));
vi.mock('../../utils/api', () => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('adds an explicit forward, opens its local URL and stops only that forward', async () => {
  let ports: any[] = [];
  const response = (data: unknown) => ({ ok: true, json: async () => data }) as Response;
  vi.mocked(api.get).mockImplementation(async () => response({ ports }));
  vi.mocked(api.post).mockImplementation(async () => { ports = [{ id: 'port-id', remotePort: 3000, localPort: 43123, state: 'connected' }]; return response(ports[0]); });
  vi.mocked(api.delete).mockImplementation(async () => { ports = []; return response({ deleted: true }); });
  const i18n = await createTestI18n();
  render(<I18nextProvider i18n={i18n}><RemoteWorkspaceControls project={{ name: 'fixture', displayName: 'Fixture', fullPath: '/local/metadata', location: { kind: 'ssh', connectionId: 'host-id', rootPath: '/srv/app' } }} /></I18nextProvider>);
  fireEvent.click(screen.getByRole('button', { name: 'Ports' }));
  fireEvent.change(screen.getByLabelText('Server port'), { target: { value: '3000' } });
  fireEvent.click(screen.getByRole('button', { name: 'Forward port' }));
  await waitFor(() => expect(screen.getByRole('link', { name: 'Open in browser' }).getAttribute('href')).toBe('http://127.0.0.1:43123'));
  expect(api.post).toHaveBeenCalledWith('/remote/connections/host-id/ports', { remotePort: 3000, localPort: 0 });
  fireEvent.click(screen.getByRole('button', { name: 'Stop forwarding port 43123' }));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Open in browser' })).toBeNull());
  expect(api.delete).toHaveBeenCalledWith('/remote/connections/host-id/ports/port-id');
});

it('shows retained remote jobs and exit status without issuing another command', async () => {
  vi.mocked(api.get).mockResolvedValue({ ok: true, json: async () => ({ tasks: [
    { id: 'job-one', pid: 304, startedAt: 123456, exitCode: null },
    { id: 'job-two', pid: 305, startedAt: 123457, exitCode: 7 },
    { id: 'job-end', pid: 306, startedAt: 123458, exitCode: 0 },
  ] }) } as Response);
  const i18n = await createTestI18n();
  render(<I18nextProvider i18n={i18n}><RemoteWorkspaceControls project={{ name: 'fixture', displayName: 'Fixture', fullPath: '/local/metadata', location: { kind: 'ssh', connectionId: 'host-id', rootPath: '/srv/app' } }} /></I18nextProvider>);
  expect(api.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Remote background tasks' }));
  await screen.findByText('Failed (7)');
  expect(screen.getByText('PID 304')).toBeTruthy();
  expect(screen.getByText('Completed')).toBeTruthy();
  expect(api.get).toHaveBeenCalledWith('/remote/projects/fixture/tasks');
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('switches directly between ports and tasks without overlapping panels', async () => {
  vi.mocked(api.get).mockResolvedValue({ ok: true, json: async () => ({ tasks: [], ports: [] }) } as Response);
  const i18n = await createTestI18n();
  render(<I18nextProvider i18n={i18n}><RemoteWorkspaceControls project={{ name: 'fixture', displayName: 'Fixture', fullPath: '/local/metadata', location: { kind: 'ssh', connectionId: 'host-id', rootPath: '/srv/app' } }} /></I18nextProvider>);
  for (const name of ['Ports', 'Remote background tasks', 'Ports']) {
    fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name })).toBeTruthy();
  }
});
