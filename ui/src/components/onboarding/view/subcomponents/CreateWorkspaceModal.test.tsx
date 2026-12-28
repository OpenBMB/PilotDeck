// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateWorkspaceModal from './CreateWorkspaceModal';
const { get, post, put, remove, createWorkspace, browse } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), remove: vi.fn(), createWorkspace: vi.fn(), browse: vi.fn() }));
vi.mock('../../../../utils/api', () => ({ api: { get, post, put, delete: remove, createWorkspace } }));
vi.mock('react-i18next', async () => {
  const zh = (await import('../../../../i18n/locales/zh-CN/common.json')).default;
  return { useTranslation: () => ({ t: (key: string, vars: Record<string, string> = {}) => {
    const value = key.split('.').reduce<any>((v, k) => v?.[k], zh) || key;
    return value.replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => vars[k] || '');
  } }) };
});
vi.mock('../../../ui/useFloatingPanel', async () => {
  const { useRef } = await import('react');
  return { useFloatingPanel: () => ({ panelRef: useRef(null), style: {} }) };
});
vi.mock('../../../project-creation-wizard/components/FolderBrowserModal', () => ({
  default: (props: any) => { browse(props); return props.isOpen ? <button onClick={() => props.onFolderSelected(props.source ? '/srv/project' : '/local/project')}>Use fixture folder</button> : null; },
}));
const response = (value: unknown) => Promise.resolve({ ok: true, json: async () => value });
beforeEach(() => {
  get.mockImplementation(() => response({ connections: [{ id: 'server', name: 'Test Linux', host: 'example.test' }] }));
  post.mockImplementation(() => response({ project: { name: 'registered', location: { kind: 'ssh', rootPath: '/srv/project' } } }));
  createWorkspace.mockImplementation(() => response({ project: { name: 'local' } }));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); delete window.pilotdeckDesktop; delete window.refreshProjects; });
