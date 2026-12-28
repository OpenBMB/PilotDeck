import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project, ProjectSession } from '../../types/app';
import { renderReview as render, reviewI18n } from './reviewTestUtils';
import { ChatReviewProvider, type GitEntry } from './ChatReviewContext';
import ChatReviewSidePanel from './ChatReviewSidePanel';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('../../utils/api', () => ({ authenticatedFetch: mocks.fetch }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it.each([
  ['Windows drive', 'c:\\repo\\Subproject', 'C:/Repo', 'subproject/Report.txt'],
  ['Windows UNC', '\\\\SERVER\\Share\\Repo\\Subproject', '//server/share/repo', 'subproject/Report.txt'],
  ['POSIX', '/repo/subproject', '/repo', 'subproject/report.txt'],
  ['repository root', 'c:\\REPO', 'C:/Repo', 'Report.txt'],
])('preselects the round files using Git filenames in a %s workspace', async (_label, workspace, repository, file) => {
  renderRepository([untracked(file), untracked('unrelated.txt')], { workspace, repository, changed: 'report.txt' });
  const selected = await screen.findByLabelText(`选择未暂存文件 ${file}`) as HTMLInputElement;
  await waitFor(() => expect(selected.checked).toBe(true));
  expect((screen.getByLabelText('选择未暂存文件 unrelated.txt') as HTMLInputElement).checked).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: '暂存所选' }));
  await waitFor(() => expect(operations()).toMatchObject([{ operation: 'stage', files: [file] }]));
});

it('keeps manual selections across fresh status/checkpoint responses, drops missing files, and stages the chosen files', async () => {
  const fixture = renderRepository([untracked('round.txt'), untracked('manual.txt')], { changed: 'round.txt' });
  const round = await screen.findByLabelText('选择未暂存文件 round.txt') as HTMLInputElement;
  await waitFor(() => expect(round.checked).toBe(true));
  fireEvent.click(round); fireEvent.click(screen.getByLabelText('选择未暂存文件 manual.txt'));
  fireEvent.click(screen.getByRole('button', { name: '刷新改动和 Git 状态' }));
  await waitFor(() => expect(mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'list')).toHaveLength(2));
  expect(round.checked).toBe(false); expect((screen.getByLabelText('选择未暂存文件 manual.txt') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: '暂存所选' }));
  await waitFor(() => expect(operations()).toMatchObject([{ operation: 'stage', files: ['manual.txt'] }]));
  fixture.setEntries([untracked('round.txt')]);
  fireEvent.click(screen.getByRole('button', { name: '刷新改动和 Git 状态' }));
  await waitFor(() => expect(screen.queryByLabelText('选择未暂存文件 manual.txt')).toBeNull());
  expect(round.checked).toBe(false);
});

function gitEntry(path: string, options: Partial<GitEntry> = {}): GitEntry {
  return { path, indexStatus: ' ', worktreeStatus: 'M', staged: false, unstaged: true, untracked: false, conflicted: false, ...options };
}
function untracked(path: string) {
  return gitEntry(path, { indexStatus: '?', worktreeStatus: '?', untracked: true });
}

type RepositoryOptions = { busy?: boolean; workspace?: string; repository?: string; changed?: string };
function renderRepository(initialEntries: GitEntry[], { busy = false, workspace = '/qa', repository = '/qa', changed }: RepositoryOptions = {}) {
  const sessionChanges = changed ? [{ path: changed }] : [];
  const checkpoints = changed ? [{
    id: 'checkpoint', phase: 'after', turnId: 'turn', sessionId: 'session',
    createdAt: '2026-10-09T00:00:00Z', status: 'complete', changes: sessionChanges,
  }] : [];
  let entries = initialEntries;
  mocks.fetch.mockImplementation(async (url: string, options?: { body?: string }) => {
    const input = options?.body ? JSON.parse(options.body) : {};
    const body = input.action === 'list' ? { checkpoints, sessionChanges, operations: [], busy }
      : url.includes('/git/status') ? { branch: 'main', repositoryRoot: repository, hasCommits: true, indexTree: 'reviewed-index', entries }
      : url.includes('/git/branches') ? { localBranches: ['main'] } : {};
    return Response.json(body);
  });
  render(<ChatReviewProvider project={{ name: 'qa', fullPath: workspace } as Project} session={{ id: 'session' } as ProjectSession} openGit onOpen={() => {}}>
    <ChatReviewSidePanel width={500} minWidth={300} maxWidth={800} isMobile={false} onResizeStart={() => {}} onResizeBy={() => {}} />
  </ChatReviewProvider>);
  return { setEntries: (next: GitEntry[]) => { entries = next; } };
}
const operations = () => mocks.fetch.mock.calls.filter(([url]) => url === '/api/git/operation').map(([, options]) => JSON.parse(options.body));

