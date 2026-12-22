import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project, ProjectSession } from '../../types/app';
import { renderReview as render, reviewI18n } from './reviewTestUtils';
import { ChatReviewProvider, REVIEW_RESTORED_EVENT, useChatReview, type ReviewOpenRequest } from './ChatReviewContext';
import TurnChangesCard from './TurnChangesCard';
import ChatReviewSidePanel from './ChatReviewSidePanel';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('../../utils/api', () => ({ authenticatedFetch: mocks.fetch }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const changes = ['ready.txt', 'conflict.txt'].map(path => ({ path, operation: 'updated', source: 'file_tool', added: 1, removed: 1, restorable: true, binary: false }));
const checkpoint = { id: 'checkpoint', phase: 'after', turnId: 'turn', sessionId: 'session', createdAt: '2026-10-09T00:00:00Z', status: 'complete', activeBranch: true, unprotected: 0, changes };
const absent = { kind: 'absent' };
const plan = { id: 'plan', checkpointId: checkpoint.id, mode: 'files', scope: 'turn', files: [
  { path: 'ready.txt', status: 'ready', expected: absent, target: absent, source: 'file_tool' },
  { path: 'conflict.txt', status: 'conflict', expected: absent, target: absent, source: 'file_tool' },
] };
function setup(reviewChanges = changes, restorePlan = plan, operations: unknown[] = [], width = 500, openRequest?: ReviewOpenRequest, historyCheckpoints = [checkpoint]) {
  const reviewCheckpoints = historyCheckpoints.map(record => ({ ...record, changes: reviewChanges }));
  mocks.fetch.mockImplementation(async (url: string, options?: { body?: string }) => {
    const input = options?.body ? JSON.parse(options.body) : {};
    const body = input.action === 'list' ? { checkpoints: reviewCheckpoints, sessionChanges: reviewChanges, operations, busy: false }
      : input.action === 'preview' || input.action === 'undo' ? restorePlan : input.action === 'diff' ? { path: input.filePath, source: 'file_tool', hunks: [] }
      : input.action === 'restore' ? { id: restorePlan.id, status: 'complete' }
      : url.includes('/git/status') ? { branch: 'main', repositoryRoot: '/workspace', hasCommits: true, entries: [] }
      : {};
    return { ok: true, json: async () => body };
  });
  const content = (request?: ReviewOpenRequest) => <ChatReviewProvider project={{ name: 'workspace', fullPath: '/workspace' } as Project} session={{ id: 'session' } as ProjectSession} openRequest={request} onOpen={() => {}}>
    <textarea aria-label="聊天草稿" /><TurnChangesCard turnId="turn" />
    <ChatReviewSidePanel width={width} minWidth={300} maxWidth={800} isMobile={false} onResizeStart={() => {}} onResizeBy={() => {}} />
  </ChatReviewProvider>;
  const view = render(content(openRequest));
  return { openFromMenu: (request: ReviewOpenRequest) => view.rerender(content(request)) };
}

async function confirmRestore(dialog: HTMLElement) {
  fireEvent.click(within(dialog).getByRole('button', { name: '确认恢复 1 个文件' }));
  return waitFor(() => {
    const requests = mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'restore');
    expect(requests).toHaveLength(1);
    return JSON.parse(requests[0][1].body).paths;
  });
}

function deferReviewAction(action: 'preview' | 'undo') {
  const original = mocks.fetch.getMockImplementation()!;
  let complete!: (response: Response) => void;
  mocks.fetch.mockImplementation((url, options) => options?.body && JSON.parse(options.body).action === action
    ? new Promise(resolve => { complete = resolve; }) : original(url, options));
  return async () => {
    expect(complete).toBeTypeOf('function');
    await act(async () => complete(Response.json(plan)));
  };
}

it('opens review from the turn and closing the panel preserves the conversation draft', async () => {
  setup(); await screen.findByTestId('turn-changes-card');
  const draft = screen.getByLabelText('聊天草稿'); fireEvent.change(draft, { target: { value: '继续完成未发出的需求' } });
  fireEvent.click(within(screen.getByTestId('turn-changes-card')).getByText('查看变更'));
  expect(await screen.findByTestId('chat-review-panel')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('收起改动面板'));
  expect(screen.queryByTestId('chat-review-panel')).toBeNull();
  expect((draft as HTMLTextAreaElement).value).toBe('继续完成未发出的需求');
  expect(screen.getByTestId('turn-changes-card')).toBeTruthy();
});

it('interleaves all history events by time across dates and keeps each action bound to its own event', async () => {
  const operation = { checkpointId: 'checkpoint', mode: 'files', status: 'complete', applied: ['report.pptx', '.pilotdeck/work/patch.py'], skipped: [] };
  setup(mixedChanges, mixedPlan, [
    { ...operation, id: 'restore', createdAt: '2026-10-09T05:08:15Z' },
    { ...operation, id: 'previous-day', mode: 'conversation', createdAt: '2026-10-08T05:00:00Z' },
    { ...operation, id: 'undo', undoOf: 'restore', createdAt: '2026-10-09T05:55:13Z' },
  ], 500, { tab: 'checkpoints', sequence: 1 }, [
    { ...checkpoint, id: 'latest-turn', createdAt: '2026-10-09T05:07:33Z' },
    { ...checkpoint, id: 'backup', phase: 'before_restore', createdAt: '2026-10-09T05:55:12Z' },
    { ...checkpoint, id: 'older-turn', activeBranch: false, createdAt: '2026-10-09T05:04:37Z' },
  ]);
  await screen.findByText('撤销恢复');
  const timeline = screen.getByRole('list', { name: '版本时间轴' });
  const events = within(timeline).getAllByRole('listitem');
  expect(events.map(event => event.getAttribute('data-history-id'))).toEqual(['undo', 'restore', 'latest-turn', 'older-turn', 'previous-day']);
  expect(within(timeline).getAllByRole('heading')).toHaveLength(2);
  expect(within(events[0]).getByText('撤销恢复')).toBeTruthy();
  expect(within(events[1]).getByText('恢复文件')).toBeTruthy();
  expect(within(events[4]).getByText('回退对话')).toBeTruthy();
  expect(timeline.textContent).not.toContain('.pilotdeck');
  fireEvent.click(within(events[3]).getByText('回到此轮开始前'));
  await screen.findByRole('dialog');
  const [, preview] = mocks.fetch.mock.calls.find(([, options]) => options?.body && JSON.parse(options.body).action === 'preview')!;
  expect(JSON.parse(preview.body)).toMatchObject({ checkpointId: 'older-turn', scope: 'turn' });
  fireEvent.click(within(screen.getByRole('dialog')).getByLabelText('关闭'));
  fireEvent.click(within(events[0]).getByText('撤销此次操作'));
  await screen.findByRole('dialog');
  const [, undo] = mocks.fetch.mock.calls.find(([, options]) => options?.body && JSON.parse(options.body).action === 'undo')!;
  expect(JSON.parse(undo.body).operationId).toBe('undo');
});

const mixedChanges = [
  { ...changes[0], path: '.pilotdeck/work/patch.py', added: 106, removed: 0 },
  { ...changes[0], path: 'report.pptx', added: 0, removed: 0, binary: true },
  { ...changes[0], path: '.pilotdeck/work/later.py', added: 25, removed: 3 },
];
const mixedPlan = { ...plan, files: mixedChanges.map(file => ({ ...plan.files[0], path: file.path, status: file.path.endsWith('later.py') ? 'conflict' : 'ready' })) };

it('projects user-only counts, statistics and navigation in both turn and session views', async () => {
  setup(mixedChanges, mixedPlan, [], 750);
  const card = await screen.findByTestId('turn-changes-card');
  expect(within(card).getByText('已更改 1 个文件')).toBeTruthy();
  expect(card.textContent).not.toContain('.pilotdeck');
  expect(card.textContent).not.toContain('+106');
  fireEvent.click(within(card).getByText('查看变更'));
  const panel = await screen.findByTestId('chat-review-panel');
  expect(within(panel).getByText('1 个文件')).toBeTruthy();
  expect(within(screen.getByLabelText('查看变更文件')).getAllByRole('option').map(option => option.textContent)).toEqual(['report.pptx']);
  fireEvent.change(screen.getByLabelText('审阅范围'), { target: { value: 'session' } });
  expect(panel.textContent).not.toContain('.pilotdeck');
  expect(panel.textContent).not.toContain('+106');
  const diffRequests = mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'diff');
  expect(diffRequests.length).toBeGreaterThan(0);
  expect(diffRequests.every(([, options]) => JSON.parse(options.body).filePath === 'report.pptx')).toBe(true);
  fireEvent.click(screen.getByLabelText('检查点历史'));
  expect(within(panel).getByText('1 个文件 · 完成')).toBeTruthy();
});

