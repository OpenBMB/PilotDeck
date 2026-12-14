import { createFrameBatcher } from '../../../utils/frameBatcher';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { Project } from '../../../types/app';
import {
  canonicalizeWorkspaceFilePath,
  getWorkspaceFileIdentity,
  isWorkspacePathAtOrBelow,
} from '../../../utils/workspaceFileMention';
import type { CodeEditorDiffInfo, CodeEditorFile, CodeEditorTab } from '../types/types';
import { useGlobalSearch } from '../../global-search/GlobalSearchContext';

type UseEditorSidebarOptions = {
  selectedProject: Project | null;
  isMobile: boolean;
  initialWidth?: number;
};

const buildEditorFile = (
  filePath: string,
  projectName: string | undefined,
  workspaceRoot: string,
  diffInfo: CodeEditorDiffInfo | null = null,
): CodeEditorFile => {
  const normalizedPath = canonicalizeWorkspaceFilePath(filePath, workspaceRoot);
  const fileName = normalizedPath.split('/').pop() || filePath;
  return {
    name: fileName,
    path: normalizedPath,
    projectName,
    diffInfo,
  };
};

const currentFile = (tab: CodeEditorTab | undefined): CodeEditorFile | null => (
  tab?.fileStack.at(-1) ?? null
);

const findTabByFileIdentity = (
  tabs: CodeEditorTab[],
  fileIdentity: string,
  workspaceRoot: string,
): CodeEditorTab | undefined => (
  tabs.find((tab) => {
    const file = currentFile(tab);
    return file
      ? getWorkspaceFileIdentity(file.path, workspaceRoot) === fileIdentity
      : false;
  })
  ?? tabs.find((tab) => {
    if (tab.dirty) return false;
    const rootFile = tab.fileStack[0];
    return rootFile
      ? getWorkspaceFileIdentity(rootFile.path, workspaceRoot) === fileIdentity
      : false;
  })
);

const shouldResetTabForFile = (
  tab: CodeEditorTab,
  nextFile: CodeEditorFile,
): boolean => {
  const rootFile = tab.fileStack[0];
  return !tab.dirty && (
    currentFile(tab)?.path !== nextFile.path
    || Boolean(rootFile?.diffInfo) !== Boolean(nextFile.diffInfo)
    || (nextFile.diffInfo !== null && rootFile?.diffInfo !== nextFile.diffInfo)
  );
};

type EditorTabsState = {
  tabs: CodeEditorTab[];
  activeTabId: string | null;
};