it('selects and clears each group independently, including a partially staged file', async () => {
  renderRepository([gitEntry('mixed.txt', { staged: true, indexStatus: 'M' }), gitEntry('other.txt')]);
  const unstaged = within(await screen.findByRole('group', { name: '未暂存' }));
  const staged = within(screen.getByRole('group', { name: '已暂存' }));
  fireEvent.click(unstaged.getByLabelText('选择未暂存文件 mixed.txt'));
  const all = unstaged.getByLabelText('全选未暂存文件') as HTMLInputElement;
  expect(all.indeterminate).toBe(true); expect(all.getAttribute('aria-checked')).toBe('mixed');
  expect((staged.getByLabelText('选择已暂存文件 mixed.txt') as HTMLInputElement).checked).toBe(false);
  fireEvent.click(staged.getByLabelText('全选已暂存文件')); fireEvent.click(all);
  expect((unstaged.getByLabelText('取消全选未暂存文件') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(unstaged.getByRole('button', { name: '取消选择未暂存文件' }));
  expect((unstaged.getByLabelText('选择未暂存文件 mixed.txt') as HTMLInputElement).checked).toBe(false);
  expect((staged.getByLabelText('选择已暂存文件 mixed.txt') as HTMLInputElement).checked).toBe(true);
  fireEvent.click(staged.getByLabelText('取消全选已暂存文件'));
  expect((staged.getByLabelText('选择已暂存文件 mixed.txt') as HTMLInputElement).checked).toBe(false);
  expect(operations()).toEqual([]);
});

it.each(['staged', 'unstaged'] as const)('offers the complete %s group when nothing is selected', async side => {
  const staged = side === 'staged', path = 'docs/new [1].txt';
  renderRepository([
    gitEntry(path, { staged, unstaged: !staged, ...(staged ? { originalPath: 'docs/old.txt', indexStatus: 'R' } : {}) }),
    gitEntry('报告.txt', { staged, unstaged: !staged }),
  ]);
  const group = within(await screen.findByRole('group', { name: staged ? '已暂存' : '未暂存' }));
  fireEvent.click(group.getByRole('button', { name: staged ? '取消暂存全部' : '暂存全部' }));
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: staged ? 'unstage' : 'stage', files: staged ? [path, 'docs/old.txt', '报告.txt'] : [path, '报告.txt'] });
});

it.each(['staged', 'unstaged'] as const)('limits the %s group operation to the selected files', async side => {
  const staged = side === 'staged';
  renderRepository([
    gitEntry('chosen.txt', { staged, unstaged: !staged }), gitEntry('other.txt', { staged, unstaged: !staged }),
    gitEntry('opposite.txt', { staged: !staged, unstaged: staged }),
  ]);
  const label = staged ? '已暂存' : '未暂存';
  const group = within(await screen.findByRole('group', { name: label }));
  fireEvent.click(group.getByLabelText(`选择${label}文件 chosen.txt`));
  fireEvent.click(screen.getByLabelText(`选择${staged ? '未暂存' : '已暂存'}文件 opposite.txt`));
  fireEvent.click(group.getByRole('button', { name: staged ? '取消暂存所选' : '暂存所选' }));
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: staged ? 'unstage' : 'stage', files: ['chosen.txt'] });
});