it('defaults to restoring recorded internal work files without exposing their paths or selecting conflicts', async () => {
  const restored = new Promise<CustomEvent>(resolve => window.addEventListener(REVIEW_RESTORED_EVENT,
    event => resolve(event as CustomEvent), { once: true }));
  setup(mixedChanges, mixedPlan);
  const card = await screen.findByTestId('turn-changes-card');
  fireEvent.click(within(card).getByText('撤销'));
  const dialog = await screen.findByRole('dialog');
  expect(dialog.textContent).not.toContain('.pilotdeck');
  expect((within(dialog).getByLabelText('同时回退本轮内部工作文件') as HTMLInputElement).checked).toBe(true);
  expect(within(dialog).getByText('部分内部工作文件无法安全恢复，将保留。')).toBeTruthy();
  const paths = await confirmRestore(dialog);
  expect((await restored).detail).toEqual({ sessionId: 'session', mode: 'files', projectName: 'workspace', projectPath: '/workspace' });
  expect(paths).toEqual(['.pilotdeck/work/patch.py', 'report.pptx']);
});

it('can restore only the selected user file by excluding the internal work group', async () => {
  setup(mixedChanges, mixedPlan);
  fireEvent.click(within(await screen.findByTestId('turn-changes-card')).getByText('撤销'));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByLabelText('同时回退本轮内部工作文件'));
  const paths = await confirmRestore(dialog);
  expect(paths).toEqual(['report.pptx']);
});

