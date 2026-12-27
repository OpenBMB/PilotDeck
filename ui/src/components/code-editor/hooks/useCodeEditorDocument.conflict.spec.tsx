import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../../utils/api';
import { REMOTE_FILES_CHANGED } from '../../app-shell/useRemoteWorkspace';
import { useCodeEditorDocument } from './useCodeEditorDocument';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../../../utils/api', () => ({ api: { readFile: vi.fn(), saveFile: vi.fn() } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('sends the loaded version and keeps the draft when another writer causes a save conflict', async () => {
  vi.mocked(api.readFile).mockResolvedValue({ ok: true, json: async () => ({ content: 'original', hash: 'original-hash' }) } as Response);
  vi.mocked(api.saveFile).mockResolvedValue({ ok: false, status: 409, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ error: '文件已被修改，请重新读取后再保存。' }) } as Response);
  const { result } = renderHook(() => useCodeEditorDocument({ file: { name: 'test.txt', path: 'test.txt', projectName: 'project' } }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  act(() => result.current.setContent('my unsaved draft'));
  await act(() => result.current.handleSave());
  expect(api.saveFile).toHaveBeenCalledWith('project', 'test.txt', 'my unsaved draft', 'original-hash');
  expect(result.current.content).toBe('my unsaved draft');
  expect(result.current.isDirty).toBe(true);
  expect(result.current.saveError).toContain('文件已被修改');
});

it('refreshes a clean file after a remote change and preserves edits made during the refresh', async () => {
  vi.mocked(api.readFile).mockResolvedValue({ ok: true, json: async () => ({ content: 'original', hash: 'one' }) } as Response);
  const { result } = renderHook(() => useCodeEditorDocument({ file: { name: 'test.txt', path: 'test.txt', projectName: 'remote' } }));
  await waitFor(() => expect(result.current.loading).toBe(false));
  vi.mocked(api.readFile).mockResolvedValue({ ok: true, json: async () => ({ content: 'external', hash: 'two' }) } as Response);
  act(() => window.dispatchEvent(new CustomEvent(REMOTE_FILES_CHANGED, { detail: { projectName: 'remote' } })));
  await waitFor(() => expect(result.current.content).toBe('external'));
  let finish!: (response: Response) => void;
  vi.mocked(api.readFile).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  act(() => window.dispatchEvent(new CustomEvent(REMOTE_FILES_CHANGED, { detail: { projectName: 'remote' } })));
  await waitFor(() => expect(finish).toBeTypeOf('function'));
  act(() => result.current.setContent('unsaved draft'));
  await act(async () => finish({ ok: true, json: async () => ({ content: 'new remote value', hash: 'three' }) } as Response));
  expect(result.current.content).toBe('unsaved draft'); expect(result.current.isDirty).toBe(true);
});

const textFile = (path: string) => ({ name: path, path, projectName: 'project' });
const fileResponse = (content: string) => Response.json({ content, hash: 'hash-' + content });

it('ignores the save shortcut while showing a binary preview', async () => {
  const { result } = renderHook(() => useCodeEditorDocument({ file: textFile('photo.png') }));
  await waitFor(() => expect(result.current.isBinary).toBe(true));
  await act(() => result.current.handleSave());
  expect(api.saveFile).not.toHaveBeenCalled();
});

it('does not submit overlapping writes, and keeps edits typed during a save dirty', async () => {
  vi.mocked(api.readFile).mockResolvedValue(fileResponse('original'));
  let finish!: (response: Response) => void;
  vi.mocked(api.saveFile).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const { result } = renderHook(() => useCodeEditorDocument({ file: textFile('draft.txt') }));
  await waitFor(() => expect(result.current.contentReady).toBe(true));
  act(() => result.current.setContent('first'));
  let saving!: Promise<void>;
  act(() => { saving = result.current.handleSave(); void result.current.handleSave(); });
  expect(api.saveFile).toHaveBeenCalledTimes(1);
  act(() => result.current.setContent('second'));
  await act(async () => { finish(fileResponse('first')); await saving; });
  expect(result.current.isDirty).toBe(true);
  expect(result.current.saveSuccess).toBe(false);
  vi.mocked(api.saveFile).mockResolvedValue(fileResponse('second'));
  await act(() => result.current.handleSave());
  expect(api.saveFile).toHaveBeenLastCalledWith('project', 'draft.txt', 'second', 'hash-first');
  expect(result.current.isDirty).toBe(false);
});