it.each(['staged', 'unstaged'] as const)('supports direct %s file operations independently of the selection', async side => {
  const staged = side === 'staged';
  renderRepository([
    gitEntry('chosen.txt', { staged, unstaged: !staged }),
    gitEntry('renamed.txt', { staged, unstaged: !staged, ...(staged ? { originalPath: 'original.txt', indexStatus: 'R' } : {}) }),
  ]);
  const label = staged ? '已暂存' : '未暂存';
  const group = within(await screen.findByRole('group', { name: label }));
  fireEvent.click(group.getByLabelText(`选择${label}文件 chosen.txt`));
  fireEvent.click(group.getByRole('button', { name: `${staged ? '取消暂存' : '暂存'} renamed.txt` }));
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: staged ? 'unstage' : 'stage', files: staged ? ['renamed.txt', 'original.txt'] : ['renamed.txt'] });
});

it('drops only the selection for a removed Git side during refresh', async () => {
  const mixed = gitEntry('mixed.txt', { staged: true, indexStatus: 'M' });
  const fixture = renderRepository([mixed, gitEntry('selected.txt', { staged: true, unstaged: false })]);
  await screen.findByRole('group', { name: '未暂存' });
  fireEvent.click(screen.getByLabelText('选择未暂存文件 mixed.txt'));
  fireEvent.click(screen.getByLabelText('选择已暂存文件 selected.txt'));
  fixture.setEntries([{ ...mixed, unstaged: false }, gitEntry('selected.txt', { staged: true, unstaged: false })]);
  fireEvent.click(screen.getByRole('button', { name: '刷新改动和 Git 状态' }));
  await waitFor(() => expect(screen.queryByRole('group', { name: '未暂存' })).toBeNull());
  expect((screen.getByLabelText('选择已暂存文件 mixed.txt') as HTMLInputElement).checked).toBe(false);
  expect((screen.getByLabelText('选择已暂存文件 selected.txt') as HTMLInputElement).checked).toBe(true);
});

it('disables both batch and individual mutations while the workspace is busy', async () => {
  renderRepository([gitEntry('file.txt')], { busy: true });
  const group = within(await screen.findByRole('group', { name: '未暂存' }));
  await waitFor(() => expect((group.getByRole('button', { name: '暂存全部' }) as HTMLButtonElement).disabled).toBe(true));
  expect((group.getByRole('button', { name: '暂存 file.txt' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(group.getByRole('button', { name: '暂存全部' }));
  expect(operations()).toEqual([]);
});

it('lists conflicts once and allows staging their selected resolution', async () => {
  renderRepository([gitEntry('conflict.txt', { conflicted: true, staged: true, indexStatus: 'U', worktreeStatus: 'U' })]);
  const group = within(await screen.findByRole('group', { name: '待解决冲突' }));
  expect(screen.queryByRole('group', { name: '已暂存' })).toBeNull();
  expect(screen.queryByRole('group', { name: '未暂存' })).toBeNull();
  fireEvent.click(group.getByLabelText('全选待解决冲突文件'));
  fireEvent.click(group.getByRole('button', { name: '暂存所选' }));
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: 'stage', files: ['conflict.txt'] });
});

it('commits the reviewed index with the message, independently of file selection', async () => {
  renderRepository([gitEntry('first.txt', { staged: true, unstaged: false }), gitEntry('second.txt', { staged: true, unstaged: false })]);
  await screen.findByRole('group', { name: '已暂存' });
  const submit = screen.getByRole('button', { name: '提交' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.click(screen.getByLabelText('选择已暂存文件 first.txt'));
  fireEvent.change(screen.getByLabelText('Git 提交说明'), { target: { value: '  Update files  ' } });
  expect(submit.disabled).toBe(false);
  expect(submit.title).toBe('提交暂存区的全部 2 个文件');
  fireEvent.click(submit);
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: 'commit', message: 'Update files', expectedIndexTree: 'reviewed-index' });
  expect(operations()[0].files).toBeUndefined();
  await waitFor(() => expect((screen.getByLabelText('Git 提交说明') as HTMLTextAreaElement).value).toBe(''));
});

it('reveals remote setup on demand and associates the supplied existing repository', async () => {
  renderRepository([]);
  await screen.findByText('工作区干净');
  expect(screen.queryByLabelText('远程仓库地址')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: '连接远程仓库' }));
  const associate = screen.getByRole('button', { name: '关联仓库' }) as HTMLButtonElement;
  expect(associate.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('远程仓库地址'), { target: { value: 'https://github.com/example/existing.git' } });
  fireEvent.click(associate);
  await waitFor(() => expect(operations()).toHaveLength(1));
  expect(operations()[0]).toMatchObject({ operation: 'remote', remoteUrl: 'https://github.com/example/existing.git' });
  await waitFor(() => expect(screen.queryByLabelText('远程仓库地址')).toBeNull());
});

