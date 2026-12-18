import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { authenticatedFetch } from '../../../../utils/api';
import { getPilotDeckSettings } from '../../../chat/utils/chatStorage';
import type { PermissionCatalog } from './utils/usePermissionCatalog';
import type { Rules } from './types';
import PrivacySections from '.';

vi.mock('../../../../utils/api', () => ({ authenticatedFetch: vi.fn() }));
vi.mock('../../../auth/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock('../../../project-creation-wizard/data/workspaceApi', () => ({
  browseFilesystemFolders: async (path: string, _hidden: boolean, files: boolean) => ({
    path: path === '~' ? '/work/demo' : path,
    suggestions: files && path === '~' ? [{ type: 'file', name: 'sample.ipynb', path: '/work/demo/sample.ipynb' }] : [],
  }),
}));
const commitRaw = vi.fn();
const originalConfig = '{"other":1,"model":{"providers":{"local":{"models":{"fast/v2":null}}}}}';
let raw = originalConfig;
vi.mock('../../../../hooks/usePilotDeckConfig', () => ({
  usePilotDeckConfig: () => ({ raw, commitRaw, loading: false, error: null }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({
  t: (key: string, vars?: { name?: string; entry?: string }) => vars ? vars.name || vars.entry : key,
}) }));

const request = vi.mocked(authenticatedFetch as (url: string, init?: RequestInit) => Promise<Response>);
let catalog: PermissionCatalog | undefined;
let permissions: Rules & { skipPermissions: boolean };
const writes = () => request.mock.calls.filter(([,init]) => init?.method === 'PUT').map(([,init]) => JSON.parse(String(init?.body)));
const open = async () => {
  const page = render(<PrivacySections title="Privacy" />);
  await screen.findByText('permissions.newRule');
  return page;
};
const select = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  commitRaw.mockClear();
  raw = originalConfig;
  permissions = { skipPermissions: false, allowedTools: [], askTools: [], disallowedTools: [] };
  catalog = undefined;
  request.mockReset().mockImplementation(async (url, init) => {
    if (url.startsWith('/api/config/permission-catalog')) return Response.json(catalog ?? {}, { status: catalog ? 200 : 503 });
    if (init?.method === 'PUT') Object.assign(permissions, JSON.parse(String(init.body)));
    return Response.json({ success: true, permissions });
  });
});
afterEach(cleanup);

it('shows only rules and approval in Review for me, in that order', async () => {
  Object.assign(permissions, { mode: 'autoReview' });
  await open();
  expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual([
    'permissions.rules', 'permissions.approvals',
  ]);
  expect(screen.getByRole('region', { name: 'permissions.approvals' }).contains(
    screen.getByRole('combobox', { name: 'permissions.approvalModel' }),
  )).toBe(true);
});

it('opening and reopening privacy never writes or disables global full access', async () => {
  permissions = { skipPermissions: true, allowedTools: ['read_file'], askTools: ['bash'], disallowedTools: ['blocked'] };
  const first = await open();
  expect(screen.queryByLabelText('permissions.mode')).toBeNull();
  first.unmount();
  await open();
  expect(request.mock.calls.filter(([url]) => url === '/api/settings/permissions')).toHaveLength(2);
  expect(request.mock.calls.every(([,init]) => !init?.method || init.method === 'GET')).toBe(true);
  expect(getPilotDeckSettings().skipPermissions).toBe(true);
  expect(screen.getByText('permissions.fullHint')).toBeTruthy();
  expect(screen.getByRole('combobox', { name: 'permissions.approvalModel' })).toBeTruthy();
  expect((screen.getByLabelText('permissions.tools.read_file') as HTMLSelectElement).value).toBe('allowedTools');
});

it('moves an existing rule across decisions and resets it without resurrecting cached rules or changing global mode', async () => {
  localStorage.setItem('pilotdeck-settings', JSON.stringify({ allowedTools: ['old'], projectSortOrder: 'name' }));
  permissions = { skipPermissions: false, allowedTools: ['web_fetch'], askTools: ['bash'], disallowedTools: ['read_file'] };
  await open();
  select('permissions.tools.read_file', 'askTools');
  await waitFor(() => expect(getPilotDeckSettings().askTools).toEqual(['bash', 'read_file']));
  expect(writes()).toEqual([{ allowedTools: ['web_fetch'], askTools: ['bash', 'read_file'], disallowedTools: [] }]);
  select('permissions.tools.read_file', 'allowedTools');
  await waitFor(() => expect(getPilotDeckSettings().allowedTools).toEqual(['web_fetch', 'read_file']));
  select('permissions.tools.read_file', 'default');
  await waitFor(() => expect(getPilotDeckSettings()).toMatchObject({
    skipPermissions: false, projectSortOrder: 'name', allowedTools: ['web_fetch'], askTools: ['bash'], disallowedTools: [],
  }));
});

