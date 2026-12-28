import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Project, ProjectSession } from '../../types/app';
import { renderReview as render } from './reviewTestUtils';
import { ChatReviewProvider } from './ChatReviewContext';
import ChatReviewSidePanel from './ChatReviewSidePanel';

const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('../../utils/api', () => ({ authenticatedFetch: mocks.fetch }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('reloads session diff on restore and undo even with identical checkpoint, path and line counts; keeps historical diffs stable', async () => {
  const change = { path: 'demo.txt', operation: 'updated', source: 'file_tool', added: 1, removed: 1, restorable: true, binary: false };
  const checkpoint = { id: 'checkpoint', phase: 'after', turnId: 'turn', changes: [change], activeBranch: false, createdAt: '2026-10-09T00:00:00Z' };
  let revision = 'original', content = 'C';
  mocks.fetch.mockImplementation(async (_url: string, options?: { body?: string }) => {
    const input = options?.body ? JSON.parse(options.body) : {};
    const newContent = input.scope === 'session' ? content : 'historical';
    const body = input.action === 'list' ? { checkpoints: [checkpoint], sessionChanges: [change], sessionRevision: revision, operations: [], busy: false }
      : input.action === 'diff' ? {
        ...change, oldContent: 'A', newContent,
        hunks: [{
          oldStart: 1, oldLines: 1, newStart: 1, newLines: 1,
          lines: [{ type: 'delete', text: 'A' }, { type: 'add', text: newContent }],
        }],
      } : {};
    return Response.json(body);
  });
  render(<ChatReviewProvider project={{ name: 'qa', fullPath: '/qa' } as Project} session={{ id: 's' } as ProjectSession} openRequest={{ tab: 'changes', sequence: 1 }} onOpen={() => {}}>
    <ChatReviewSidePanel width={500} minWidth={300} maxWidth={800} isMobile={false} onResizeStart={() => {}} onResizeBy={() => {}} />
  </ChatReviewProvider>);
  await screen.findByText('historical');
  const select = screen.getByRole('combobox', { name: '审阅范围' });
  const refresh = screen.getByRole('button', { name: '刷新改动和 Git 状态' });
  fireEvent.change(select, { target: { value: 'session' } });
  await screen.findByText('C');
  const requests = () => mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'diff');
  revision = 'restored'; content = 'B'; fireEvent.click(refresh); await screen.findByText('B');
  expect(requests()).toHaveLength(3);
  revision = 'undone'; content = 'C'; fireEvent.click(refresh); await screen.findByText('C');
  expect(requests()).toHaveLength(4);
  fireEvent.change(select, { target: { value: checkpoint.id } });
  await screen.findByText('historical');
  revision = 'later-restore'; content = 'B'; fireEvent.click(refresh);
  await waitFor(() => expect(mocks.fetch.mock.calls.filter(([, options]) => options?.body && JSON.parse(options.body).action === 'list')).toHaveLength(4));
  expect(requests()).toHaveLength(5);
  expect(screen.getByText('historical').closest('[data-diff-line]')?.getAttribute('data-diff-line')).toBe('add');
  expect(screen.queryByText('B')).toBeNull();
});