it('shows only the latest Git diff even when the earlier response arrives last', async () => {
  renderRepository([gitEntry('first.txt'), gitEntry('second.txt')]);
  const first = await screen.findByLabelText('查看未暂存差异 first.txt');
  let complete!: (response: Response) => void;
  const original = mocks.fetch.getMockImplementation()!;
  mocks.fetch.mockImplementation((url: string, options) => {
    if (!url.includes('/git/review-diff')) return original(url, options);
    if (url.includes('first.txt')) return new Promise(resolve => { complete = resolve; });
    return Promise.resolve(Response.json({ diff: 'Diff two' }));
  });
  fireEvent.click(first);
  fireEvent.click(screen.getByLabelText('查看未暂存差异 second.txt'));
  expect(await screen.findByText('Diff two')).toBeTruthy();
  await act(async () => complete(Response.json({ diff: 'Diff one' })));
  expect(screen.queryByText('Diff one')).toBeNull();
  expect(screen.getByText('Diff two')).toBeTruthy();
});

it('clears a Git diff when an updated status removes the reviewed side', async () => {
  const fixture = renderRepository([gitEntry('draft.txt')]);
  const show = await screen.findByLabelText('查看未暂存差异 draft.txt');
  const original = mocks.fetch.getMockImplementation()!;
  mocks.fetch.mockImplementation((url: string, options) => url.includes('/git/review-diff')
    ? Promise.resolve(Response.json({ diff: 'Unstaged draft' })) : original(url, options));
  fireEvent.click(show);
  expect(await screen.findByText('Unstaged draft')).toBeTruthy();
  fixture.setEntries([gitEntry('draft.txt', { staged: true, unstaged: false })]);
  fireEvent.click(screen.getByRole('button', { name: '刷新改动和 Git 状态' }));
  await screen.findByRole('group', { name: '已暂存' });
  expect(screen.queryByText('Unstaged draft')).toBeNull();
});

it('keeps a new commit draft typed while the previous commit is pending', async () => {
  renderRepository([gitEntry('file.txt', { staged: true, unstaged: false })]);
  const input = await screen.findByLabelText('Git 提交说明');
  const original = mocks.fetch.getMockImplementation()!;
  let complete!: (response: Response) => void;
  mocks.fetch.mockImplementation((url: string, options) => url === '/api/git/operation'
    ? new Promise(resolve => { complete = resolve; }) : original(url, options));
  fireEvent.change(input, { target: { value: 'First message' } });
  fireEvent.click(screen.getByRole('button', { name: '提交' }));
  expect(operations()[0]).toMatchObject({ operation: 'commit', message: 'First message' });
  fireEvent.change(input, { target: { value: 'Next draft' } });
  await act(async () => complete(Response.json({ success: true })));
  expect(await screen.findByText('本地提交已创建。')).toBeTruthy();
  expect(input).toHaveProperty('value', 'Next draft');
});

