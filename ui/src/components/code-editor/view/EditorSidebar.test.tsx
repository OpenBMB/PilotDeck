// @vitest-environment jsdom
import { createRef, useState } from 'react';
import { act, cleanup, render, waitFor, screen, fireEvent, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CodeEditorTab } from '../types/types';
import { ConfirmProvider } from '../../ui/ConfirmDialog';
import EditorSidebar from './EditorSidebar';

vi.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ isDarkMode: false }) }));

vi.mock('../../../utils/api', () => ({ api: {
  readFile: async () => Response.json({ content: 'Document text', hash: 'version-1' }),
} }));
vi.mock('./subcomponents/CodeEditorSurface', () => ({
  default: ({ content, onChange }: { content: string; onChange: (text: string) => void }) => (
    <textarea value={content} onChange={event => onChange(event.target.value)} />
  ),
}));

const editorTabs: CodeEditorTab[] = [{
  id: 'editor-tab-0',
  fileStack: [{
    name: 'report.txt',
    path: '/workspace/PilotDeck/report.txt',
    projectName: 'pilotdeck',
    diffInfo: null,
  }],
  dirty: false,
}];

function renderSidebar(workspaceMode: boolean, tabs = editorTabs, onGoBack = vi.fn(), onToggleEditorExpand = vi.fn()) {
  return render(
    <ConfirmProvider><EditorSidebar
      onGoBack={onGoBack}
      editorTabs={tabs}
      activeEditorTabId="editor-tab-0"
      isMobile
      editorExpanded={false}
      editorWidth={600}
      hasManualWidth={false}
      resizeHandleRef={createRef<HTMLDivElement>()}
      onResizeStart={vi.fn()}
      onTabSelect={vi.fn()}
      onTabClose={vi.fn()}
      onTabsClose={vi.fn()}
      onTabDirtyChange={vi.fn()}
      onToggleEditorExpand={onToggleEditorExpand}
      workspaceMode={workspaceMode}
    /></ConfirmProvider>,
  );
}

beforeAll(async () => {
  // Keep cold module transforms outside the interaction assertions. The separate
  // EditorSidebar.loading suite controls when the lazy editor becomes available.
  await import('./CodeEditor');
});

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
  localStorage.clear();
});

describe('EditorSidebar workspace embedding', () => {
  it.each([true, false])('offers the correct mobile editor controls in workspace mode %s', async workspaceMode => {
    const onExpand = vi.fn();
    renderSidebar(workspaceMode, editorTabs, vi.fn(), onExpand);
    await screen.findByDisplayValue('Document text');
    expect(screen.getByRole('tab', { name: /report\.txt/, selected: true })).toBeTruthy();
    if (workspaceMode) {
      expect(screen.queryByRole('heading', { name: 'report.txt' })).toBeNull();
      expect(screen.queryByTitle('actions.fullscreen')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Expand to full width' }));
      expect(onExpand).toHaveBeenCalledOnce();
    } else {
      expect(screen.getByRole('heading', { name: 'report.txt' })).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Expand to full width' })).toBeNull();
      fireEvent.click(screen.getByTitle('actions.fullscreen'));
      expect(screen.getByTitle('actions.exitFullscreen')).toBeTruthy();
    }
  });
});

it('requires confirmation before leaving a modified file via preview history', async () => {
  const onGoBack = vi.fn();
  const files = ['README.md', 'guide.md'].map(path => ({ name: path, path, projectName: 'project' }));
  const tab = { id: 'editor-tab-0', fileStack: files, dirty: true };
  renderSidebar(true, [tab], onGoBack);
  await screen.findByDisplayValue('Document text');

  // Compact workspace headers use keyboard navigation for preview history.
  fireEvent.keyDown(document, { key: 'Backspace', altKey: true });
  expect(onGoBack).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('dialog');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(onGoBack).not.toHaveBeenCalled();

  fireEvent.keyDown(document, { key: 'Backspace', altKey: true });
  const confirm = await screen.findByRole('dialog');
  fireEvent.click(within(confirm).getByRole('button', { name: 'common:confirmDialog.discard' }));
  await waitFor(() => expect(onGoBack).toHaveBeenCalledExactlyOnceWith(tab));
});

function TaskEditor({ active, isMobile = false }: { active: boolean; isMobile?: boolean }) {
  const [dirty, setDirty] = useState(false);
  return (
    <div hidden={!active}>
      <ConfirmProvider>
        <EditorSidebar
          editorTabs={[{ ...editorTabs[0], dirty }]} activeEditorTabId={editorTabs[0].id}
          isMobile={isMobile} isVisible={active} editorExpanded={false} editorWidth={600}
          hasManualWidth={false} resizeHandleRef={createRef<HTMLDivElement>()}
          onResizeStart={vi.fn()} onTabSelect={vi.fn()} onTabClose={vi.fn()} onTabsClose={vi.fn()}
          onTabDirtyChange={(_, value) => setDirty(value)} onToggleEditorExpand={vi.fn()}
        />
      </ConfirmProvider>
    </div>
  );
}

it('keeps the task document mounted while hidden, switching to mobile and popping out on narrow screens', async () => {
  let width = 1100;
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  const view = render(<TaskEditor active />);
  const editor = await screen.findByDisplayValue('Document text');
  fireEvent.change(editor, { target: { value: 'Unsaved draft' } });

  width = 0;
  view.rerender(<TaskEditor active={false} />);
  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(fireEvent.keyDown(document, { key: 's', ctrlKey: true })).toBe(true);
  width = 1100;
  view.rerender(<TaskEditor active />);
  expect(screen.getByDisplayValue('Unsaved draft')).toBe(editor);
  expect(screen.queryByTitle('actions.fullscreen')).toBeNull();

  view.rerender(<TaskEditor active isMobile />);
  expect(screen.getByTitle('actions.fullscreen')).toBeTruthy();
  expect(screen.getByDisplayValue('Unsaved draft')).toBe(editor);
  view.rerender(<TaskEditor active />);
  expect(screen.queryByTitle('actions.fullscreen')).toBeNull();
  width = 650;
  act(() => { window.dispatchEvent(new Event('resize')); });
  expect(screen.getByTitle('actions.fullscreen')).toBeTruthy();
  expect(screen.getByDisplayValue('Unsaved draft')).toBe(editor);
});