it('creates, searches and edits a command scope without changing unrelated rules', async () => {
  permissions.disallowedTools = ['blocked'];
  await open();
  click('permissions.newRule');
  select('permissions.match', 'prefix');
  fireEvent.change(screen.getByLabelText('permissions.command'), { target: { value: 'npm install' } });
  expect(screen.getByText('bash:npm install:*')).toBeTruthy();
  click('permissions.save');
  await screen.findByText('blocked');
  expect(permissions.askTools).toEqual(['bash:npm install:*']);
  fireEvent.change(screen.getByLabelText('permissions.search'), { target: { value: 'NPM INSTALL' } });
  expect(screen.queryByText('blocked')).toBeNull();
  click('bash:npm install:*');
  select('permissions.match', 'exact');
  select('permissions.policy', 'disallowedTools');
  click('permissions.save');
  await screen.findByText('blocked');
  expect(permissions.askTools).toEqual([]);
  expect(permissions.disallowedTools).toEqual(['blocked', 'bash:npm install']);
});

it('requires absolute paths and keeps the entire draft after a failed save', async () => {
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'write_file');
  select('permissions.match', 'folder');
  const input = screen.getByLabelText('permissions.path');
  fireEvent.change(input, { target: { value: 'reports' } });
  expect(screen.getByText('permissions.errors.absolute')).toBeTruthy();
  click('permissions.save');
  expect(writes()).toHaveLength(0);
  fireEvent.change(input, { target: { value: 'C:\\work\\reports' } });
  request.mockResolvedValueOnce(Response.json({ success: false }, { status: 500 }));
  click('permissions.save');
  await screen.findByText('permissions.saveError');
  expect(getPilotDeckSettings().askTools).toEqual([]);
  expect(screen.getByDisplayValue('C:\\work\\reports')).toBeTruthy();
  click('permissions.save');
  await waitFor(() => expect(getPilotDeckSettings().askTools).toEqual(['write_file:C:\\work\\reports/*']));
  expect(screen.queryByText('permissions.saveError')).toBeNull();
});

it('refuses a duplicate instead of silently replacing a block and ignores Escape during IME composition', async () => {
  permissions.disallowedTools = ['web_fetch'];
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'web_fetch');
  expect((screen.getByLabelText('permissions.match') as HTMLSelectElement).value).toBe('tool');
  expect(screen.getByText('permissions.errors.duplicate')).toBeTruthy();
  fireEvent.keyDown(screen.getByLabelText('permissions.policy'), { key: 'Escape', isComposing: true });
  click('permissions.save');
  expect(writes()).toEqual([]);
  click('settingsPage.actions.cancel');
  expect(permissions.disallowedTools).toEqual(['web_fetch']);
});

it('edits saved rules while full access stays on and follows changes from chat', async () => {
  permissions.skipPermissions = true;
  await open();
  select('permissions.tools.web_fetch', 'askTools');
  await waitFor(() => expect(writes()).toEqual([{ allowedTools: [], askTools: ['web_fetch'], disallowedTools: [] }]));
  expect(permissions.skipPermissions).toBe(true);
  expect(screen.getByText('permissions.fullHint')).toBeTruthy();
  permissions.skipPermissions = false;
  fireEvent(window, new Event('pilotdeck-settings-changed'));
  await waitFor(() => expect(screen.queryByText('permissions.fullHint')).toBeNull());
  expect((screen.getByLabelText('permissions.tools.web_fetch') as HTMLSelectElement).value).toBe('askTools');
  expect(writes()).toHaveLength(1);
});