it('isolates save status, saved content and conflict hashes across preview navigation', async () => {
  vi.mocked(api.readFile).mockImplementation(async (_, path) => fileResponse(path));
  let finish!: (response: Response) => void;
  vi.mocked(api.saveFile).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const { result, rerender } = renderHook((path: string) => useCodeEditorDocument({ file: textFile(path) }), { initialProps: 'one.txt' });
  await waitFor(() => expect(result.current.contentReady).toBe(true));
  let saving!: Promise<void>;
  act(() => { saving = result.current.handleSave(); });
  act(() => result.current.setContent('queued for one'));
  act(() => { void result.current.handleSave(); });
  rerender('two.txt');
  await waitFor(() => expect(result.current.contentReady).toBe(true));
  await act(async () => { finish(fileResponse('one.txt')); await saving; });
  expect(api.saveFile).toHaveBeenCalledTimes(1);
  expect(result.current.content).toBe('two.txt');
  expect(result.current.isDirty).toBe(false);
  expect(result.current.saveSuccess).toBe(false);
  act(() => result.current.setContent('draft'));
  vi.mocked(api.saveFile).mockResolvedValue(fileResponse('draft'));
  await act(() => result.current.handleSave());
  expect(api.saveFile).toHaveBeenLastCalledWith('project', 'two.txt', 'draft', 'hash-two.txt');
});

it('serializes the latest explicit save using the returned hash, including undo to the original text', async () => {
  vi.mocked(api.readFile).mockResolvedValue(fileResponse('original'));
  let finish!: (response: Response) => void;
  vi.mocked(api.saveFile)
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(fileResponse('original'));
  const { result } = renderHook(() => useCodeEditorDocument({ file: textFile('draft.txt') }));
  await waitFor(() => expect(result.current.contentReady).toBe(true));
  act(() => result.current.setContent('first'));
  let saving!: Promise<void>;
  act(() => { saving = result.current.handleSave(); });
  act(() => result.current.setContent('second'));
  act(() => { void result.current.handleSave(); });
  act(() => result.current.setContent('original'));
  act(() => { void result.current.handleSave(); });
  expect(api.saveFile).toHaveBeenCalledTimes(1);
  expect(result.current.isDirty).toBe(true);
  await act(async () => { finish(fileResponse('first')); await saving; });
  expect(api.saveFile).toHaveBeenCalledTimes(2);
  expect(api.saveFile).toHaveBeenLastCalledWith('project', 'draft.txt', 'original', 'hash-first');
  expect(result.current.isDirty).toBe(false);
  expect(result.current.saveSuccess).toBe(true);
});

it('does not retry a queued edit over a conflicting external change', async () => {
  vi.mocked(api.readFile).mockResolvedValue(fileResponse('initial'));
  let finish!: (response: Response) => void;
  vi.mocked(api.saveFile).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { result } = renderHook(() => useCodeEditorDocument({ file: textFile('draft.txt') }));
  await waitFor(() => expect(result.current.contentReady).toBe(true));
  act(() => result.current.setContent('first'));
  let saving!: Promise<void>;
  act(() => { saving = result.current.handleSave(); });
  act(() => result.current.setContent('latest'));
  act(() => { void result.current.handleSave(); });
  await act(async () => { finish(Response.json({ error: 'Conflict' }, { status: 409 })); await saving; });
  expect(api.saveFile).toHaveBeenCalledTimes(1);
  expect(result.current.content).toBe('latest');
  expect(result.current.isDirty).toBe(true);
  expect(result.current.saveError).toBe('Conflict');
});