it('keeps internal-only turns restorable from history without an empty result card or diff request', async () => {
  setup([mixedChanges[0]], { ...mixedPlan, files: [mixedPlan.files[0]] }, [], 500, { tab: 'checkpoints', sequence: 1 });
  await screen.findByTestId('chat-review-panel');
  await waitFor(() => expect(mocks.fetch.mock.calls.some(([, options]) => options?.body && JSON.parse(options.body).action === 'list')).toBe(true));
  expect(screen.queryByTestId('turn-changes-card')).toBeNull();
  fireEvent.click(await screen.findByText('查看改动'));
  expect(await screen.findByText('当前范围没有用户文件变更。')).toBeTruthy();
  expect(mocks.fetch.mock.calls.some(([, options]) => options?.body && JSON.parse(options.body).action === 'diff')).toBe(false);
  fireEvent.click(screen.getByText('撤销本轮改动'));
  const dialog = await screen.findByRole('dialog');
  expect((within(dialog).getByLabelText('同时回退本轮内部工作文件') as HTMLInputElement).checked).toBe(true);
  expect((within(dialog).getByText('确认回退内部工作文件') as HTMLButtonElement).disabled).toBe(false);
});

it('opens auxiliary review from menu requests and keeps it closed until another request arrives', async () => {
  const { openFromMenu } = setup();
  await screen.findByTestId('turn-changes-card');
  expect(screen.queryByTestId('chat-review-panel')).toBeNull();
  const request: ReviewOpenRequest = { tab: 'checkpoints', sequence: 1 };
  openFromMenu(request);
  expect(await screen.findByRole('heading', { name: '检查点历史' })).toBeTruthy();
  fireEvent.click(screen.getByLabelText('收起改动面板'));
  openFromMenu(request);
  expect(screen.queryByTestId('chat-review-panel')).toBeNull();
  openFromMenu({ tab: 'checkpoints', sequence: 2 });
  expect(await screen.findByTestId('chat-review-panel')).toBeTruthy();
});