it.each(['default', 'autoReview', 'bypassPermissions'])('lets users configure the reviewer without leaving %s', async mode => {
  Object.assign(permissions, { mode, skipPermissions: mode === 'bypassPermissions' });
  await open();
  expect(screen.queryByLabelText('permissions.mode')).toBeNull();
  const model = screen.getByRole('combobox', { name: 'permissions.approvalModel' }) as HTMLSelectElement;
  expect(model.disabled).toBe(false);
  expect(model.value).toBe('inherit');
  select('permissions.approvalModel', 'local/fast/v2');
  expect(writes()).toEqual([]);
  expect(commitRaw).toHaveBeenCalledWith(expect.stringContaining('model: local/fast/v2'));
  expect(commitRaw).toHaveBeenCalledWith(expect.stringContaining('other: 1'));
});

it('keeps missing fixed models visible until the user explicitly chooses a replacement', async () => {
  raw = JSON.stringify({ ...JSON.parse(originalConfig), approval: { model: 'offline/old' } });
  Object.assign(permissions, { mode: 'autoReview' });
  await open();
  expect(screen.getByText('permissions.missingModel')).toBeTruthy();
  expect(screen.getByText('offline/old')).toBeTruthy();
  expect(commitRaw).not.toHaveBeenCalled();
  select('permissions.approvalModel', 'inherit');
  expect(commitRaw).toHaveBeenCalledWith(expect.stringContaining('model: inherit'));
});

it('requires confirmation for blanket shell grants and does not save on cancellation', async () => {
  await open();
  click('permissions.groups.commands');
  select('permissions.tools.bash', 'allowedTools');
  expect(screen.getByText('permissions.help.broad')).toBeTruthy();
  click('settingsPage.actions.cancel');
  expect(writes()).toHaveLength(0);
});

it('does not edit from a stale cache on a failed load, and review model selection remains independent', async () => {
  localStorage.setItem('pilotdeck-settings', JSON.stringify({ allowedTools: ['stale'] }));
  request.mockResolvedValueOnce(Response.json({ permissions: {} }));
  render(<PrivacySections title="Privacy" />);
  await screen.findByText('permissions.loadError');
  expect(screen.getByLabelText('permissions.approvalModel')).toBeTruthy();
  expect(commitRaw).not.toHaveBeenCalled();
  expect(screen.queryByText('permissions.newRule')).toBeNull();
  click('permissions.retry');
  await screen.findByText('permissions.newRule');
  expect(getPilotDeckSettings().allowedTools).toEqual([]);
  expect(screen.queryByRole('switch')).toBeNull();
  select('permissions.approvalModel', 'local/fast/v2');
  expect(commitRaw).toHaveBeenCalledWith(expect.stringContaining('model: local/fast/v2'));
  expect(commitRaw).toHaveBeenCalledWith(expect.stringContaining('other: 1'));
  expect(writes()).toEqual([]);
});

it('uses the folder picker only to fill the draft and waits for an explicit save', async () => {
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'read_file');
  select('permissions.match', 'folder');
  click('generalWorkspace.browse');
  await screen.findByText('/work/demo');
  click('projectWizard.folderBrowser.useThisFolder');
  expect(screen.getByText('read_file:/work/demo/*')).toBeTruthy();
  expect(writes()).toEqual([]);
  click('permissions.save');
  await waitFor(() => expect(getPilotDeckSettings().askTools).toEqual(['read_file:/work/demo/*']));
});

it('keeps custom tool names distinct from aliases normalized by the server', async () => {
  permissions.disallowedTools = ['bash'];
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'custom');
  select('permissions.policy', 'allowedTools');
  const field = screen.getByLabelText('permissions.toolName');
  fireEvent.change(field, { target: { value: 'Bash' } });
  expect(screen.getByText('permissions.errors.invalidTool')).toBeTruthy();
  click('permissions.save');
  expect(writes()).toEqual([]);
  fireEvent.change(field, { target: { value: 'mcp__reports__search' } });
  click('permissions.save');
  await screen.findByText('mcp__reports__search');
  expect(permissions.allowedTools).toEqual(['mcp__reports__search']);
  expect(permissions.disallowedTools).toEqual(['bash']);
});

it('warns about unsupported legacy scopes and offers removal without widening the grant', async () => {
  permissions.askTools = ['web_fetch:example.invalid'];
  await open();
  click(/permissions.groups.configured/);
  expect(screen.getByText('permissions.errors.unsupported')).toBeTruthy();
  const name = 'web_fetch:example.invalid';
  const control = screen.getByRole('combobox', { name }) as HTMLSelectElement;
  expect(Array.from(control.options, option => option.value)).toEqual(['default', 'askTools']);
  select(name, 'default');
  await screen.findByText('permissions.empty');
  expect(permissions.askTools).toEqual([]);
});

