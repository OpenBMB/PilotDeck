// @vitest-environment jsdom
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FolderBrowserModal from './FolderBrowserModal';
import type { FolderBrowserSource } from '../types';

const mocks = vi.hoisted(() => ({
  language: 'zh-CN',
  browseFilesystemFolders: vi.fn(),
  createFolderInFilesystem: vi.fn(),
}));

vi.mock('../../auth/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));

vi.mock('react-i18next', async () => {
  const enCommon = (await import('../../../i18n/locales/en/common.json')).default as Record<string, unknown>;
  const zhCommon = (await import('../../../i18n/locales/zh-CN/common.json')).default as Record<string, unknown>;
  const lookupTranslation = (resources: Record<string, unknown>, key: string) => {
    const value = key.split('.').reduce<unknown>(
      (current, segment) => (current && typeof current === 'object' ? (current as Record<string, unknown>)[segment] : undefined),
      resources,
    );
    return typeof value === 'string' ? value : key;
  };
  const t = (key: string) => lookupTranslation(mocks.language === 'zh-CN' ? zhCommon : enCommon, key);

  return {
    useTranslation: () => ({
      t,
      i18n: { language: mocks.language, changeLanguage: vi.fn() },
    }),
  };
});

vi.mock('../data/workspaceApi', () => ({
  browseFilesystemFolders: mocks.browseFilesystemFolders,
  createFolderInFilesystem: mocks.createFolderInFilesystem,
}));

describe('remote folder browsing', () => {
  beforeEach(() => { localStorage.clear(); mocks.language = 'zh-CN'; });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  const fixture = (): FolderBrowserSource => ({
    key: 'ssh:fixture', label: 'Synthetic Linux',
    browse: vi.fn(async path => {
      if (path === '/missing') throw new Error('No such file');
      return { path: path === '~' ? '/home/test' : path, suggestions: path === '~' || path === '/home/test' ? [
        { name: 'project', path: '/home/test/project', type: 'directory' as const },
        { name: 'README.md', path: '/home/test/README.md', type: 'file' as const, size: 12 },
        { name: '.hidden', path: '/home/test/.hidden', type: 'file' as const },
      ] : [] };
    }),
    createFolder: vi.fn(async path => path),
    preview: vi.fn(async path => ({ path, name: 'README.md', size: 12, kind: 'text' as const, content: 'Remote preview content' })),
  });
  it('creates and selects the canonical SSH directory once without browsing it again', async () => {
    const source = fixture(), selected = vi.fn(), close = vi.fn();
    let finish!: (path: string) => void;
    source.createFolder = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect onClose={close} onFolderSelected={selected} />);
    await screen.findByRole('button', { name: 'project' });
    fireEvent.click(screen.getByRole('button', { name: '新建文件夹' }));
    const field = screen.getByRole('textbox', { name: '新文件夹名称' });
    const confirm = screen.getByRole('button', { name: '使用此文件夹' }) as HTMLButtonElement;
    expect(screen.queryByRole('button', { name: '创建' })).toBeNull();
    expect(confirm.disabled).toBe(true);
    fireEvent.change(field, { target: { value: '  测试 1  ' } });
    expect(document.querySelector('[data-current-path]')?.textContent).toBe('/home/test/测试 1');
    expect(fireEvent.keyDown(field, { key: 'Enter', isComposing: true })).toBe(false);
    expect(source.createFolder).not.toHaveBeenCalled();
    fireEvent.click(confirm);
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).not.toHaveBeenCalled();
    expect(source.createFolder).toHaveBeenCalledOnce();
    expect(source.createFolder).toHaveBeenCalledWith('/home/test/测试 1');
    expect(selected).not.toHaveBeenCalled();
    await act(async () => { finish('/srv/测试 1'); });
    expect(selected).toHaveBeenCalledOnce();
    expect(selected).toHaveBeenCalledWith('/srv/测试 1', true);
    expect(source.browse).not.toHaveBeenCalledWith('/srv/测试 1');
    expect(mocks.createFolderInFilesystem).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('pilotdeck.folder-picker.v1:1:ssh:fixture')!).recent).toEqual(['/srv/测试 1']);
  });

  it('keeps the name editable on collisions and connection errors, never choosing the parent', async () => {
    const source = fixture(), selected = vi.fn();
    source.createFolder = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce('/home/test/ok');
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} />);
    await screen.findByRole('button', { name: 'project' });
    fireEvent.click(screen.getByRole('button', { name: '新建文件夹' }));
    const field = screen.getByRole('textbox', { name: '新文件夹名称' }) as HTMLInputElement;
    const confirm = () => {
      const button = screen.getByRole('button', { name: '使用此文件夹' });
      button.focus();
      fireEvent.click(button);
    };
    fireEvent.change(field, { target: { value: 'project' } });
    confirm();
    expect((await screen.findByRole('alert')).textContent).toContain('同名');
    expect(source.createFolder).toHaveBeenCalledWith('/home/test/project');
    expect(selected).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'unlisted' } });
    confirm();
    expect((await screen.findByRole('alert')).textContent).toContain('同名');
    expect(field.value).toBe('unlisted');
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'ok' } });
    confirm();
    expect((await screen.findByRole('alert')).textContent).toBe('创建文件夹失败');
    expect(field.value).toBe('ok');
    expect(document.activeElement).toBe(field);
    expect(selected).not.toHaveBeenCalled();
    confirm();
    await waitFor(() => expect(selected).toHaveBeenCalledWith('/home/test/ok', false));
  });

  it('can reuse a name removed on the server since the last directory listing', async () => {
    const source = fixture(), selected = vi.fn();
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} />);
    await screen.findByRole('button', { name: 'project' });
    fireEvent.click(screen.getByRole('button', { name: '新建文件夹' }));
    fireEvent.change(screen.getByRole('textbox', { name: '新文件夹名称' }), { target: { value: 'project' } });
    fireEvent.click(screen.getByRole('button', { name: '使用此文件夹' }));
    expect(source.createFolder).toHaveBeenCalledWith('/home/test/project');
    await waitFor(() => expect(selected).toHaveBeenCalledWith('/home/test/project', false));
  });

  it('discards late SSH creation results when the selected connection changes', async () => {
    const source = fixture(), selected = vi.fn();
    let finish!: (path: string) => void;
    source.createFolder = vi.fn(() => new Promise<string>(resolve => { finish = resolve; }));
    const picker = (target: FolderBrowserSource) => <FolderBrowserModal isOpen source={target} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} />;
    const { rerender } = render(picker(source));
    await screen.findByRole('button', { name: 'project' });
    fireEvent.click(screen.getByRole('button', { name: '新建文件夹' }));
    fireEvent.change(screen.getByRole('textbox', { name: '新文件夹名称' }), { target: { value: 'late' } });
    fireEvent.click(screen.getByRole('button', { name: '使用此文件夹' }));
    rerender(picker({ ...fixture(), key: 'ssh:next' }));
    await act(async () => { finish('/home/test/late'); });
    expect(selected).not.toHaveBeenCalled();
    expect(localStorage.getItem('pilotdeck.folder-picker.v1:1:ssh:fixture')).toBeNull();
  });

  it('loads another remote page without replacing the first or duplicating entries', async () => {
    const source = fixture();
    source.browse = vi.fn(async (path, offset) => {
      const item = { path: '/home/demo', name: 'demo', type: 'directory' as const };
      if (path === '/') return { path, suggestions: [] };
      return { path: '/home', suggestions: offset ? [item, { name: 'more', path: '/home/more' }] : [item],
        nextOffset: offset ? undefined : 500 };
    });
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: '加载更多条目' }));
    expect(await screen.findByRole('button', { name: 'more' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'demo' })).toHaveLength(1);
    expect(source.browse).toHaveBeenCalledWith('/home', 500);
    expect(screen.queryByRole('button', { name: '加载更多条目' })).toBeNull();
  });
  it('opens a known remote path even if its parent and home cannot be listed', async () => {
    const source = fixture();
    source.browse = vi.fn(async path => {
      if (path !== '/home/test/project') throw new Error('Directory unavailable');
      return { path, suggestions: [] };
    });
    render(<FolderBrowserModal isOpen source={source} initialPath="/home/test/project" autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={vi.fn()} />);
    await screen.findByRole('region', { name: '/home/test/project' });
    expect(source.browse).not.toHaveBeenCalledWith('~');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('lists files, previews their contents and confirms the directory instead of the file', async () => {
    const source = fixture(), selected = vi.fn();
    localStorage.setItem('pilotdeck.folder-picker.v1:1', JSON.stringify({ recent: ['/local-only'] }));
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} />);
    fireEvent.click(await screen.findByRole('button', { name: 'README.md' }));
    expect(await screen.findByText('Remote preview content')).toBeTruthy();
    expect(source.preview).toHaveBeenCalledWith('/home/test/README.md');
    expect(source.browse).not.toHaveBeenCalledWith('/local-only');
    expect(screen.queryByRole('button', { name: '.hidden' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '使用此文件夹' }));
    expect(selected).toHaveBeenCalledWith('/home/test', false);
    expect(mocks.browseFilesystemFolders).not.toHaveBeenCalled();
  });
  it('keeps path and listing consistent and disables selection after an invalid address', async () => {
    const source = fixture(), selected = vi.fn();
    render(<FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} />);
    await screen.findByRole('button', { name: 'README.md' });
    fireEvent.click(screen.getByRole('button', { name: '输入文件夹路径' }));
    const address = screen.getByRole('textbox', { name: '输入文件夹路径' });
    fireEvent.change(address, { target: { value: '/missing' } }); fireEvent.keyDown(address, { key: 'Enter' });
    await screen.findByRole('alert');
    expect(document.querySelector('[data-current-path]')?.textContent).toBe('/home/test');
    expect((screen.getByRole('button', { name: '使用此文件夹' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'project' }));
    await screen.findByRole('region', { name: '/home/test/project' });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '使用此文件夹' }));
    expect(selected).toHaveBeenCalledWith('/home/test/project', false);
  });
});