it('keeps slow remote details in flight across status refreshes without delaying the branch list', async () => {
  renderRepository([]);
  const refresh = await screen.findByRole('button', { name: '刷新改动和 Git 状态' });
  await screen.findByText('工作区干净');
  const original = mocks.fetch.getMockImplementation()!;
  let finish!: (response: Response) => void;
  const remote = vi.fn(() => new Promise<Response>(resolve => { finish = resolve; }));
  mocks.fetch.mockImplementation((url: string, options) => {
    if (url.includes('/git/branches')) return Promise.resolve(Response.json({ localBranches: ['main', 'topic'] }));
    if (url.includes('/git/remote-status')) return remote();
    return original(url, options);
  });
  await act(async () => { fireEvent.click(refresh); });
  expect(remote).toHaveBeenCalledTimes(1);
  await act(async () => { fireEvent.click(refresh); });
  expect(remote).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('option', { name: 'topic' })).toBeTruthy();
  await act(async () => finish(Response.json({ hasRemote: true, remoteName: 'origin' })));
  expect(screen.getByRole('button', { name: '获取远程更新' })).toBeTruthy();
  expect(remote).toHaveBeenCalledTimes(2);
  await act(async () => finish(Response.json({ hasRemote: false })));
  expect(screen.queryByRole('button', { name: '获取远程更新' })).toBeNull();
});

it('ignores late remote details after switching branches', async () => {
  renderRepository([]);
  await screen.findByText('工作区干净');
  const refresh = screen.getByRole('button', { name: '刷新改动和 Git 状态' });
  const original = mocks.fetch.getMockImplementation()!;
  let finish!: (response: Response) => void;
  let branch = 'main';
  mocks.fetch.mockImplementation((url: string, options) => {
    if (url.includes('/git/status')) return Promise.resolve(Response.json({ branch, repositoryRoot: '/qa', entries: [] }));
    if (url.includes('/git/remote-status')) {
      if (branch === 'main') return new Promise(resolve => { finish = resolve; });
      return Promise.resolve(Response.json({ hasRemote: true, remoteName: 'upstream', ahead: 3 }));
    }
    return original(url, options);
  });
  await act(async () => { fireEvent.click(refresh); });
  branch = 'topic';
  await act(async () => { fireEvent.click(refresh); });
  await act(async () => finish(Response.json({ hasRemote: false })));
  expect(screen.getByText(/upstream · ↑3/)).toBeTruthy();
  expect(screen.getByRole('button', { name: '获取远程更新' })).toBeTruthy();
});

it('translates Git controls and completed actions without changing the file path', async () => {
  await reviewI18n.changeLanguage('en');
  renderRepository([untracked('变更.txt')]);
  const group = within(await screen.findByRole('group', { name: 'Unstaged' }));
  fireEvent.click(group.getByLabelText('Select 变更.txt in Unstaged'));
  fireEvent.click(group.getByRole('button', { name: 'Stage selected' }));
  await screen.findByText('Operation complete.');
  expect(operations()[0].files).toEqual(['变更.txt']);
  await act(async () => { await reviewI18n.changeLanguage('zh-CN'); });
  expect(screen.getByText('操作完成。')).toBeTruthy();
  expect(group.getByLabelText('选择未暂存文件 变更.txt')).toBeTruthy();
});

it('identifies add/add and modify/delete conflicts in both languages', async () => {
  renderRepository(['AA', 'UD'].map(code => gitEntry(code + '.txt', {
    conflicted: true, unstaged: false, indexStatus: code[0], worktreeStatus: code[1],
  })));
  const group = within(await screen.findByRole('group', { name: '待解决冲突' }));
  expect(group.getAllByTitle('冲突')).toHaveLength(2);
  await act(async () => { await reviewI18n.changeLanguage('en'); });
  expect(group.getAllByTitle('Conflict')).toHaveLength(2);
});

it('translates a staging conflict when switching languages without repeating the operation', async () => {
  renderRepository([gitEntry('report.txt')]);
  const stage = await screen.findByRole('button', { name: '暂存全部' });
  const original = mocks.fetch.getMockImplementation()!;
  const error = 'Files changed after review. Refresh before staging.';
  mocks.fetch.mockImplementation((url, options) => url === '/api/git/operation'
    ? Promise.resolve(Response.json({ error }, { status: 409 })) : original(url, options));
  fireEvent.click(stage);
  expect((await screen.findByRole('alert')).textContent).toBe('文件在审阅后发生了变化，请刷新后再暂存。');
  await act(async () => { await reviewI18n.changeLanguage('en'); });
  expect(screen.getByRole('alert').textContent).toBe(error);
  expect(operations()).toHaveLength(1);
});