it('preserves internal files in undo-restoration plans while displaying only user counts', async () => {
  const undoPlan = { ...mixedPlan, undoOf: 'restoration' };
  setup(mixedChanges, undoPlan, [{ id: 'restoration', checkpointId: 'checkpoint', status: 'complete', mode: 'files', applied: mixedChanges.map(file => file.path), skipped: [] }]);
  const card = await screen.findByTestId('turn-changes-card');
  expect(within(card).getByText('已撤销本轮改动 · 当前展示本轮历史变更')).toBeTruthy();
  fireEvent.click(within(card).getByText('撤销此次恢复'));
  const dialog = await screen.findByRole('dialog');
  expect((within(dialog).getByLabelText('同时恢复本轮内部工作文件') as HTMLInputElement).checked).toBe(true);
  const paths = await confirmRestore(dialog);
  expect(paths).toEqual(['.pilotdeck/work/patch.py', 'report.pptx']);
});

it('restores only selected safe files and keeps conflict files unchecked', async () => {
  setup(); await screen.findByTestId('turn-changes-card');
  fireEvent.click(within(screen.getByTestId('turn-changes-card')).getByText('撤销'));
  const dialog = await screen.findByRole('dialog');
  const checkboxes = within(dialog).getAllByRole('checkbox') as HTMLInputElement[];
  expect(checkboxes[0].checked).toBe(true); expect(checkboxes[1].checked).toBe(false); expect(checkboxes[1].disabled).toBe(true);
  const paths = await confirmRestore(dialog);
  expect(paths).toEqual(['ready.txt']);
});

it('clears the previous file diff immediately while the next file is loading', async () => {
  setup();
  const originalFetch = mocks.fetch.getMockImplementation()!;
  let finishNext!: (value: unknown) => void;
  const nextDiff = new Promise(resolve => { finishNext = resolve; });
  const result = (path: string, text: string) => ({ path, source: 'file_tool', oldContent: '', newContent: text,
    hunks: [{ oldStart: 1, oldLines: 0, newStart: 1, newLines: 1, lines: [{ type: 'add', text }] }],
  });
  mocks.fetch.mockImplementation(async (url, options) => {
    const input = options?.body ? JSON.parse(options.body) : {};
    if (input.action !== 'diff') return originalFetch(url, options);
    return { ok: true, json: () => input.filePath === 'conflict.txt' ? nextDiff : Promise.resolve(result('ready.txt', 'first-version')) };
  });
  await screen.findByTestId('turn-changes-card');
  fireEvent.click(within(screen.getByTestId('turn-changes-card')).getByText('查看变更'));
  await screen.findByText('first-version');
  fireEvent.change(screen.getByLabelText('查看变更文件'), { target: { value: 'conflict.txt' } });
  expect(screen.queryByText('first-version')).toBeNull();
  await act(async () => { finishNext(result('conflict.txt', 'second-version')); });
  expect(await screen.findByText('second-version')).toBeTruthy();
});

