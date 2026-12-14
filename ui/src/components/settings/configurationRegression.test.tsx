import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { findCatalogProviderById } from '../../shared/catalogProviders';
import McpServersSection from './view/extensions';
import ServiceSection from './view/advanced/components/ServiceSection';
import ProviderCard from './view/modelPool/components/ProviderCard';
import AlwaysOnSection from './view/agentResident/components/AlwaysOnSection';
const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('../../utils/api', () => ({ authenticatedFetch: mocks.fetch }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
afterEach(() => { cleanup(); mocks.fetch.mockReset(); });
it('does not persist a cancelled new MCP server when saving an existing server', async () => {
  const raw = JSON.stringify({ mcpServers: { existing: { command: 'node', args: ['server.js'] } } });
  const empty = JSON.stringify({ mcpServers: {} });
  mocks.fetch.mockResolvedValue({ ok: true, json: async () => ({ global: { raw, path: '/global.json' }, project: { raw: empty, path: '/project.json' } }) });
  render(<McpServersSection />);
  const scope = within(screen.getByRole('region', { name: 'mcpConfig.globalTitle' }));
  await waitFor(() => expect(scope.getByRole('button', { name: /existing/ })).toBeTruthy());
  fireEvent.click(scope.getByRole('button', { name: /^STDIO$/ }));
  fireEvent.click(scope.getByRole('button', { name: 'settingsPage.actions.cancel' }));
  fireEvent.click(scope.getByRole('button', { name: /existing/ }));
  fireEvent.click(scope.getByRole('button', { name: 'settingsPage.actions.edit' }));
  fireEvent.click(scope.getByRole('button', { name: 'settingsPage.actions.save' }));
  await waitFor(() => expect(mocks.fetch.mock.calls.some(([, o]) => o?.method === 'PUT')).toBe(true));
  const put = mocks.fetch.mock.calls.find(([, o]) => o?.method === 'PUT')!;
  expect(Object.keys(JSON.parse(JSON.parse(put[1].body).raw).mcpServers)).toEqual(['existing']);
});
it('preserves retry settings saved while the service form was open', async () => {
  const config: import('./view/modelPool/types').PilotDeckConfig = { agent: { model: 'custom/model' }, model: { providers: { custom: { retry: { requestMaxRetries: 2 }, models: { model: {} } } } }, webui: { runtime: { serverPort: 3001 } } };
  const save = vi.fn().mockResolvedValue(true);
  const view = render(<ServiceSection config={config} onSave={save} saving={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
  fireEvent.change(screen.getByLabelText(/pilotDeckConfig.panels.runtime.fields.serverPort.label/), { target: { value: '3002' } });
  const newer = structuredClone(config); newer.model!.providers!.custom.retry!.requestMaxRetries = 8;
  view.rerender(<ServiceSection config={newer} onSave={save} saving={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0].model.providers.custom.retry.requestMaxRetries).toBe(8);
});
it('keeps catalog endpoints and protocols fixed in the settings form', () => {
  mocks.fetch.mockResolvedValue({ ok: true, json: async () => ({ tasks: [] }) });
  render(<ProviderCard providerId="openai" provider={{ protocol: 'openai', url: 'https://proxy.example/v1', apiKey: '********', models: { 'gpt-4o': {} } }} catalogEntry={findCatalogProviderById('openai')} initialEditing onSave={vi.fn()} onRemove={vi.fn()} />);
  expect(screen.queryByDisplayValue('https://proxy.example/v1')).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
});
it('preserves a configured live channel while editing an unrelated resident interval', () => {
  const change = vi.fn();
  render(<AlwaysOnSection config={{ alwaysOn: { trigger: { preferChannel: 'web' } } }} projects={[]} onChange={change} />);
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.save' }));
  expect(change.mock.calls[0][0].alwaysOn.trigger.preferChannel).toBe('web');
});

it('fetches catalog provider models from the configured proxy endpoint', async () => {
  mocks.fetch.mockResolvedValue({ ok: true, json: async () => ({ models: [], tasks: [] }) });
  render(<ProviderCard providerId="deepseek" provider={{ protocol: 'openai', url: 'https://proxy.example/v1', apiKey: '********', models: { 'deepseek-chat': {} } }} catalogEntry={findCatalogProviderById('deepseek')} onSave={vi.fn()} onRemove={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
  await waitFor(() => expect(mocks.fetch.mock.calls.some(([url]) => url === '/api/config/models')).toBe(true));
  const request = mocks.fetch.mock.calls.find(([url]) => url === '/api/config/models')!;
  expect(new URL(JSON.parse(request[1].body).baseUrl).origin).toBe('https://proxy.example');
});
it('keeps the official DeepSeek model-list URL when using the official endpoint', async () => {
  mocks.fetch.mockResolvedValue({ ok: true, json: async () => ({ models: [], tasks: [] }) });
  render(<ProviderCard providerId="deepseek" provider={{ protocol: 'openai', url: 'https://api.deepseek.com/v1/', apiKey: '********', models: { model: {} } }} onSave={vi.fn()} onRemove={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
  await waitFor(() => expect(mocks.fetch.mock.calls.some(([url]) => url === '/api/config/models')).toBe(true));
  const request = mocks.fetch.mock.calls.find(([url]) => url === '/api/config/models')!;
  expect(JSON.parse(request[1].body).baseUrl).toBe('https://api.deepseek.com/models');
});

it('does not offer unimplemented resident notification destinations or create one while saving', () => {
  const onChange = vi.fn();
  render(<AlwaysOnSection config={{ alwaysOn: { trigger: {} } }} projects={[]} onChange={onChange} />);
  expect(screen.queryByLabelText('pilotDeckConfig.panels.alwaysOn.trigger.preferChannel.label')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.save' }));
  expect(onChange.mock.calls[0][0].alwaysOn.trigger).not.toHaveProperty('preferChannel');
});