describe('project location selection', () => {
  it('keeps local project creation available when the host response is malformed', async () => {
    get.mockImplementation(() => response({}));
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    expect(await screen.findByTitle('Invalid SSH connections response.')).toBeTruthy();
    expect(screen.getByRole('menuitemradio', { name: '此电脑' })).toBeTruthy();
  });
  const manage = async () => {
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: '管理 Test Linux' }));
  };
  it('edits the selected connection without creating a new ID or opening the folder picker', async () => {
    const refresh = vi.fn(); window.refreshProjects = refresh;
    put.mockImplementation((_url, value) => response({ ...value, id: 'server' }));
    render(<CreateWorkspaceModal onClose={vi.fn()} />); await manage();
    fireEvent.click(screen.getByRole('menuitem', { name: '编辑' }));
    expect((screen.getByLabelText('主机名') as HTMLInputElement).value).toBe('example.test');
    fireEvent.change(screen.getByLabelText('显示名称'), { target: { value: 'Renamed Linux' } });
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await screen.findByText('在 Renamed Linux 上添加文件夹');
    expect(put).toHaveBeenCalledWith('/remote/connections/server', { name: 'Renamed Linux', host: 'example.test' });
    expect(post).not.toHaveBeenCalled(); expect(refresh).toHaveBeenCalled();
    expect(browse.mock.lastCall?.[0].isOpen).toBe(false);
  });
  it('selects only a private key path; cancel preserves it and clear returns to default SSH authentication', async () => {
    const pick = vi.fn().mockResolvedValueOnce('/home/test/.ssh/id_ed25519').mockResolvedValueOnce(null);
    window.pilotdeckDesktop = { pickSshIdentity: pick } as any;
    put.mockImplementation((_url, value) => response({ ...value, id: 'server' }));
    render(<CreateWorkspaceModal onClose={vi.fn()} />); await manage(); fireEvent.click(screen.getByRole('menuitem', { name: '编辑' }));
    fireEvent.click(screen.getByRole('button', { name: '选择文件…' }));
    await waitFor(() => expect((screen.getByLabelText(/SSH 私钥文件/) as HTMLInputElement).value).toBe('/home/test/.ssh/id_ed25519'));
    fireEvent.click(screen.getByRole('button', { name: '选择文件…' }));
    await waitFor(() => expect(pick).toHaveBeenCalledTimes(2));
    expect((screen.getByLabelText(/SSH 私钥文件/) as HTMLInputElement).value).toBe('/home/test/.ssh/id_ed25519');
    fireEvent.click(screen.getByRole('button', { name: '清除私钥路径' }));
    expect((screen.getByLabelText(/SSH 私钥文件/) as HTMLInputElement).value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: '保存修改' }));
    await waitFor(() => expect(put).toHaveBeenCalledWith('/remote/connections/server', { name: 'Test Linux', host: 'example.test' }));
    expect(document.querySelector('input[type=file]')).toBeNull();
  });
  it('shows projects blocking deletion and keeps the connection available', async () => {
    remove.mockResolvedValue({ ok: false, json: async () => ({ code: 'CONNECTION_IN_USE', projects: [{ name: 'Application', rootPath: '/srv/app' }] }) });
    render(<CreateWorkspaceModal onClose={vi.fn()} />); await manage(); fireEvent.click(screen.getByRole('menuitem', { name: '删除连接' }));
    expect(remove).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: '删除连接' }));
    await screen.findByText('/srv/app');
    expect((screen.getByRole('button', { name: '删除连接' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '取消' })); await manage();
    expect(screen.getByRole('menuitemradio', { name: /Test Linux/ })).toBeTruthy();
  });
  it('deletes an unreferenced selected host and resets its source to this computer', async () => {
    remove.mockImplementation(() => response({ deleted: true }));
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' })); fireEvent.click(await screen.findByRole('menuitemradio', { name: /Test Linux/ }));
    await manage(); fireEvent.click(screen.getByRole('menuitem', { name: '删除连接' })); fireEvent.click(screen.getByRole('button', { name: '删除连接' }));
    await screen.findByText('在 此电脑 上添加文件夹');
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    expect(screen.queryByRole('menuitemradio', { name: /Test Linux/ })).toBeNull();
  });
  it('keeps a newly connected server when the initial host list arrives late', async () => {
    const pickFolder = vi.fn();
    window.pilotdeckDesktop = { pickFolder } as never;
    let finishLoading!: (value: unknown) => void;
    get.mockImplementation(() => new Promise(resolve => { finishLoading = resolve; }));
    post.mockImplementation((url: string) => response(url === '/remote/connections'
      ? { id: 'new-server', name: 'New Linux', host: 'new.example.test' }
      : { connected: true }));
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '添加远程主机' }));
    fireEvent.change(screen.getByLabelText('主机名'), { target: { value: 'new.example.test' } });
    fireEvent.click(screen.getByRole('button', { name: '连接并添加' }));
    await screen.findByText('Use fixture folder');
    await act(async () => { finishLoading({ ok: true, json: async () => ({ connections: [] }) }); });
    expect(pickFolder).not.toHaveBeenCalled();
    expect(browse.mock.lastCall?.[0].source.key).toBe('ssh:new-server');
    expect(browse.mock.lastCall?.[0].isOpen).toBe(true);
  });
  it('tracks automatic names, preserves edits and keeps the selection on native cancellation', async () => {
    const pickFolder = vi.fn().mockResolvedValueOnce('C:\\work\\项目 A').mockResolvedValueOnce(null)
      .mockResolvedValueOnce('D:\\work\\B').mockResolvedValueOnce('D:\\work\\C');
    window.pilotdeckDesktop = { pickFolder } as never;
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    const name = screen.getByLabelText('项目名称') as HTMLInputElement;
    expect(screen.getByText('在 此电脑 上添加文件夹')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    await screen.findByText('C:\\work\\项目 A');
    expect(name.value).toBe('项目 A');
    const change = () => fireEvent.click(screen.getByRole('button', { name: '更换文件夹' }));
    await act(async () => { change(); });
    expect(pickFolder).toHaveBeenLastCalledWith('C:\\work\\项目 A');
    expect(screen.getByText('C:\\work\\项目 A')).toBeTruthy();
    expect(screen.queryByText('Use fixture folder')).toBeNull();
    change();
    await screen.findByText('D:\\work\\B');
    expect(name.value).toBe('B');
    fireEvent.change(name, { target: { value: 'Custom' } });
    change();
    await screen.findByText('D:\\work\\C');
    expect(name.value).toBe('Custom');
    fireEvent.click(screen.getByRole('button', { name: '创建项目' }));
    await waitFor(() => expect(createWorkspace).toHaveBeenCalledWith({ workspaceType: 'existing', path: 'D:\\work\\C', displayName: 'Custom' }));
    expect(post).not.toHaveBeenCalled();
  });
  it('returns keyboard focus to the trigger after native selection or cancellation', async () => {
    let finish!: (result: string | null) => void;
    const pickFolder = vi.fn(() => {
      // A native dialog takes keyboard focus away from the renderer.
      (document.activeElement as HTMLElement).blur();
      return new Promise<string | null>(resolve => { finish = resolve; });
    });
    window.pilotdeckDesktop = { pickFolder } as never;
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    for (const result of ['/work/demo', null]) {
      const trigger = screen.getByRole('button', { name: result ? '添加文件夹' : '更换文件夹' });
      trigger.focus();
      fireEvent.click(trigger);
      expect(trigger.hasAttribute('disabled')).toBe(true);
      await act(async () => { finish(result); });
      expect(document.activeElement).toBe(screen.getByRole('button', { name: '更换文件夹' }));
    }
  });
  it('never sends SSH paths to the native picker, even when changing a selected folder', async () => {
    const pickFolder = vi.fn();
    window.pilotdeckDesktop = { pickFolder } as never;
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: /Test Linux/ }));
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    fireEvent.click(screen.getByText('Use fixture folder'));
    fireEvent.click(screen.getByRole('button', { name: '更换文件夹' }));
    expect(browse.mock.lastCall?.[0]).toMatchObject({ isOpen: true, source: { key: 'ssh:server' }, initialPath: '/srv/project' });
    expect(pickFolder).not.toHaveBeenCalled();
  });
  it('opens the local browser on native failure and accepts its selection', async () => {
    window.pilotdeckDesktop = { pickFolder: vi.fn().mockRejectedValue(new Error('Unavailable')) } as never;
    render(<CreateWorkspaceModal onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    fireEvent.click(await screen.findByText('Use fixture folder'));
    expect(screen.getByText('/local/project')).toBeTruthy();
  });
  it('uses one location menu and preserves folder selections independently per host', async () => {
    const created = vi.fn(); render(<CreateWorkspaceModal onClose={vi.fn()} onProjectCreated={created} />);
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    fireEvent.click(screen.getByText('Use fixture folder'));
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(await screen.findByRole('menuitemradio', { name: /Test Linux/ }));
    expect((screen.getByRole('button', { name: '创建项目' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    expect(browse.mock.lastCall?.[0].source.key).toBe('ssh:server');
    fireEvent.click(screen.getByText('Use fixture folder'));
    fireEvent.change(screen.getByLabelText('项目名称'), { target: { value: 'Remote application' } });
    fireEvent.click(screen.getByRole('button', { name: '创建项目' }));
    await waitFor(() => expect(created).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/remote/projects', { connectionId: 'server', path: '/srv/project', name: 'Remote application' });
    expect(createWorkspace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: '此电脑' }));
    expect(screen.getByText('/local/project')).toBeTruthy();
  });
  it('registers the chosen local folder with its display name', async () => {
    render(<CreateWorkspaceModal onClose={vi.fn()} onProjectCreated={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '添加文件夹' }));
    fireEvent.click(screen.getByText('Use fixture folder'));
    fireEvent.change(screen.getByLabelText('项目名称'), { target: { value: 'Local application' } });
    fireEvent.click(screen.getByRole('button', { name: '创建项目' }));
    await waitFor(() => expect(createWorkspace).toHaveBeenCalledWith({ workspaceType: 'existing', path: '/local/project', displayName: 'Local application' }));
    expect(post).not.toHaveBeenCalled();
  });
  it('opens SSH setup from the menu and goes back without closing project creation', async () => {
    const close = vi.fn(); render(<CreateWorkspaceModal onClose={close} />);
    fireEvent.click(screen.getByRole('button', { name: '选择项目位置' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '添加远程主机' }));
    expect(screen.getByRole('heading', { name: '添加 SSH 连接' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '返回' }));
    expect(screen.getByRole('heading', { name: '创建项目' })).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });
});