export const useEditorSidebar = ({
  selectedProject,
  isMobile,
  initialWidth = 600,
}: UseEditorSidebarOptions) => {
  const [tabsState, setTabsState] = useState<EditorTabsState>({
    tabs: [],
    activeTabId: null,
  });
  const nextTabIdRef = useRef(0);
  const [editorWidth, setEditorWidth] = useState(initialWidth);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [hasManualWidth, setHasManualWidth] = useState(false);
  const resizeHandleRef = useRef<HTMLDivElement | null>(null);

  const activeEditorTab = tabsState.tabs.find((tab) => tab.id === tabsState.activeTabId) ?? null;
  const editingFile = currentFile(activeEditorTab ?? undefined);
  const canGoBack = (activeEditorTab?.fileStack.length ?? 0) > 1;
  const parentFile = canGoBack ? activeEditorTab?.fileStack.at(-2) ?? null : null;
  const workspaceRoot = selectedProject?.location?.rootPath || selectedProject?.fullPath || selectedProject?.path || '';
  const recordFileVisit = useGlobalSearch()?.recordFileVisit;
  useEffect(() => {
    if (selectedProject && editingFile?.path && editingFile.projectName === selectedProject.name) {
      recordFileVisit?.(selectedProject, editingFile.path);
    }
  // Record activation, including tab switches and preview links, without tying visits to project-list refreshes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingFile?.path, editingFile?.projectName, selectedProject?.name, workspaceRoot, recordFileVisit]);

  const handleFileOpen = useCallback(
    (filePath: string, diffInfo: CodeEditorDiffInfo | null = null) => {
      const nextFile = buildEditorFile(filePath, selectedProject?.name, workspaceRoot, diffInfo);
      const nextFileIdentity = getWorkspaceFileIdentity(nextFile.path, workspaceRoot);
      setTabsState((previous) => {
        const existing = findTabByFileIdentity(
          previous.tabs,
          nextFileIdentity,
          workspaceRoot,
        );
        if (existing) {
          const shouldResetView = shouldResetTabForFile(existing, nextFile);
          return {
            tabs: shouldResetView
              ? previous.tabs.map((tab) => (
                tab.id === existing.id ? { ...tab, fileStack: [nextFile], dirty: false } : tab
              ))
              : previous.tabs,
            activeTabId: existing.id,
          };
        }

        const nextTab: CodeEditorTab = {
          id: `editor-tab-${nextTabIdRef.current++}`,
          fileStack: [nextFile],
          dirty: false,
        };
        return {
          tabs: [...previous.tabs, nextTab],
          activeTabId: nextTab.id,
        };
      });
    },
    [selectedProject?.name, workspaceRoot],
  );

  // Push onto the stack when following a markdown cross-reference inside preview.
  const handlePreviewFileOpen = useCallback(
    (filePath: string) => {
      const nextFile = buildEditorFile(filePath, selectedProject?.name, workspaceRoot);
      const nextFileIdentity = getWorkspaceFileIdentity(nextFile.path, workspaceRoot);
      setTabsState((previous) => {
        const existing = findTabByFileIdentity(
          previous.tabs,
          nextFileIdentity,
          workspaceRoot,
        );
        if (existing) {
          const shouldResetView = shouldResetTabForFile(existing, nextFile);
          return {
            tabs: shouldResetView
              ? previous.tabs.map((tab) => (
                tab.id === existing.id ? { ...tab, fileStack: [nextFile], dirty: false } : tab
              ))
              : previous.tabs,
            activeTabId: existing.id,
          };
        }

        if (!previous.activeTabId) return previous;
        const activeTab = previous.tabs.find((tab) => tab.id === previous.activeTabId);
        if (activeTab?.dirty) {
          const nextTab: CodeEditorTab = {
            id: `editor-tab-${nextTabIdRef.current++}`,
            fileStack: [nextFile],
            dirty: false,
          };
          return {
            tabs: [...previous.tabs, nextTab],
            activeTabId: nextTab.id,
          };
        }

        return {
          ...previous,
          tabs: previous.tabs.map((tab) => {
            if (tab.id !== previous.activeTabId) return tab;
            const activeFile = currentFile(tab);
            if (activeFile?.path === nextFile.path) return tab;
            return {
              ...tab,
              fileStack: [...tab.fileStack, nextFile],
              dirty: false,
            };
          }),
        };
      });
    },
    [selectedProject?.name, workspaceRoot],
  );

  const handleFileGoBack = useCallback((expectedTab?: CodeEditorTab) => {
    setTabsState((previous) => {
      if (!previous.activeTabId) return previous;
      // A discard dialog may have been open while the active document changed.
      if (expectedTab && previous.tabs.find(tab => tab.id === previous.activeTabId) !== expectedTab) return previous;
      return {
        ...previous,
        tabs: previous.tabs.map((tab) => (
          tab.id === previous.activeTabId && tab.fileStack.length > 1
            ? { ...tab, fileStack: tab.fileStack.slice(0, -1), dirty: false }
            : tab
        )),
      };
    });
  }, []);

  const handleTabSelect = useCallback((tabId: string) => {
    setTabsState((previous) => (
      previous.tabs.some((tab) => tab.id === tabId)
        ? { ...previous, activeTabId: tabId }
        : previous
    ));
  }, []);

  const handleTabClose = useCallback((tabId: string) => {
    setTabsState((previous) => {
      const closingIndex = previous.tabs.findIndex((tab) => tab.id === tabId);
      if (closingIndex === -1) return previous;

      const tabs = previous.tabs.filter((tab) => tab.id !== tabId);
      if (previous.activeTabId !== tabId) {
        return { ...previous, tabs };
      }

      const nextActiveTab = tabs[closingIndex] ?? tabs[closingIndex - 1] ?? null;
      return {
        tabs,
        activeTabId: nextActiveTab?.id ?? null,
      };
    });
  }, []);

  const handleTabsClose = useCallback((tabIds: string[]) => {
    const closingTabIds = new Set(tabIds);
    if (closingTabIds.size === 0) return;

    setTabsState((previous) => {
      const activeIndex = previous.tabs.findIndex((tab) => tab.id === previous.activeTabId);
      const tabs = previous.tabs.filter((tab) => !closingTabIds.has(tab.id));
      if (tabs.length === previous.tabs.length) return previous;
      if (!previous.activeTabId || !closingTabIds.has(previous.activeTabId)) {
        return { ...previous, tabs };
      }

      const nextActiveTab = previous.tabs
        .slice(activeIndex + 1)
        .find((tab) => !closingTabIds.has(tab.id))
        ?? previous.tabs
          .slice(0, activeIndex)
          .reverse()
          .find((tab) => !closingTabIds.has(tab.id))
        ?? null;

      return {
        tabs,
        activeTabId: nextActiveTab?.id ?? null,
      };
    });
  }, []);

  const handleTabDirtyChange = useCallback((tabId: string, dirty: boolean) => {
    setTabsState((previous) => {
      const tab = previous.tabs.find((candidate) => candidate.id === tabId);
      if (!tab || tab.dirty === dirty) return previous;
      return {
        ...previous,
        tabs: previous.tabs.map((candidate) => (
          candidate.id === tabId ? { ...candidate, dirty } : candidate
        )),
      };
    });
  }, []);

  const handleFileRename = useCallback((oldPath: string, newPath: string) => {
    const normalizedOldPath = canonicalizeWorkspaceFilePath(oldPath, workspaceRoot);
    const normalizedNewPath = canonicalizeWorkspaceFilePath(newPath, workspaceRoot);
    setTabsState((previous) => ({
      ...previous,
      tabs: previous.tabs.map((tab) => ({
        ...tab,
        fileStack: tab.fileStack.map((file) => {
          if (!isWorkspacePathAtOrBelow(file.path, normalizedOldPath, workspaceRoot)) return file;
          const path = `${normalizedNewPath}${file.path.slice(normalizedOldPath.length)}`;
          const preserveDirtyBuffer = tab.dirty && currentFile(tab)?.path === file.path;
          return {
            ...file,
            path,
            name: path.split('/').pop() || file.name,
            renamedFromPath: preserveDirtyBuffer ? file.path : undefined,
          };
        }),
      })),
    }));
  }, [workspaceRoot]);

  const handleFileDelete = useCallback((deletedPath: string) => {
    const normalizedDeletedPath = canonicalizeWorkspaceFilePath(deletedPath, workspaceRoot);
    setTabsState((previous) => {
      const tabs = previous.tabs.flatMap((tab) => {
        const fileStack = tab.fileStack.filter(
          (file) => !isWorkspacePathAtOrBelow(
            file.path,
            normalizedDeletedPath,
            workspaceRoot,
          ),
        );
        if (!fileStack.length) return [];
        if (fileStack.length === tab.fileStack.length) return [tab];
        return [{ ...tab, fileStack, dirty: tab.dirty && fileStack.at(-1) === currentFile(tab) }];
      });

      const activeStillExists = tabs.some((tab) => tab.id === previous.activeTabId);
      return {
        tabs,
        activeTabId: activeStillExists ? previous.activeTabId : tabs.at(-1)?.id ?? null,
      };
    });
  }, [workspaceRoot]);

  // Close all open file tabs when the user switches to a different project so
  // we don't carry a Project A file across into Project B's view. Switching
  // sessions within the same project keeps the editor open because
  // `selectedProject?.name` stays the same.
  useEffect(() => {
    setTabsState({ tabs: [], activeTabId: null });
    setEditorExpanded(false);
  }, [selectedProject?.name]);

  const handleToggleEditorExpand = useCallback(() => {
    setEditorExpanded((previous) => !previous);
  }, []);

  const handleResizeStart = useCallback(
    (event: ReactMouseEvent<HTMLDivElement>) => {
      if (isMobile) {
        return;
      }

      // After first drag interaction, the editor width is user-controlled.
      setHasManualWidth(true);
      setIsResizing(true);
      event.preventDefault();
    },
    [isMobile],
  );

  useEffect(() => {
    const moveBatch = createFrameBatcher((event: globalThis.MouseEvent) => {
      if (!isResizing) {
        return;
      }

      // Get the main container (parent of EditorSidebar's parent) that contains both left content and editor
      const editorContainer = resizeHandleRef.current?.parentElement;
      const mainContainer = editorContainer?.parentElement;
      if (!mainContainer) {
        return;
      }

      const containerRect = mainContainer.getBoundingClientRect();
      // Calculate new editor width: distance from mouse to right edge of main container
      const newWidth = containerRect.right - event.clientX;

      const minWidth = 300;
      const maxWidth = containerRect.width * 0.8;

      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setEditorWidth(newWidth);
      }
    });
    const handleMouseMove = moveBatch.schedule;

    const handleMouseUp = () => {
      moveBatch.flush();
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      moveBatch.cancel();
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing]);

  return {
    editorTabs: tabsState.tabs,
    activeEditorTabId: tabsState.activeTabId,
    activeFilePath: editingFile?.path ?? null,
    editingFile,
    canGoBack,
    parentFile,
    editorWidth,
    editorExpanded,
    hasManualWidth,
    resizeHandleRef,
    handleFileOpen,
    handlePreviewFileOpen,
    handleFileGoBack,
    handleTabSelect,
    handleTabClose,
    handleTabsClose,
    handleTabDirtyChange,
    handleFileRename,
    handleFileDelete,
    handleToggleEditorExpand,
    handleResizeStart,
  };
};