it('reloads remote changes from the server and rejects stale drafts', async () => {
  permissions.askTools = ['bash:git status:*'];
  await open();
  fireEvent.change(screen.getByLabelText('permissions.search'), { target: { value: 'permissions.presets.status' } });
  click('bash:git status:*');
  permissions.askTools = [];
  permissions.disallowedTools = ['bash:git status:*'];
  fireEvent(window, new StorageEvent('storage', { key: 'pilotdeck-settings' }));
  await screen.findByText('permissions.invalid');
  click('permissions.save');
  expect(writes()).toEqual([]);
});

it('explains all four decisions and resets only the selected project override', async () => {
  Object.assign(permissions, { mode: 'autoReview', allowedTools: ['read_file'], projectRules: {
    '/work/demo': { allowedTools: [], askTools: ['read_file'], disallowedTools: [] },
  } });
  await open();
  const control = () => screen.getByRole('combobox', { name: 'permissions.tools.read_file' }) as HTMLSelectElement;
  expect(Array.from(control().options, o => o.dataset.hint)).toEqual(
    ['allowedTools', 'reviewTools', 'askTools', 'disallowedTools', 'default'].map(key => 'permissions.decisionHint.' + key));
  expect(control().value).toBe('allowedTools');
  select('permissions.ruleProject', '/work/demo');
  expect(control().value).toBe('askTools');
  select('permissions.tools.read_file', 'default');
  await waitFor(() => expect(writes()).toEqual([{
    projectKey: '/work/demo', previousProjectRules: { allowedTools: [], askTools: ['read_file'], disallowedTools: [] },
    allowedTools: [], askTools: [], disallowedTools: [],
  }]));
});

it('shows inherited project behavior without changing the approval mode', async () => {
  Object.assign(permissions, { mode: 'autoReview', askTools: ['read_file'], reviewTools: ['bash'],
    projectRules: { '/work/demo': { allowedTools: [], askTools: [], disallowedTools: ['bash:git:*'] } } });
  await open();
  select('permissions.ruleProject', '/work/demo');
  const label = (name: string) => (screen.getByRole('combobox', { name }) as HTMLSelectElement).selectedOptions[0].textContent;
  expect(label('permissions.tools.read_file')).toBe('permissions.decision.askTools');
  click('permissions.groups.commands');
  expect(label('permissions.tools.bash')).toBe('permissions.decision.reviewTools');
  expect(label('bash:git status:*')).toBe('permissions.decision.disallowedTools');
  expect(writes()).toEqual([]);
});

it('distinguishes an exact web host from a URL or a tool-wide grant', async () => {
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'web_fetch');
  select('permissions.match', 'domain');
  const host = screen.getByRole('textbox', { name: 'permissions.scope.domain' });
  fireEvent.change(host, { target: { value: 'https://example.com/page' } });
  expect(screen.getByText('permissions.errors.domain')).toBeTruthy();
  fireEvent.change(host, { target: { value: 'EXAMPLE.COM' } });
  click('permissions.save');
  await waitFor(() => expect(permissions.askTools).toEqual(['web_fetch:domain:example.com']));
});

it('scopes a background task to the chosen command by default', async () => {
  await open();
  click('permissions.newRule');
  select('permissions.operation', 'task_create');
  select('permissions.policy', 'allowedTools');
  fireEvent.change(screen.getByLabelText('permissions.command'), { target: { value: 'pnpm test' } });
  click('permissions.save');
  await waitFor(() => expect(permissions.allowedTools).toEqual(['task_create:pnpm test']));
});

it('shows project names without paths and keeps the original project keys for saving', async () => {
  localStorage.setItem('pilotdeck:customProjectNames', JSON.stringify({ renamed: 'Notes' }));
  render(<PrivacySections title="Privacy" projects={[
    { name: 'general', displayName: 'general', fullPath: '/tmp/client/profile' },
    { name: 'renamed', displayName: 'Old name', fullPath: '/work/team' },
    { name: 'work-profile', displayName: 'profile', path: '/work/profile' },
    { name: 'other', displayName: 'Notes', path: '/other/notes' },
  ]} />);
  const selectProject = await screen.findByRole('combobox', { name: 'permissions.ruleProject' }) as HTMLSelectElement;
  expect(Array.from(selectProject.options, option => option.textContent)).toEqual([
    'permissions.globalRules', 'generalWorkspace.title', 'Notes', 'profile', 'Notes (2)',
  ]);
  expect(selectProject.querySelector('[data-hint], [title]')).toBeNull();
  select('permissions.ruleProject', '/tmp/client/profile');
  select('permissions.tools.write_file', 'askTools');
  await waitFor(() => expect(writes()).toEqual([{
    projectKey: '/tmp/client/profile', previousProjectRules: null, allowedTools: [], askTools: ['write_file'], disallowedTools: [],
  }]));
});