it('defers repository scans until the Git tab is opened', async () => {
  setup();
  const card = await screen.findByTestId('turn-changes-card');
  const scans = () => mocks.fetch.mock.calls.filter(([url]) => url.includes('/git/status'));
  expect(scans()).toHaveLength(0);
  fireEvent.click(within(card).getByText('查看变更'));
  expect(scans()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Git' }));
  await screen.findByText('工作区干净');
  expect(scans()).toHaveLength(1);
});

it('does not reopen a cancelled restore preview after closing and reopening the panel', async () => {
  setup();
  const card = await screen.findByTestId('turn-changes-card');
  const complete = deferReviewAction('preview');
  fireEvent.click(within(card).getByText('撤销'));
  fireEvent.click(screen.getByLabelText('收起改动面板'));
  await complete();
  fireEvent.click(within(card).getByText('查看变更'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps a failed restore visible in the dialog after the list reloads', async () => {
  setup();
  const card = await screen.findByTestId('turn-changes-card');
  const original = mocks.fetch.getMockImplementation()!;
  mocks.fetch.mockImplementation((url, options) => options?.body && JSON.parse(options.body).action === 'restore'
    ? Promise.resolve(Response.json({ error: 'Changes detected. Preview again.' }, { status: 409 })) : original(url, options));
  fireEvent.click(within(card).getByText('撤销'));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByText('确认恢复 1 个文件'));
  await waitFor(() => expect(mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'list')).toHaveLength(2));
  expect(within(dialog).getByRole('alert').textContent).toContain('Changes detected.');
});

it('clears the last repository draft and ignores its late branch response after switching projects', async () => {
  let finish!: (response: Response) => void;
  mocks.fetch.mockImplementation(async (url: string) => {
    if (url.startsWith('/api/git/status')) {
      const name = new URL(url, 'https://example.com').searchParams.get('project');
      return Response.json({ branch: 'main', repositoryRoot: '/' + name, hasCommits: true, entries: [] });
    }
    if (url.includes('/git/branches?project=old')) return new Promise(resolve => { finish = resolve; });
    if (url.includes('/git/branches')) return Response.json({ localBranches: ['current-branch'] });
    return Response.json({});
  });
  function Switcher() {
    const review = useChatReview()!;
    return <button onClick={() => review.bind({ name: 'new', fullPath: '/new' } as Project, null, false, false)}>Switch project</button>;
  }
  render(<ChatReviewProvider project={{ name: 'old', fullPath: '/old' } as Project} session={null} openGit onOpen={() => {}}>
    <Switcher />
    <ChatReviewSidePanel width={500} minWidth={300} maxWidth={800} isMobile={false} onResizeStart={() => {}} onResizeBy={() => {}} />
  </ChatReviewProvider>);
  fireEvent.change(await screen.findByLabelText('Git 提交说明'), { target: { value: 'old project draft' } });
  fireEvent.click(screen.getByText('Switch project'));
  await screen.findByText('current-branch');
  await act(async () => finish(Response.json({ localBranches: ['old-branch'] })));
  expect(screen.queryByText('old-branch')).toBeNull();
  expect((screen.getByLabelText('Git 提交说明') as HTMLTextAreaElement).value).toBe('');
});

it.each(['checkpoint', 'scope', 'tab'] as const)('ignores a pending restore preview after changing the %s', async target => {
  setup(changes, plan, [], 500, undefined, [checkpoint, { ...checkpoint, id: 'other', turnId: 'other' }]);
  const card = await screen.findByTestId('turn-changes-card');
  const complete = deferReviewAction('preview');
  fireEvent.click(within(card).getByText('撤销'));
  if (target === 'tab') {
    fireEvent.click(screen.getByRole('button', { name: 'Git' }));
    await screen.findByTestId('git-review-tab');
  } else {
    const select = screen.getByLabelText('审阅范围');
    const value = target === 'scope' ? 'session' : 'other';
    fireEvent.change(select, { target: { value } });
    expect(select).toHaveProperty('value', value);
  }
  await complete();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it.each(['preview', 'undo'] as const)('keeps the pending %s across a background refresh in the same selection', async action => {
  const operation = { id: 'restore', checkpointId: checkpoint.id, status: 'complete', mode: 'files', applied: ['ready.txt'], skipped: [] };
  setup(changes, plan, action === 'undo' ? [operation] : []);
  const card = await screen.findByTestId('turn-changes-card');
  const complete = deferReviewAction(action);
  fireEvent.click(within(card).getByText(action === 'undo' ? '撤销此次恢复' : '撤销'));
  fireEvent.click(screen.getByLabelText('刷新改动和 Git 状态'));
  await waitFor(() => expect(mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'list')).toHaveLength(2));
  await complete();
  expect(await screen.findByRole('dialog')).toBeTruthy();
});

it('updates an open restore preview in place and preserves file selection across languages', async () => {
  setup();
  const card = await screen.findByTestId('turn-changes-card');
  fireEvent.click(within(card).getByText('撤销'));
  const dialog = within(await screen.findByRole('dialog'));
  const selected = dialog.getByRole('checkbox', { name: /ready.txt/ }) as HTMLInputElement;
  fireEvent.click(selected);
  await act(async () => { await reviewI18n.changeLanguage('en'); });
  expect(within(card).getByText('2 files changed')).toBeTruthy();
  expect(within(card).getByText('View changes')).toBeTruthy();
  expect(dialog.getByText('Restore preview')).toBeTruthy();
  expect(dialog.getByLabelText('Restore mode')).toBeTruthy();
  expect(dialog.getByText('Keep this file because it was edited later')).toBeTruthy();
  expect(dialog.getByText('Delete file added in this turn')).toBeTruthy();
  expect((dialog.getByRole('button', { name: 'Restore 0 files' }) as HTMLButtonElement).disabled).toBe(true);
  expect(selected.checked).toBe(false);
  fireEvent.click(selected);
  expect(dialog.getByRole('button', { name: 'Restore 1 file' })).toBeTruthy();
  await act(async () => { await reviewI18n.changeLanguage('zh-CN'); });
  expect(dialog.getByText('确认恢复 1 个文件')).toBeTruthy();
  expect(selected.checked).toBe(true);
});

it('localizes the timeline, diff and Gateway activity without changing a recorded filename', async () => {
  await reviewI18n.changeLanguage('en');
  setup([{ ...changes[0], path: '新增.txt' }], plan, [], 750);
  const previous = mocks.fetch.getMockImplementation()!;
  mocks.fetch.mockImplementation(async (url, options) => {
    const response = await previous(url, options);
    if (!options?.body || JSON.parse(options.body).action !== 'list') return response;
    return Response.json({ ...await response.json(), busy: true, busyReason: '正在写入项目文件' });
  });
  const card = await screen.findByTestId('turn-changes-card');
  expect(within(card).getByText('1 file changed')).toBeTruthy();
  fireEvent.click(within(card).getByText('View changes'));
  fireEvent.click(screen.getByLabelText('Refresh changes and Git status'));
  expect(await screen.findByText('No text changes.')).toBeTruthy();
  expect(screen.getByLabelText('Toggle word wrap')).toBeTruthy();
  expect(screen.getByLabelText('View changed file').textContent).toContain('新增.txt');
  expect(screen.getAllByText('Writing project files').length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText('Checkpoint history'));
  const timeline = screen.getByRole('list', { name: 'Version timeline' });
  expect(within(timeline).getByText('1 file · Complete')).toBeTruthy();
  const day = new Date(checkpoint.createdAt).toLocaleDateString('en', { year: 'numeric', month: 'long', day: 'numeric' });
  expect(within(timeline).getByRole('heading', { name: day })).toBeTruthy();
});

it('localizes an expired restore preview without rewriting the changed path', async () => {
  setup();
  const card = await screen.findByTestId('turn-changes-card');
  const original = mocks.fetch.getMockImplementation()!;
  const error = 'docs/报告.md changed after the preview. Review it again.';
  mocks.fetch.mockImplementation((url, options) => options?.body && JSON.parse(options.body).action === 'restore'
    ? Promise.resolve(Response.json({ error }, { status: 409 })) : original(url, options));
  fireEvent.click(within(card).getByText('撤销'));
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.click(dialog.getByText('确认恢复 1 个文件'));
  expect((await dialog.findByRole('alert')).textContent).toBe('docs/报告.md 在预览后发生了变化，请重新预览。');
  await act(async () => { await reviewI18n.changeLanguage('en'); });
  expect(dialog.getByRole('alert').textContent).toBe(error);
});
