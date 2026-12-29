import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogProvider } from "../../../../../shared/catalogProviders";
import type { V2Provider } from "../types";
import ProviderCard from "./ProviderCard";

const mocks = vi.hoisted(() => ({
  authenticatedFetch: vi.fn(),
  fetchProviderModels: vi.fn(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock("../../../../../utils/api", () => ({
  authenticatedFetch: mocks.authenticatedFetch,
}));

vi.mock("../../../../../shared/modelListApi", () => ({
  fetchProviderModels: mocks.fetchProviderModels,
}));

const catalogEntry: CatalogProvider = {
  id: "openrouter",
  displayName: "OpenRouter",
  protocol: "openai",
  defaultUrl: "https://openrouter.ai/api/v1",
  models: [],
};

function openAffinity(id: string) {
  fireEvent.click(screen.getByRole('button', { name: id }));
  fireEvent.click(screen.getByText('pilotDeckConfig.panels.models.modelSettings.thinkingAdvanced'));
  return screen.getByRole('switch', { name: 'pilotDeckConfig.panels.models.modelSettings.cacheAffinity' });
}

describe("ProviderCard custom model add", () => {
  beforeEach(() => {
    mocks.authenticatedFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    mocks.fetchProviderModels.mockResolvedValue([
      { id: "anthropic/claude-fable", displayName: "Claude Fable" },
      { id: "google/gemini-flash", displayName: "Gemini Flash" },
    ]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const saveModal = async () => {
    fireEvent.click(screen.getByRole('button', {name:'pilotDeckConfig.panels.models.modelSettings.save'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  it.each(['openai', 'openai-responses'] as const)('defaults %s to native affinity and persists only explicit opt-outs', async protocol => {
    const provider = { protocol, url: 'https://example.test/v1', apiKey: 'key',
      models: { 'vendor/one': {connectionTest:{status:'passed'}}, two: null } };
    const onSave = vi.fn(async (_id: string, _next: V2Provider) => ({ ok: true }));
    const view = render(<ProviderCard providerId="proxy" provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(openAffinity('vendor/one'));
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    expect(onSave).not.toHaveBeenCalled();
    const toggle = openAffinity('vendor/one');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByDisplayValue('pilotDeckConfig.panels.models.modelSettings.affinityPromptKey')).toBeTruthy();
    fireEvent.click(toggle);
    await saveModal();
    expect(onSave).toHaveBeenCalledWith('proxy', { ...provider, cacheAffinity: {
      enabled: true, defaultMethod: 'prompt_cache_key', disabledModels: ['vendor/one'],
    } });
    expect(openAffinity('two').getAttribute('aria-checked')).toBe('true');
    view.unmount();
    const saved = { ...onSave.mock.calls[0][1], models: { ...provider.models, future: {} } };
    render(<ProviderCard providerId="proxy" provider={saved} onSave={onSave} onRemove={vi.fn()} />);
    expect(openAffinity('future').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    const reopen = openAffinity('vendor/one');
    expect(reopen.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(reopen);
    await saveModal();
    expect(onSave.mock.calls[1][1].cacheAffinity).toEqual({ enabled: true, defaultMethod: 'prompt_cache_key' });
  });

  it('does not show automatic affinity for a provider with a static routing header', () => {
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: 'key',
      headers: { 'X-PilotDeck-CACHE-Key': 'fixed' }, models: { one: {} } };
    render(<ProviderCard providerId="proxy" provider={provider} onSave={vi.fn()} onRemove={vi.fn()} />);
    expect(openAffinity('one').getAttribute('aria-checked')).toBe('false');
  });

  it('keeps an existing header route until explicitly opting one model into the native key', async () => {
    const cacheAffinity = { enabled: true, header: 'X-Existing-Route' };
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: 'key', models: { one: {}, two: {} }, cacheAffinity };
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId="proxy" provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    openAffinity('one');
    const method = screen.getByLabelText('pilotDeckConfig.panels.models.modelSettings.affinityMethod') as HTMLSelectElement;
    expect(method.value).toBe('header');
    expect(screen.getByDisplayValue('X-Existing-Route')).toBeTruthy();
    fireEvent.change(method, { target: { value: 'prompt_cache_key' } });
    await saveModal();
    expect(onSave).toHaveBeenCalledWith('proxy', { ...provider, cacheAffinity: {
      ...cacheAffinity, methods: { one: 'prompt_cache_key' },
    } });
  });

  type Affinity = NonNullable<V2Provider['cacheAffinity']>;
  it.each([
    ['openai', 'header'],
    ['openai-responses', 'header'],
    ['anthropic', 'metadata.user_id'],
  ] as const)('restores the selected %s method after disabling, saving and reopening', async (protocol, method) => {
    const cacheAffinity: Affinity = { enabled: true, header: 'X-Route', models: ['one'] };
    if (method !== 'header') cacheAffinity.methods = { one: method };
    const provider = { protocol, url: 'https://example.test/v1', apiKey: 'key', models: { one: {}, two: {} }, cacheAffinity };
    const onSave = vi.fn(async (_id: string, _next: V2Provider) => ({ ok: true }));
    const view = render(<ProviderCard providerId="proxy" provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(openAffinity('one'));
    await saveModal();
    const disabled = onSave.mock.calls[0][1];
    expect(disabled.cacheAffinity?.enabled).toBe(false);
    view.unmount();

    render(<ProviderCard providerId="proxy" provider={disabled} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(openAffinity('one'));
    const select = screen.getByLabelText('pilotDeckConfig.panels.models.modelSettings.affinityMethod') as HTMLSelectElement;
    expect(select.value).toBe(method);
    if (method === 'header') expect(screen.getByDisplayValue('X-Route')).toBeTruthy();
    await saveModal();
    expect(onSave.mock.calls[1][1].cacheAffinity).toEqual(cacheAffinity);
  });

  it.each(['openai-responses', 'google'])('preserves compatible header settings on change to %s', async protocol => {
    const cacheAffinity = { enabled: true, header: 'X-Custom-Route', models: ['one'] };
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: 'key', models: {one:{}}, cacheAffinity };
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId="proxy" initialEditing provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.change(screen.getByRole('combobox'), {target:{value:protocol}});
    fireEvent.click(screen.getByRole('button', {name:'actions.saveChanges'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('proxy', {
      ...provider, protocol, cacheAffinity: { ...cacheAffinity, enabled: protocol !== 'google' },
    }));
  });

  it.each(['openai', 'openai-responses', 'anthropic'])('only drops incompatible routes when saving %s', async protocol => {
    const cacheAffinity: Affinity = { enabled: true, header: 'X-Route', methods: { one: 'prompt_cache_key' } };
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: 'key', models: { one: {}, two: {} }, cacheAffinity };
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId="proxy" initialEditing provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    const select = screen.getByRole('combobox');
    fireEvent.change(select, { target: { value: 'google' } });
    fireEvent.change(select, { target: { value: protocol } });
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('proxy', {
      ...provider, protocol, cacheAffinity: protocol === 'anthropic'
        ? { enabled: true, header: 'X-Route', models: ['two'] } : cacheAffinity,
    }));
  });

  it('retains only explicitly active headers when leaving native defaults for Anthropic', async () => {
    const cacheAffinity: Affinity = { enabled: true, defaultMethod: 'prompt_cache_key',
      disabledModels: ['one'], methods: { one: 'header', two: 'header' } };
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: 'key',
      models: { one: {}, two: {}, three: {} }, cacheAffinity };
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId="proxy" initialEditing provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'anthropic' } });
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('proxy', {
      ...provider, protocol: 'anthropic', cacheAffinity: { enabled: true, models: ['two'] },
    }));
  });

  it.each<[Affinity, boolean, Affinity]>([
    [{enabled:true}, true, {enabled:true,models:['two'],methods:{one:'header'}}],
    [{enabled:true,models:['one']}, true, {enabled:false,methods:{one:'header'}}],
    [{enabled:true,models:['two']}, false, {enabled:true,models:['two','one'],methods:{one:'prompt_cache_key'}}],
    [{enabled:false,models:['two']}, false, {enabled:true,models:['one'],methods:{one:'prompt_cache_key'}}],
  ])('round trips existing affinity %j through the provider draft', async (before, checked, after) => {
    const header = 'X-Custom-Route';
    const provider = { protocol:'openai' as const, url:'https://example.test/v1', apiKey:'key', models:{one:{},two:{}},
      cacheAffinity: { ...before, header } };
    const onSave = vi.fn(async () => ({ok:true}));
    render(<ProviderCard providerId="proxy" initialEditing provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    const toggle = openAffinity('one');
    expect(toggle.getAttribute('aria-checked')).toBe(String(checked));
    fireEvent.click(toggle);
    await saveModal();
    expect(onSave).not.toHaveBeenCalled();
    expect(openAffinity('one').getAttribute('aria-checked')).toBe(String(!checked));
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('proxy', { ...provider, cacheAffinity:{...after,header} }));
  });

  it.each(['anthropic/claude-fable', 'fable-alias'])('preserves catalog token limits when enabling %s', async (modelId) => {
    mocks.fetchProviderModels.mockResolvedValue([{ id: modelId }]);
    const onSave = vi.fn(async () => ({ ok: true }));
    const catalog = { ...catalogEntry, models: [{ id: 'anthropic/claude-fable', displayName: 'Fable',
      aliases: ['fable-alias'], maxContextTokens: 65536, maxOutputTokens: 8192 }] };
    render(<ProviderCard providerId="openrouter" provider={{ protocol: 'openai', url: catalog.defaultUrl,
      apiKey: 'key', models: {} }} catalogEntry={catalog} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
    fireEvent.click(await screen.findByRole('button', { name: modelId }));
    fireEvent.click(screen.getByRole('button', { name: 'Fable' }));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens') as HTMLInputElement).value).toBe('65536');
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxOutputTokens') as HTMLInputElement).value).toBe('8192');
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('openrouter', expect.objectContaining({
      models: { [modelId]: { capabilities: { maxContextTokens: 65536, maxOutputTokens: 8192 } } },
    })));
  });

  it.each(['gpt-4.1', 'vendor/claude-sonnet-4.5'])('uses engine catalog limits for custom proxy model %s', async modelId => {
    const limits = modelId === 'gpt-4.1'
      ? { maxContextTokens: 1047576, maxOutputTokens: 32768 }
      : { maxContextTokens: 200000, maxOutputTokens: 8192 };
    mocks.fetchProviderModels.mockResolvedValue([{ id: modelId }]);
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId="private-proxy" provider={{ protocol: 'openai', url: 'https://proxy.test/v1',
      apiKey: 'key', models: {} }} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'settingsPage.actions.edit' }));
    fireEvent.click(await screen.findByRole('button', { name: modelId }));
    fireEvent.click(screen.getByRole('button', { name: modelId }));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens') as HTMLInputElement).value).toBe(String(limits.maxContextTokens));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxOutputTokens') as HTMLInputElement).value).toBe(String(limits.maxOutputTokens));
    expect((screen.getByRole('checkbox', { name: 'pilotDeckConfig.panels.models.modelSettings.imageInput' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('private-proxy', expect.objectContaining({
      models: { [modelId]: { capabilities: limits } },
    })));
  });

  it('shows inherited proxy limits without replacing explicit model settings or saving on open', () => {
    const onSave = vi.fn();
    render(<ProviderCard providerId="proxy" provider={{ protocol: 'openai', url: 'https://proxy.test/v1', apiKey: 'key',
      models: { 'gpt-4.1': {}, 'claude-sonnet-4-5-20250929': { capabilities: { maxContextTokens: 180000, maxOutputTokens: 4096 } } },
    }} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'gpt-4.1' }));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens') as HTMLInputElement).value).toBe('1047576');
    fireEvent.click(screen.getByRole('button', { name: 'confirmDialog.cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'claude-sonnet-4-5-20250929' }));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens') as HTMLInputElement).value).toBe('180000');
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxOutputTokens') as HTMLInputElement).value).toBe('4096');
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(['aaa', 'file:///tmp/model'])('rejects malformed or unsupported provider URL %s before saving', (url) => {
    const onSave = vi.fn();
    render(<ProviderCard providerId="test" initialEditing provider={{ protocol: 'openai', url, apiKey: 'key', models: { model: {} } }} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    expect(screen.getByText('pilotDeckConfig.panels.models.providerUrlInvalid')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each(['HX API', 'my.provider', '自定义模型', `provider-${'a'.repeat(64)}`])('saves edits while retaining legacy provider ID %s', async (providerId) => {
    const onSave = vi.fn(async () => ({ ok: true }));
    const provider = { protocol: 'openai' as const, url: 'https://example.test/v1', apiKey: '********', models: { model: {} } };
    render(<ProviderCard providerId={providerId} initialEditing provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('pilotDeckConfig.panels.models.apiKey'), { target: { value: 'replacement-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(providerId, { ...provider, apiKey: 'replacement-key' }));
    expect(screen.queryByText('pilotDeckConfig.panels.models.providerIdInvalid')).toBeNull();
  });

  it.each([true, false])('rejects an invalid provider name when creating or renaming (new=%s)', (isNew) => {
    const onSave = vi.fn(async () => ({ ok: true }));
    render(<ProviderCard providerId={isNew ? 'HX API' : 'old-provider'} isNew={isNew} initialEditing
      provider={{ protocol: 'openai', url: 'https://example.test/v1', apiKey: 'key', models: { model: {} } }} onSave={onSave} onRemove={vi.fn()} />);
    if (!isNew) fireEvent.change(screen.getByDisplayValue('old-provider'), { target: { value: 'HX API' } });
    fireEvent.click(screen.getByRole('button', { name: 'actions.saveChanges' }));
    expect(screen.getByText('pilotDeckConfig.panels.models.providerIdInvalid')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it.each([false, true])('removes a saved legacy provider through the server (in use=%s)', async (inUse) => {
    const changes = inUse ? [{ path: 'memory.model', value: 'HX API/model', kind: 'memory', action: 'inherit' }] : [];
    const plan = { target: { providerId: 'HX API' }, replacement: '', replacementOptions: [], requiresReplacement: false, changes, blocked: null, revision: 'rev-1' };
    const written = { exists: true, path: '/tmp/pilotdeck.yaml', raw: 'model: {}\n', revision: 'rev-2', validation: { valid: true, errors: [], warnings: [] } };
    mocks.authenticatedFetch.mockImplementation(async (url: string, init?: { body?: string }) => ({
      ok: true,
      json: async () => (url !== '/api/config/model-removal' ? {} : JSON.parse(init?.body ?? '{}').dryRun ? plan : written),
    }));
    const onRemove = vi.fn();
    const onRemoved = vi.fn();
    render(<ProviderCard providerId="HX API" provider={{ protocol: 'openai', url: 'https://example.test/v1', apiKey: '********', models: { model: {} } }}
      onSave={vi.fn()} onRemove={onRemove} onRemoved={onRemoved} />);
    fireEvent.click(screen.getByRole('button', { name: 'pilotDeckConfig.actions.remove' }));
    const confirm = await screen.findByRole('button', { name: 'pilotDeckConfig.panels.models.deleteDialog.delete' });
    await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByText('pilotDeckConfig.panels.models.deleteDialog.groupInherit') !== null).toBe(inUse);
    fireEvent.click(confirm);
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith(written));
    const removalCalls = mocks.authenticatedFetch.mock.calls.filter(([url]) => url === '/api/config/model-removal');
    const bodies = removalCalls.map(([, init]) => JSON.parse(init.body));
    expect(bodies).toEqual([
      { providerId: 'HX API', replacement: '', dryRun: true },
      { providerId: 'HX API', replacement: '', baseRevision: 'rev-1' },
    ]);
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('discards an unsaved provider locally without asking the server', async () => {
    const onRemove = vi.fn();
    render(<ProviderCard providerId="draft" isNew provider={{ protocol: 'openai', url: '', apiKey: '', models: {} }}
      onSave={vi.fn()} onRemove={onRemove} />);
    fireEvent.click(screen.getByRole('button', { name: 'pilotDeckConfig.actions.remove' }));
    fireEvent.click(await screen.findByRole('button', { name: 'pilotDeckConfig.panels.models.deleteDialog.delete' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(mocks.authenticatedFetch.mock.calls.some(([url]) => url === '/api/config/model-removal')).toBe(false);
  });

  it("does not expose provider retry settings", () => {
    render(
      <ProviderCard
        providerId="openrouter"
        provider={{
          protocol: "openai",
          url: "https://openrouter.ai/api/v1",
          apiKey: "sk-test",
          models: { "model-a": {} },
        }}
        catalogEntry={catalogEntry}
        onSave={vi.fn()}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.queryByText("pilotDeckConfig.panels.models.providerAdvancedToggle")).toBeNull();
  });

  it("puts add-model first in candidates and enables a typed ID on enter", async () => {
    const onSave = vi.fn(async () => ({ok:true}));
    render(
      <ProviderCard
        providerId="openrouter"
        provider={{
          protocol: "openai",
          url: "https://openrouter.ai/api/v1",
          apiKey: "sk-test",
          models: { "already-on": {} },
        }}
        catalogEntry={catalogEntry}
        onSave={onSave}
        onRemove={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "pilotDeckConfig.panels.models.addModelId" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "settingsPage.actions.edit" }));

    const addButton = await screen.findByRole("button", { name: "pilotDeckConfig.panels.models.addModelId" });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "anthropic/claude-fable" })).toBeTruthy();
    });

    expect(addButton.parentElement?.firstElementChild).toBe(addButton);
    expect(screen.queryByPlaceholderText("pilotDeckConfig.panels.models.customModelIdPlaceholder")).toBeNull();

    fireEvent.click(addButton);

    const input = screen.getByPlaceholderText("pilotDeckConfig.panels.models.customModelIdPlaceholder");
    expect(addButton.nextElementSibling).toBe(input);

    fireEvent.change(input, { target: { value: "my-custom-model" } });
    fireEvent.keyDown(input, { key: "Enter" });

    expect(screen.queryByPlaceholderText("pilotDeckConfig.panels.models.customModelIdPlaceholder")).toBeNull();
    expect(screen.getByText("my-custom-model")).toBeTruthy();
    expect(screen.getByRole("button", { name: "my-custom-model" })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name:'my-custom-model'}));
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens') as HTMLInputElement).value).toBe('262144');
    expect((screen.getByLabelText('pilotDeckConfig.panels.models.maxOutputTokens') as HTMLInputElement).value).toBe('32768');
    fireEvent.click(screen.getByRole('button', {name:'confirmDialog.cancel'}));
    fireEvent.click(screen.getByRole('button', {name:'actions.saveChanges'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('openrouter', expect.objectContaining({models:expect.objectContaining({
      'my-custom-model':{capabilities:{maxContextTokens:262144,maxOutputTokens:32768}},
    })})));
  });
});

const passingTest = {
  status: "passed" as const,
  textInput: "supported" as const,
  imageInput: "supported" as const,
};

describe("ProviderCard connection badge", () => {
  beforeEach(() => {
    mocks.authenticatedFetch.mockResolvedValue({ ok: true, json: async () => ({}) });
    mocks.fetchProviderModels.mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows configured when fields are complete without requiring a test", () => {
    const onPendingChange = vi.fn();
    render(
      <ProviderCard
        providerId="openrouter"
        provider={{
          protocol: "openai",
          url: "https://openrouter.ai/api/v1",
          apiKey: "sk-test",
          models: { "model-a": {} },
        }}
        catalogEntry={catalogEntry}
        onSave={vi.fn()}
        onRemove={vi.fn()}
        onPendingChange={onPendingChange}
      />,
    );

    expect(screen.getByText("pilotDeckConfig.panels.models.configured")).toBeTruthy();
    expect(onPendingChange).toHaveBeenCalledWith(false);
  });

  it("shows connected when all enabled models passed, including manual image results", () => {
    const onPendingChange = vi.fn();
    render(
      <ProviderCard
        providerId="openrouter"
        provider={{
          protocol: "openai",
          url: "https://openrouter.ai/api/v1",
          apiKey: "sk-test",
          models: {
            "model-a": { connectionTest: passingTest },
            "model-b": {
              connectionTest: {
                status: "passed",
                textInput: "supported",
                imageInput: "unsupported",
              },
            },
          },
        }}
        catalogEntry={catalogEntry}
        onSave={vi.fn()}
        onRemove={vi.fn()}
        onPendingChange={onPendingChange}
      />,
    );

    expect(screen.getByText("pilotDeckConfig.panels.models.configured")).toBeTruthy();
    expect(onPendingChange).toHaveBeenCalledWith(false);
  });


  it('saves a model without testing, preserving its other fields and sibling models', async () => {
    const onSave = vi.fn(async (_id: string, _provider: unknown) => ({ok:true}));
    const provider = { protocol:'openai' as const, url:'https://example.test/v1',apiKey:'key',models:{one:{capabilities:{maxOutputTokens:1024,supportsToolUse:true},multimodal:{input:['text','pdf'],maxPdfPages:5}},two:{capabilities:{maxOutputTokens:2048}}}};
    render(<ProviderCard providerId="HXAPI" provider={provider} onSave={onSave} onRemove={vi.fn()} />);
    expect(screen.queryByRole('button',{name:'pilotDeckConfig.panels.models.testConnection'})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'one'}));
    fireEvent.change(screen.getByLabelText('pilotDeckConfig.panels.models.maxOutputTokens'),{target:{value:'8192'}});
    fireEvent.click(screen.getByRole('checkbox', {name:'pilotDeckConfig.panels.models.modelSettings.imageInput'}));
    fireEvent.click(screen.getByRole('button',{name:'pilotDeckConfig.panels.models.modelSettings.save'}));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][1]).toMatchObject({models:{one:{capabilities:{maxOutputTokens:8192,supportsToolUse:true},multimodal:{input:['text','pdf','image'],maxPdfPages:5}},two:provider.models.two}});
    expect(mocks.authenticatedFetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
  });

  it('tests only the selected model, restores progress after remount and never saves on completion', async () => {
    let tasks: any[] = [];
    mocks.authenticatedFetch.mockImplementation(async (_url, options) => {
      if (options?.method === 'POST') tasks = [{id:'single',providerId:'HXAPI',modelId:'one',status:'testing'}];
      return {ok:true,json:async()=>({tasks})};
    });
    const props = {providerId:'HXAPI',provider:{protocol:'openai' as const,url:'https://example.test/v1',apiKey:'key',models:{one:{},two:{}}},onSave:vi.fn(),onRemove:vi.fn()};
    const first = render(<ProviderCard {...props} />);
    fireEvent.click(screen.getByRole('button',{name:'one'}));
    const button = screen.getByRole('button',{name:'pilotDeckConfig.panels.models.testConnection'}) as HTMLButtonElement;
    await waitFor(()=>expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByRole('button',{name:'pilotDeckConfig.panels.models.modelSettings.testing'});
    expect(JSON.parse(mocks.authenticatedFetch.mock.calls.find(([,o])=>o?.method==='POST')![1].body)).toEqual({providerId:'HXAPI',modelId:'one'});
    first.unmount();
    render(<ProviderCard {...props} />);
    fireEvent.click(screen.getByRole('button',{name:'two'}));
    expect((screen.getByRole('button',{name:'pilotDeckConfig.panels.models.testConnection'}) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'confirmDialog.cancel'}));
    fireEvent.click(screen.getByRole('button',{name:'one'}));
    await screen.findByRole('button',{name:'pilotDeckConfig.panels.models.modelSettings.testing'});
    tasks = [{...tasks[0],status:'success',result:{models:[{modelId:'one',textInput:'supported',imageInput:'supported'}]}}];
    await waitFor(()=>expect((screen.getByRole('checkbox', {name:'pilotDeckConfig.panels.models.modelSettings.imageInput'}) as HTMLInputElement).checked).toBe(true),{timeout:3000});
    expect(props.onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'confirmDialog.cancel'}));
    fireEvent.click(screen.getByRole('button',{name:'one'}));
    expect((screen.getByRole('checkbox', {name:'pilotDeckConfig.panels.models.modelSettings.imageInput'}) as HTMLInputElement).checked).toBe(false);
  });

  it.each(['existing', 'new', 'renamed'])('allows a complete %s provider to save its current settings before testing', async (mode) => {
    let finishSave!: (value: {ok:boolean}) => void;
    const onSave = vi.fn(() => new Promise<{ok:boolean}>(resolve => { finishSave = resolve; }));
    const provider = {protocol:'openai' as const,url:'https://example.test/v1',apiKey:'old-key',models:{one:{},two:{capabilities:{maxOutputTokens:2048}}}};
    render(<ProviderCard providerId="test-provider" provider={provider} initialEditing isNew={mode === 'new'} onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('pilotDeckConfig.panels.models.apiKey'), {target:{value:'updated-key'}});
    if (mode === 'renamed') fireEvent.change(screen.getByDisplayValue('test-provider'), {target:{value:'renamed-provider'}});
    fireEvent.click(openAffinity('one'));
    fireEvent.change(screen.getByLabelText('pilotDeckConfig.panels.models.maxContextTokens'), {target:{value:'180000'}});
    const button = screen.getByRole('button', {name:'pilotDeckConfig.panels.models.modelSettings.saveAndTest'}) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    fireEvent.click(button);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(mode === 'renamed' ? 'renamed-provider' : 'test-provider', expect.objectContaining({
      cacheAffinity:{enabled:true,defaultMethod:'prompt_cache_key',disabledModels:['one']},
      apiKey:'updated-key',models:expect.objectContaining({one:expect.objectContaining({capabilities:expect.objectContaining({maxContextTokens:180000})}),two:provider.models.two}),
    }));
    expect(mocks.authenticatedFetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
    finishSave({ok:true});
    await waitFor(() => expect(mocks.authenticatedFetch.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(1));
    expect(JSON.parse(mocks.authenticatedFetch.mock.calls.find(([, options]) => options?.method === 'POST')![1].body)).toEqual({providerId:mode === 'renamed' ? 'renamed-provider' : 'test-provider',modelId:'one'});
  });

  it('does not test stale configuration after a failed save', async () => {
    const onSave = vi.fn(async () => ({ok:false,error:'Configuration conflict'}));
    render(<ProviderCard providerId="test-provider" provider={{protocol:'openai',url:'https://example.test/v1',apiKey:'key',models:{one:{}}}} initialEditing onSave={onSave} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name:'one'}));
    const button = screen.getByRole('button', {name:'pilotDeckConfig.panels.models.modelSettings.saveAndTest'}) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    fireEvent.click(button);
    await screen.findByRole('alert');
    expect(screen.getByRole('alert').textContent).toContain('Configuration conflict');
    expect(mocks.authenticatedFetch.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false);
  });

  it('explains missing credentials instead of silently disabling a test', async () => {
    render(<ProviderCard providerId="test-provider" provider={{protocol:'openai',url:'https://example.test/v1',apiKey:'',models:{one:{}}}} onSave={vi.fn()} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name:'one'}));
    expect((screen.getByRole('button', {name:'pilotDeckConfig.panels.models.testConnection'}) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('pilotDeckConfig.panels.models.providerApiKeyRequired')).toBeTruthy();
  });

  it('lets the user cancel an unfinished test from another provider and then test this model', async () => {
    let tasks = [{id:'previous',providerId:'previous-provider',status:'manual'}];
    mocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (url.endsWith('/previous/cancel')) tasks = [{...tasks[0],status:'cancelled'}];
      return {ok:true,json:async()=>({tasks})};
    });
    render(<ProviderCard providerId="test-provider" provider={{protocol:'openai',url:'https://example.test/v1',apiKey:'key',models:{one:{}}}} onSave={vi.fn()} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name:'one'}));
    await screen.findByText('pilotDeckConfig.panels.models.modelSettings.otherTestRunning');
    const button = screen.getByRole('button', {name:'pilotDeckConfig.panels.models.testConnection'}) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', {name:'pilotDeckConfig.panels.models.modelSettings.cancelPreviousTest'}));
    await waitFor(() => expect(button.disabled).toBe(false));
    expect(mocks.authenticatedFetch).toHaveBeenCalledWith('/api/config/connection-test-tasks/previous/cancel', expect.objectContaining({method:'POST'}));
  });

  it('recovers the test button after a temporary status request failure', async () => {
    mocks.authenticatedFetch.mockRejectedValueOnce(new Error('Offline'));
    render(<ProviderCard providerId="test-provider" provider={{protocol:'openai',url:'https://example.test/v1',apiKey:'key',models:{one:{}}}} onSave={vi.fn()} onRemove={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name:'one'}));
    await screen.findByText('pilotDeckConfig.panels.models.testStatusUnavailable');
    const button = screen.getByRole('button', {name:'pilotDeckConfig.panels.models.testConnection'}) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    await waitFor(() => expect(button.disabled).toBe(false), {timeout:3000});
  });
});