it('groups folder and file scopes under one tool and removes only the selected child', async () => {
  const folder = 'write_file:/work/reports/PilotDeckGeneral/*';
  const file = 'write_file:C:\\drafts\\notes.txt';
  permissions.askTools = ['write_file'];
  permissions.allowedTools = [folder, file];
  await open();
  const children = () => screen.getByRole('list', { name: 'permissions.tools.write_file' });
  for (const group of ['common', 'files', 'configured']) {
    click(new RegExp('permissions.groups.' + group));
    expect(screen.getAllByText('permissions.tools.write_file')).toHaveLength(1);
    expect(children().children).toHaveLength(2);
    expect(screen.getByTitle('/work/reports/PilotDeckGeneral/').textContent).toContain('PilotDeckGeneral');
    expect(screen.getByTitle('C:\\drafts\\notes.txt').textContent).toContain('notes.txt');
    expect(children().textContent).not.toContain('/work/reports');
  }
  fireEvent.change(screen.getByLabelText('permissions.search'), { target: { value: '/work/reports' } });
  expect(children().children).toHaveLength(1);
  expect(screen.getByText('permissions.tools.write_file')).toBeTruthy();
  select(folder, 'default');
  await screen.findByText('permissions.noResults');
  expect(writes()).toEqual([{ allowedTools: [file], askTools: ['write_file'], disallowedTools: [] }]);
});

it('groups command presets and saved commands without repeating presets or unrelated siblings', async () => {
  permissions.allowedTools = ['bash:git status:*', 'bash:npm test'];
  await open();
  click('permissions.groups.commands');
  expect(screen.getAllByText('git status')).toHaveLength(1);
  click(/permissions.groups.configured/);
  const commands = screen.getByRole('list', { name: 'permissions.tools.bash' });
  expect(commands.children).toHaveLength(2);
  expect(commands.textContent).toContain('npm test');
  expect(commands.textContent).not.toContain('sudo');
  select('bash:git status:*', 'askTools');
  await waitFor(() => expect(writes()).toEqual([{
    allowedTools: ['bash:npm test'], askTools: ['bash:git status:*'], disallowedTools: [],
  }]));
});
const liveCatalog = (): PermissionCatalog => ({
  tools: ['write_file', 'bash', 'agent', 'edit_notebook', 'web_fetch', 'task_stop', 'save_generated_image', 'cron_create', 'demo_tool'],
  agents: ['verify', 'plan'],
  mcp: [
    { name: 'mcp__docs__read', server: 'docs', tool: 'read' },
    { name: 'mcp__other__read', server: 'other', tool: 'read' },
  ],
  suggestions: { bash: ['pnpm lint'], terminal: [], domains: ['docs.example'] },
});

it('shows registered tools, keeps offline rules editable and never grants on catalog refresh', async () => {
  catalog = liveCatalog();
  permissions.allowedTools = ['previous_tool'];
  await open();
  await waitFor(() => expect(screen.queryByText('permissions.tools.read_file')).toBeNull());
  click('permissions.groups.other');
  expect(screen.getByText('permissions.tools.task_stop')).toBeTruthy();
  click('permissions.groups.media');
  expect(screen.getByText('permissions.tools.save_generated_image')).toBeTruthy();
  click('permissions.groups.cron');
  expect(screen.getByText('permissions.tools.cron_create')).toBeTruthy();
  click('permissions.groups.system');
  expect(screen.getByText('demo_tool')).toBeTruthy();
  click('permissions.groups.mcp');
  expect(screen.getByText('MCP · docs')).toBeTruthy();
  catalog.mcp = [];
  catalog.tools = catalog.tools.filter(tool => tool !== 'save_generated_image');
  click('permissions.refresh');
  await screen.findByText('permissions.noMcp');
  expect(screen.queryByText('permissions.groups.media')).toBeNull();
  click(/permissions.groups.configured/);
  expect(writes()).toEqual([]);
  select('previous_tool', 'default');
  await waitFor(() => expect(permissions.allowedTools).toEqual([]));
});

