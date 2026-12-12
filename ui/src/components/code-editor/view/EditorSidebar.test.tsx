// @vitest-environment jsdom
import { createRef, type ReactNode } from 'react';
import { cleanup, render, waitFor, screen, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CodeEditorTab } from '../types/types';
import { ConfirmProvider } from '../../ui/ConfirmDialog';
import EditorSidebar from './EditorSidebar';

vi.mock('../../../contexts/ThemeContext', () => ({ useTheme: () => ({ isDarkMode: false }) }));

const mocks = vi.hoisted(() => ({
  codeEditorProps: [] as Array<{
    onGoBack?: () => void;
    isSidebar?: boolean;
    compactHeader?: boolean;
    headerPrefix?: ReactNode;
  }>,
}));

vi.mock('./CodeEditor', () => ({
  default: (props: {
    onGoBack?: () => void;
    isSidebar?: boolean;
    compactHeader?: boolean;
    headerPrefix?: ReactNode;
  }) => {
    mocks.codeEditorProps.push(props);
    return <div data-testid="code-editor">{props.headerPrefix}<button onClick={props.onGoBack}>Back</button></div>;
  },
}));

vi.mock('./subcomponents/CodeEditorTabBar', () => ({
  default: () => <div data-testid="editor-tab-bar" />,
}));

const editorTabs: CodeEditorTab[] = [{
  id: 'editor-tab-0',
  fileStack: [{
    name: 'report.pdf',
    path: '/workspace/PilotDeck/report.pdf',
    projectName: 'pilotdeck',
    diffInfo: null,
  }],
  dirty: false,
}];

function renderSidebar(workspaceMode: boolean, tabs = editorTabs, onGoBack = vi.fn()) {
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
      onToggleEditorExpand={vi.fn()}
      workspaceMode={workspaceMode}
    /></ConfirmProvider>,
  );
}

afterEach(() => {
  cleanup();
  mocks.codeEditorProps.length = 0;
});

describe('EditorSidebar workspace embedding', () => {
  it('keeps the mobile editor embedded inside the Files workspace', async () => {
    renderSidebar(true);

    await waitFor(() => expect(mocks.codeEditorProps.length).toBeGreaterThan(0));
    expect(mocks.codeEditorProps.at(-1)?.isSidebar).toBe(true);
    expect(mocks.codeEditorProps.at(-1)?.compactHeader).toBe(true);
    expect(mocks.codeEditorProps.at(-1)?.headerPrefix).toBeTruthy();
  });

  it('retains the legacy full-screen mobile editor outside workspace mode', async () => {
    renderSidebar(false);

    await waitFor(() => expect(mocks.codeEditorProps.length).toBeGreaterThan(0));
    expect(mocks.codeEditorProps.at(-1)?.isSidebar).toBe(false);
    expect(mocks.codeEditorProps.at(-1)?.compactHeader).toBe(false);
    expect(mocks.codeEditorProps.at(-1)?.headerPrefix).toBeTruthy();
  });
});

it('requires confirmation before leaving a modified file via preview history', async () => {
  const onGoBack = vi.fn();
  const files = ['README.md', 'guide.md'].map(path => ({ name: path, path, projectName: 'project' }));
  renderSidebar(true, [{ id: 'editor-tab-0', fileStack: files, dirty: true }], onGoBack);
  const back = await screen.findByText('Back');
  fireEvent.click(back);
  expect(onGoBack).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('dialog');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(onGoBack).not.toHaveBeenCalled();
  fireEvent.click(back);
  const confirm = await screen.findByRole('dialog');
  fireEvent.click(confirm.querySelector('footer button:last-child')!);
  await waitFor(() => expect(onGoBack).toHaveBeenCalledTimes(1));
});