describe('canonical remote directory navigation', () => {
  beforeEach(() => { localStorage.clear(); mocks.language = 'en'; });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  const renderPicker = () => {
    const directories: Record<string, string[]> = {
      '/': ['home', 'workspace', 'root-link'],
      '/home': ['test'],
      '/home/test': [],
      '/workspace': ['alpha', 'beta', 'back-to-root', 'self'],
      '/workspace/alpha': [],
      '/workspace/beta': [],
    };
    const aliases: Record<string, string> = { '~': '/home/test', '/root-link': '/', '/workspace/back-to-root': '/', '/workspace/self': '/workspace' };
    const source: FolderBrowserSource = {
      key: 'ssh:navigation', label: 'Synthetic Linux',
      browse: vi.fn(async requested => {
        const path = aliases[requested] ?? requested;
        return { path, suggestions: directories[path].map(name => ({ name, path: `${path === '/' ? '' : path}/${name}`, type: 'directory' as const })) };
      }),
      createFolder: vi.fn(), preview: vi.fn(),
    };
    const selected = vi.fn();
    render(<StrictMode><FolderBrowserModal isOpen source={source} autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={selected} /></StrictMode>);
    return selected;
  };
  const expectColumns = async (paths: string[]) => waitFor(() => {
    expect(Array.from(document.querySelectorAll('.folder-picker-column'), column => column.getAttribute('aria-label'))).toEqual(paths);
    expect(document.querySelector('[data-current-path]')?.textContent).toBe(paths.at(-1));
    expect(document.querySelector('.folder-picker-columns')?.getAttribute('aria-busy')).toBe('false');
  });
  const open = (column: string, name: string) => fireEvent.click(within(screen.getByRole('region', { name: column })).getByRole('button', { name }));

  it('replaces sibling columns and keeps root, home and history navigation stable', async () => {
    const selected = renderPicker();
    await expectColumns(['/home', '/home/test']);
    for (let repeat = 0; repeat < 3; repeat++) {
      fireEvent.click(screen.getByRole('button', { name: 'File system' }));
      await expectColumns(['/']);
      open('/', 'workspace'); await expectColumns(['/', '/workspace']);
      open('/workspace', 'alpha'); await expectColumns(['/', '/workspace', '/workspace/alpha']);
      open('/workspace', 'beta'); await expectColumns(['/', '/workspace', '/workspace/beta']);
      expect(screen.queryByRole('region', { name: '/workspace/alpha' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      await expectColumns(['/workspace', '/workspace/alpha']);
      fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
      await expectColumns(['/workspace', '/workspace/beta']);
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await expectColumns(['/home', '/home/test']);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Use this folder' }));
    expect(selected).toHaveBeenCalledWith('/home/test', false);
  });

  it('collapses aliases to the current or an ancestor directory without duplicate columns', async () => {
    renderPicker(); await expectColumns(['/home', '/home/test']);
    fireEvent.click(screen.getByRole('button', { name: 'File system' }));
    await expectColumns(['/']);
    for (let repeat = 0; repeat < 3; repeat++) {
      open('/', 'root-link'); await expectColumns(['/']);
      open('/', 'workspace'); await expectColumns(['/', '/workspace']);
      open('/workspace', 'self'); await expectColumns(['/', '/workspace']);
      open('/workspace', 'alpha'); await expectColumns(['/', '/workspace', '/workspace/alpha']);
      open('/workspace', 'back-to-root'); await expectColumns(['/']);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await expectColumns(['/home', '/home/test']);
  });
});

describe('FolderBrowserModal', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.language = 'zh-CN';
    mocks.browseFilesystemFolders.mockImplementation(async (path: string) => path !== '~' && path !== 'C:\\Users\\wukai' ? { path, suggestions: [] } : ({
      path: 'C:\\Users\\wukai',
      suggestions: [{ name: 'Desktop', path: 'C:\\Users\\wukai\\Desktop' }],
    }));
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders Chinese copy when the interface language is zh-CN', async () => {
    render(
      <FolderBrowserModal
        isOpen
        autoAdvanceOnSelect={false}
        onClose={vi.fn()}
        onFolderSelected={vi.fn()}
      />,
    );

    expect(await screen.findByRole('heading', { name: '选择文件夹' })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Desktop' })[0]).toBeTruthy();
    });
    expect(screen.getByText('路径：')).toBeTruthy();
    expect(screen.getByRole('button', { name: '取消' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '使用此文件夹' })).toBeTruthy();
  });

  it('renders English copy when the interface language is en', async () => {
    mocks.language = 'en';
    render(
      <FolderBrowserModal
        isOpen
        autoAdvanceOnSelect={false}
        onClose={vi.fn()}
        onFolderSelected={vi.fn()}
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Select Folder' })).toBeTruthy();
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Desktop' })[0]).toBeTruthy();
    });
    expect(screen.getByText('Path:')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Use this folder' })).toBeTruthy();
  });
});


describe('folder navigation', () => {
  const child = (name: string) => ({ name, path: '/home/' + name });
  const renderPicker = (initialPath?: string) => {
    const selected = vi.fn();
    render(<StrictMode><FolderBrowserModal isOpen initialPath={initialPath} autoAdvanceOnSelect onClose={vi.fn()} onFolderSelected={selected} /></StrictMode>);
    return selected;
  };
  beforeEach(() => {
    localStorage.clear(); mocks.language = 'en';
    mocks.browseFilesystemFolders.mockImplementation(async (path: string) => ({path: path === '~' ? '/home' : path, suggestions: path === '~' || path === '/home' ? [child('Alpha'), child('Beta'), child('.hidden')] : []}));
  });
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('initializes an explicit path under StrictMode without user navigation', async () => {
    const selected = renderPicker('/home/Beta');
    await screen.findByRole('region', { name: '/home/Beta' });
    fireEvent.click(screen.getByRole('button', { name: 'Use this folder' }));
    expect(selected).toHaveBeenCalledWith('/home/Beta', true);
  });
  it('keeps the parent column and selects only on confirmation', async () => {
    const selected = renderPicker();
    fireEvent.click(await screen.findByRole('button', {name: 'Alpha'}));
    await screen.findByRole('region', {name: '/home/Alpha'});
    expect(screen.getByRole('button', {name: 'Beta'})).toBeTruthy();
    expect(selected).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Use this folder'}));
    expect(selected).toHaveBeenCalledWith('/home/Alpha', true);
    expect(JSON.parse(localStorage.getItem('pilotdeck.folder-picker.v1:1')!).recent).toEqual(['/home/Alpha']);
  });
  it('filters just the current directory and reveals hidden folders', async () => {
    renderPicker(); await screen.findByRole('button', {name: 'Alpha'});
    fireEvent.change(screen.getByRole('textbox', {name: 'Filter this folder'}), {target:{value:'beta'}});
    expect(screen.queryByRole('button', {name:'Alpha'})).toBeNull();
    expect(screen.getByRole('button', {name:'Beta'})).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', {name: 'Filter this folder'}), {target:{value:''}});
    expect(screen.queryByRole('button', {name:'.hidden'})).toBeNull();
    fireEvent.click(screen.getByRole('button', {name:'Show hidden folders'}));
    expect(screen.getByRole('button', {name:'.hidden'})).toBeTruthy();
  });
  it('ignores a late response when another sibling was opened', async () => {
    let resolveAlpha!: (value: unknown) => void;
    const normal = mocks.browseFilesystemFolders.getMockImplementation()!;
    mocks.browseFilesystemFolders.mockImplementation((path: string) => path === '/home/Alpha' ? new Promise(resolve => {resolveAlpha = resolve;}) : normal(path));
    const selected = renderPicker();
    fireEvent.click(await screen.findByRole('button', {name:'Alpha'}));
    fireEvent.click(screen.getByRole('button', {name:'Beta'}));
    await screen.findByRole('region', {name:'/home/Beta'});
    resolveAlpha({path:'/home/Alpha',suggestions:[]});
    await waitFor(() => expect(screen.queryByRole('region', {name:'/home/Alpha'})).toBeNull());
    fireEvent.click(screen.getByRole('button', {name:'Use this folder'}));
    expect(selected).toHaveBeenCalledWith('/home/Beta', true);
  });
  it('supports address jumps and history without recursive requests', async () => {
    renderPicker(); await screen.findByRole('button', {name:'Alpha'});
    fireEvent.click(screen.getByRole('button', {name:'Enter folder path'}));
    const address = screen.getByRole('textbox', {name:'Enter folder path'});
    fireEvent.change(address,{target:{value:'/home/Beta'}});fireEvent.keyDown(address,{key:'Enter'});
    await screen.findByRole('region', {name:'/home/Beta'});
    fireEvent.click(screen.getByRole('button', {name:'Back'}));
    await waitFor(() => expect(screen.queryByRole('region', {name:'/home/Beta'})).toBeNull());
    fireEvent.click(screen.getByRole('button', {name:'Forward'}));
    await screen.findByRole('region', {name:'/home/Beta'});
    expect(mocks.browseFilesystemFolders.mock.calls.filter(([p]) => p === '/home/Beta')).toHaveLength(1);
  });
  it('falls back to home when a remembered directory no longer exists', async () => {
    localStorage.setItem('pilotdeck.folder-picker.v1:1', JSON.stringify({recent:['/missing']}));
    const normal=mocks.browseFilesystemFolders.getMockImplementation()!;
    mocks.browseFilesystemFolders.mockImplementation((path:string) => path === '/missing' ? Promise.reject(Error('missing')) : normal(path));
    renderPicker();await screen.findByRole('button',{name:'Alpha'});
    expect(screen.getByRole('button',{name:'Use this folder'}).hasAttribute('disabled')).toBe(false);
  });
});


describe('folder creation and keyboard interaction', () => {
  beforeEach(() => {
    localStorage.clear(); mocks.language='en';
    mocks.browseFilesystemFolders.mockImplementation(async (path:string) => ({path:path==='~'?'/home':path,suggestions:(path==='~'||path==='/home')?[{name:'Parent',path:'/home/Parent'}]:[]}));
  });
  afterEach(() => {cleanup();vi.clearAllMocks();});
  it('opens a child with the keyboard and keeps focus inside the browser', async () => {
    render(<FolderBrowserModal isOpen autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={vi.fn()} />);
    const parent=await screen.findByRole('button',{name:'Parent'});parent.focus();fireEvent.keyDown(parent,{key:'ArrowRight'});
    const child=await screen.findByRole('region',{name:'/home/Parent'});
    await waitFor(()=>expect(document.activeElement).toBe(child));
  });
  it('uses the same button to create and select a child, blocking invalid names', async () => {
    mocks.createFolderInFilesystem.mockResolvedValue('/home/New folder');
    const select = vi.fn();
    render(<FolderBrowserModal isOpen autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={select} />);
    await screen.findByRole('button', { name: 'Parent' });
    fireEvent.click(screen.getByRole('button', { name: 'Create new folder' }));
    const input = screen.getByRole('textbox', { name: 'New folder name' });
    const confirm = screen.getByRole('button', { name: 'Use this folder' }) as HTMLButtonElement;
    for (const value of ['', '   ', '.', '..', 'a/b', 'a\\b']) {
      fireEvent.change(input, { target: { value } });
      expect(confirm.disabled).toBe(true);
      fireEvent.click(confirm);
    }
    expect(select).not.toHaveBeenCalled();
    expect(mocks.createFolderInFilesystem).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'New folder' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(select).toHaveBeenCalledWith('/home/New folder', false));
    expect(mocks.createFolderInFilesystem).toHaveBeenCalledWith('/home/New folder');
  });
  it('cancels only the draft on Escape or × and clears it on navigation', async () => {
    const close = vi.fn(), select = vi.fn();
    render(<FolderBrowserModal isOpen autoAdvanceOnSelect={false} onClose={close} onFolderSelected={select} />);
    await screen.findByRole('button', { name: 'Parent' });
    const draft = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create new folder' }));
      const input = screen.getByRole('textbox', { name: 'New folder name' });
      fireEvent.change(input, { target: { value: 'Draft' } });
      return input;
    };
    const trigger = screen.getByRole('button', { name: 'Create new folder' });
    fireEvent.keyDown(draft(), { key: 'Escape' });
    expect(document.activeElement).toBe(trigger);
    expect(close).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox', { name: 'New folder name' })).toBeNull();
    fireEvent.click(within(draft().closest('form')!).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(trigger);
    expect(document.querySelector('[data-current-path]')?.textContent).toBe('/home');
    draft();
    fireEvent.click(screen.getByRole('button', { name: 'Parent' }));
    await screen.findByRole('region', { name: '/home/Parent' });
    expect(screen.queryByRole('textbox', { name: 'New folder name' })).toBeNull();
    expect(mocks.createFolderInFilesystem).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Use this folder' }));
    expect(select).toHaveBeenCalledWith('/home/Parent', false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(close).toHaveBeenCalledOnce();
  });
  it('still enters the created folder when choosing a file', async () => {
    mocks.createFolderInFilesystem.mockResolvedValue('/home/New folder');
    const select = vi.fn();
    render(<FolderBrowserModal isOpen selectFile autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={select} />);
    await screen.findByRole('button', { name: 'Parent' });
    fireEvent.click(screen.getByRole('button', { name: 'Create new folder' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'New folder name' }), { target: { value: 'New folder' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await screen.findByRole('region', { name: '/home/New folder' });
    expect(mocks.createFolderInFilesystem).toHaveBeenCalledWith('/home/New folder');
    expect(select).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Use this file' }).hasAttribute('disabled')).toBe(true);
  });
  it('does not allow selecting the synthetic Windows drive root', async () => {
    mocks.browseFilesystemFolders.mockResolvedValue({path:'/',rootsPath:'/',suggestions:[{name:'C:',path:'C:\\',type:'drive'}]});
    render(<FolderBrowserModal isOpen autoAdvanceOnSelect={false} onClose={vi.fn()} onFolderSelected={vi.fn()} />);
    await screen.findByRole('button',{name:'C:'});
    expect(screen.getByRole('button',{name:'Use this folder'}).hasAttribute('disabled')).toBe(true);
  });
});