it('clears the selected MCP tool when switching servers and saves only the exact tool', async () => {
  catalog = liveCatalog();
  await open();
  click('permissions.newRule');
  select('permissions.operation', '@mcp');
  select('permissions.mcpServer', 'docs');
  select('permissions.mcpTool', 'mcp__docs__read');
  expect(screen.getByText('mcp__docs__read')).toBeTruthy();
  select('permissions.mcpServer', 'other');
  click('permissions.save');
  expect(writes()).toEqual([]);
  select('permissions.mcpTool', 'mcp__other__read');
  click('permissions.save');
  await waitFor(() => expect(permissions.askTools).toEqual(['mcp__other__read']));
});

it('only fills drafts from command, domain, subagent and file choices until saved', async () => {
  catalog = liveCatalog();
  await open();
  click('permissions.newRule');
  click('git status');
  expect(screen.getByText('bash:git status')).toBeTruthy();
  click('pnpm lint');
  expect(screen.getByText('bash:pnpm lint')).toBeTruthy();
  select('permissions.operation', 'web_fetch');
  select('permissions.match', 'domain');
  click('docs.example');
  expect(screen.getByText('web_fetch:domain:docs.example')).toBeTruthy();
  select('permissions.operation', 'agent');
  select('permissions.match', 'type');
  select('permissions.scope.type', 'verify');
  expect(screen.getByText('agent:type:verify')).toBeTruthy();
  select('permissions.operation', 'edit_notebook');
  select('permissions.match', 'single');
  click('generalWorkspace.browse');
  await screen.findByText('sample.ipynb');
  click('sample.ipynb');
  click('projectWizard.folderBrowser.useThisFile');
  expect(screen.getByText('edit_notebook:/work/demo/sample.ipynb')).toBeTruthy();
  expect(writes()).toEqual([]);
  click('permissions.save');
  await waitFor(() => expect(permissions.askTools).toEqual(['edit_notebook:/work/demo/sample.ipynb']));
});

it('loads the selected project catalog and drops global suggestions on a failed request', async () => {
  catalog = liveCatalog();
  render(<PrivacySections title="Privacy" projects={[{ name: 'demo', path: '/work/demo' }]} />);
  await screen.findByText('permissions.newRule');
  click('permissions.newRule');
  await screen.findByText('pnpm lint');
  click('settingsPage.actions.cancel');
  catalog = undefined;
  select('permissions.ruleProject', '/work/demo');
  await screen.findByText('permissions.fallback');
  expect(request.mock.calls.at(-1)?.[0]).toBe('/api/config/permission-catalog?projectKey=%2Fwork%2Fdemo');
  click('permissions.newRule');
  expect(screen.queryByText('pnpm lint')).toBeNull();
  expect(writes()).toEqual([]);
});

it.each(['default', 'autoReview'])('previews inherited defaults and offers mode-specific choices in %s', async mode => {
  Object.assign(permissions, { mode });
  await open();
  const control = (name: string) => screen.getByRole('combobox', { name: 'permissions.tools.' + name }) as HTMLSelectElement;
  expect(control('write_file').selectedOptions[0].textContent).toBe('permissions.decision.' + (mode === 'default' ? 'prompt' : 'reviewTools'));
  expect(control('read_file').selectedOptions[0].textContent).toBe('permissions.decision.allowedTools');
  expect(control('read_file').value).toBe('default');
  expect(writes()).toEqual([]);
  if (mode === 'default') {
    expect(Array.from(control('read_file').options).filter(o => !o.hidden).map(o => o.textContent)).toEqual(
      ['permissions.decision.allowedTools', 'permissions.decision.prompt', 'permissions.decision.disallowedTools']);
    return;
  }
  select('permissions.tools.read_file', 'reviewTools');
  await waitFor(() => expect(getPilotDeckSettings().reviewTools).toEqual(['read_file']));
  expect(control('read_file').value).toBe('reviewTools');
  select('permissions.tools.read_file', 'default');
  await waitFor(() => expect(getPilotDeckSettings().reviewTools).toEqual([]));
  expect(getPilotDeckSettings().mode).toBe(mode);
  expect(control('read_file').value).toBe('default');
});

it('keeps saved model rules intact across mode changes and unrelated edits', async () => {
  Object.assign(permissions, { mode: 'default', reviewTools: ['read_file', 'bash:git:*'], askTools: ['edit_file'] });
  await open();
  const control = (name: string) => screen.getByRole('combobox', { name }) as HTMLSelectElement;
  const label = (name: string) => control(name).selectedOptions[0].textContent;
  expect(label('permissions.tools.read_file')).toBe('permissions.decision.prompt');
  expect(label('permissions.tools.edit_file')).toBe('permissions.decision.prompt');
  click('permissions.groups.commands');
  expect(label('bash:git status:*')).toBe('permissions.decision.prompt');
  click('bash:git:*');
  expect(label('permissions.policy')).toBe('permissions.decision.prompt');
  expect(Array.from(control('permissions.policy').options, o => o.value)).toEqual(['allowedTools', 'askTools', 'disallowedTools']);
  click('permissions.save');
  expect(writes()).toEqual([]);
  click('permissions.groups.common');
  select('permissions.tools.web_fetch', 'disallowedTools');
  await waitFor(() => expect(getPilotDeckSettings().disallowedTools).toContain('web_fetch'));
  Object.assign(permissions, { mode: 'autoReview' });
  fireEvent(window, new Event('pilotdeck-settings-changed'));
  await waitFor(() => expect(label('permissions.tools.read_file')).toBe('permissions.decision.reviewTools'));
  expect(label('permissions.tools.edit_file')).toBe('permissions.decision.askTools');
  click('permissions.newRule');
  expect(Array.from(control('permissions.policy').options, o => o.value)).toEqual(
    ['allowedTools', 'reviewTools', 'askTools', 'disallowedTools']);
  expect(permissions.reviewTools).toEqual(['read_file', 'bash:git:*']);
  expect(writes()).toHaveLength(1);
});

it('keeps the stored reviewer when editing only a command target in manual mode', async () => {
  Object.assign(permissions, { mode: 'default', reviewTools: ['bash:npm test'] });
  await open();
  click('permissions.groups.commands');
  click('bash:npm test');
  fireEvent.change(screen.getByLabelText('permissions.command'), { target: { value: 'pnpm test' } });
  click('permissions.save');
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(permissions.reviewTools).toEqual(['bash:pnpm test']);
  expect(permissions.askTools).toEqual([]);
});

it('uses manual prompts for inherited and project review rules and resets only the selected override', async () => {
  const local = { allowedTools: [], askTools: [], reviewTools: ['write_file'], disallowedTools: [] };
  Object.assign(permissions, { mode: 'default', reviewTools: ['read_file'], projectRules: { '/work/demo': local } });
  await open();
  select('permissions.ruleProject', '/work/demo');
  const control = (name: string) => screen.getByRole('combobox', { name: 'permissions.tools.' + name }) as HTMLSelectElement;
  expect(control('read_file').selectedOptions[0].textContent).toBe('permissions.decision.prompt');
  expect(control('write_file').value).toBe('askTools');
  select('permissions.tools.write_file', 'default');
  await waitFor(() => expect(writes()).toEqual([{
    projectKey: '/work/demo', previousProjectRules: local, ...local, reviewTools: [],
  }]));
});

it('retains the draft when the composer switches from model review to manual approval', async () => {
  Object.assign(permissions, { mode: 'autoReview' });
  await open();
  click('permissions.newRule');
  fireEvent.change(screen.getByLabelText('permissions.command'), { target: { value: 'npm run build' } });
  select('permissions.policy', 'reviewTools');
  Object.assign(permissions, { mode: 'default' });
  fireEvent(window, new Event('pilotdeck-settings-changed'));
  await waitFor(() => expect((screen.getByLabelText('permissions.policy') as HTMLSelectElement).value).toBe('askTools'));
  expect(screen.getByDisplayValue('npm run build')).toBeTruthy();
  expect(writes()).toEqual([]);
  click('permissions.save');
  await waitFor(() => expect(permissions.askTools).toEqual(['bash:npm run build']));
  expect(permissions.reviewTools).toBeUndefined();
});

it('gives the model pool link a destination without enabling review', async () => {
  await open();
  const model = screen.getByLabelText('permissions.approvalModel');
  expect(model.closest('[data-model-reference="approval.model"]')).toBeTruthy();
  expect(writes()).toEqual([]);
});
