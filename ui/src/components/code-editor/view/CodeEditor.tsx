import { EditorView } from '@codemirror/view';
import { unifiedMergeView } from '@codemirror/merge';
import { EditorSelection, type Extension } from '@codemirror/state';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../../utils/api';
import { useCodeEditorDocument } from '../hooks/useCodeEditorDocument';
import { useTheme } from '../../../contexts/ThemeContext';
import { useCodeEditorSettings } from '../hooks/useCodeEditorSettings';
import { useDomFileSearch } from '../hooks/useDomFileSearch';
import { useFileSearchShortcut } from '../hooks/useFileSearchShortcut';
import { useGlobalSearch } from '../../global-search/GlobalSearchContext';
import { useEditorKeyboardShortcuts } from '../hooks/useEditorKeyboardShortcuts';
import type { CodeEditorFile } from '../types/types';
import { createMinimapExtension, createScrollToFirstChunkExtension, getLanguageExtensions } from '../utils/editorExtensions';
import { getEditorStyles } from '../utils/editorStyles';
import { createEditorToolbarPanelExtension } from '../utils/editorToolbarPanel';
import { findTextSearchMatches } from '../utils/fileSearch';
import { setFileSearchHighlights } from '../utils/searchHighlights';
import CodeEditorBinaryFile from './subcomponents/CodeEditorBinaryFile';
import CodeEditorFooter from './subcomponents/CodeEditorFooter';
import CodeEditorHeader from './subcomponents/CodeEditorHeader';
import CodeEditorLoadError from './subcomponents/CodeEditorLoadError';
import CodeEditorLoadingState from './subcomponents/CodeEditorLoadingState';
import CodeEditorSurface from './subcomponents/CodeEditorSurface';
import FloatingFileSearchControls from './subcomponents/FloatingFileSearchControls';
import { isBuiltinOfficeFile } from '../utils/binaryFile';
import DocumentViewer from '../../document-viewer/DocumentViewer';

type CodeEditorProps = {
  file: CodeEditorFile;
  onClose: () => void;
  projectPath?: string;
  isSidebar?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: (() => void) | null;
  onPopOut?: (() => void) | null;
  onPreviewFileOpen?: (filePath: string) => void;
  canGoBack?: boolean;
  parentFileName?: string | null;
  onGoBack?: () => void;
  headerPrefix?: ReactNode;
  compactHeader?: boolean;
  isActive?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
};

export default function CodeEditor({
  file,
  onClose,
  projectPath,
  isSidebar = false,
  isExpanded = false,
  onToggleExpand = null,
  onPopOut = null,
  onPreviewFileOpen,
  canGoBack = false,
  parentFileName = null,
  onGoBack,
  headerPrefix,
  compactHeader = false,
  isActive = true,
  onDirtyChange,
}: CodeEditorProps) {
  const { t } = useTranslation('codeEditor');
  const globalSearch = useGlobalSearch();
  const globalSearchTarget = globalSearch?.target;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showDiff, setShowDiff] = useState(Boolean(file.diffInfo));
  const [markdownPreview, setMarkdownPreview] = useState(false);
  const [htmlPreview, setHtmlPreview] = useState(false);
  const [editorView, setEditorView] = useState<EditorView | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQueryState] = useState('');
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);
  const [searchNavigation, setSearchNavigation] = useState<{ query: string; index: number } | null>(null);
  const appliedSearchNavigation = useRef<typeof searchNavigation>(null);
  const consumedGlobalRequest = useRef<string | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const markdownPreviewRootRef = useRef<HTMLDivElement | null>(null);

  const { isDarkMode } = useTheme();
  const {
    wordWrap,
    showMinimap: minimapEnabled,
    lineNumbers: showLineNumbers,
    fontSize,
  } = useCodeEditorSettings();

  const {
    content,
    setContent,
    loading,
    contentReady,
    loadError,
    reload,
    saving,
    saveSuccess,
    saveError,
    isBinary,
    isDirty,
    projectName,
    handleSave,
    handleDownload,
  } = useCodeEditorDocument({
    file,
    projectPath,
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    setShowDiff(Boolean(file.diffInfo));
  }, [file.diffInfo]);

  const isMarkdownFile = useMemo(() => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    return extension === 'md' || extension === 'markdown';
  }, [file.name]);

  const isHtmlFile = useMemo(() => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    return extension === 'html' || extension === 'htm';
  }, [file.name]);

  useEffect(() => {
    setMarkdownPreview(false);
    setHtmlPreview(false);
    setSearchOpen(false);
    setSearchQueryState('');
    setSearchMatchIndex(0);
    setSearchNavigation(null);
  }, [file.path]);

  const htmlPreviewUrl = useMemo(() => {
    if (!isHtmlFile || !projectName) return null;
    return api.projectPreviewUrl(projectName, file.path, projectPath);
  }, [file.path, isHtmlFile, projectName, projectPath]);

  // CodeMirror represents CRLF and CR as LF. Search, synchronization and the
  // rendered buffer must share those offsets; retain raw content for saving.
  const editorContent = useMemo(() => content.replace(/\r\n?/g, '\n'), [content]);
  const textSearchMatches = useMemo(
    () => findTextSearchMatches(editorContent, searchQuery),
    [editorContent, searchQuery],
  );

  // Queue the search selection before the newly loaded editor can accept input.
  useLayoutEffect(() => {
    if (!isActive || !contentReady || globalSearchTarget?.kind !== 'files'
      || globalSearchTarget.project.name !== projectName
      || consumedGlobalRequest.current === globalSearchTarget.requestId
      || !file.path.replace(/\\/g, '/').endsWith(globalSearchTarget.path || '\0')) return;
    const query = globalSearchTarget.line ? globalSearchTarget.query : '';
    const matches = findTextSearchMatches(editorContent, query);
    const lineStart = editorContent.split('\n').slice(0, Math.max(0, (globalSearchTarget.line || 1) - 1))
      .reduce((sum, line) => sum + line.length + 1, 0);
    const matchIndex = matches.findIndex(match => match.from >= lineStart);
    consumedGlobalRequest.current = globalSearchTarget.requestId;
    setSearchQueryState(query);
    setSearchMatchIndex(Math.max(0, matchIndex));
    setSearchNavigation({ query, index: Math.max(0, matchIndex) });
    setSearchOpen(false);
    if (query) { setMarkdownPreview(false); setHtmlPreview(false); }
  }, [globalSearchTarget, isActive, contentReady, projectName, file.path, editorContent]);
  const {
    matchCount: markdownSearchMatchCount,
    highlightStyles: markdownSearchHighlightStyles,
  } = useDomFileSearch({
    rootRef: markdownPreviewRootRef,
    query: searchQuery,
    activeIndex: searchMatchIndex,
    onActiveIndexChange: setSearchMatchIndex,
    enabled: markdownPreview && isMarkdownFile,
    contentKey: content,
  });
  const searchMatchCount = markdownPreview && isMarkdownFile
    ? markdownSearchMatchCount
    : textSearchMatches.length;

  useEffect(() => {
    setSearchMatchIndex((current) => (
      searchMatchCount > 0 ? Math.min(current, searchMatchCount - 1) : 0
    ));
  }, [searchMatchCount]);

  const handleSearchQueryChange = useCallback((query: string) => {
    setSearchQueryState(query);
    setSearchMatchIndex(0);
    setSearchNavigation({ query, index: 0 });
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQueryState('');
    setSearchMatchIndex(0);
    setSearchNavigation(null);
  }, []);

  const openSearch = useCallback(() => {
    if (htmlPreview) {
      setHtmlPreview(false);
    }
    setSearchOpen(true);
  }, [htmlPreview]);

  const toggleSearch = useCallback(() => {
    if (searchOpen) {
      closeSearch();
    } else {
      openSearch();
    }
  }, [closeSearch, openSearch, searchOpen]);

  const moveSearch = useCallback((direction: -1 | 1) => {
    if (searchMatchCount === 0) return;
    const index = (searchMatchIndex + direction + searchMatchCount) % searchMatchCount;
    setSearchMatchIndex(index);
    setSearchNavigation({ query: searchQuery, index });
  }, [searchMatchCount, searchMatchIndex, searchQuery]);

  const handleEditorViewChange = useCallback((view: EditorView | null) => {
    setEditorView(view);
  }, []);

  useFileSearchShortcut({
    containerRef: surfaceRef,
    enabled: isActive,
    onOpen: openSearch,
  });

  useEffect(() => {
    if (!editorView || markdownPreview || htmlPreview) return;
    editorView.dispatch({
      effects: setFileSearchHighlights.of({ matches: textSearchMatches, activeIndex: searchMatchIndex }),
    });
  }, [editorView, htmlPreview, markdownPreview, textSearchMatches, searchMatchIndex]);

  useEffect(() => {
    if (
      !editorView
      || markdownPreview
      || htmlPreview
      || !isActive || loading
      || !searchNavigation
      || appliedSearchNavigation.current === searchNavigation
      || editorView.state.doc.toString() !== editorContent
    ) {
      return;
    }
    // Document changes refresh decorations above, but must never take the
    // selection away from typing. Only explicit navigation requests select.
    appliedSearchNavigation.current = searchNavigation;
    const matches = findTextSearchMatches(editorContent, searchNavigation.query);
    const match = matches[Math.min(searchNavigation.index, matches.length - 1)];
    if (!match) return;
    editorView.dispatch({
      selection: { anchor: match.from, head: match.to },
      effects: EditorView.scrollIntoView(EditorSelection.range(match.from, match.to), { y: 'center', x: 'center' }),
    });
  }, [
    editorView,
    htmlPreview,
    markdownPreview,
    isActive,
    loading,
    editorContent,
    searchNavigation,
  ]);

  const minimapExtension = useMemo(
    () => (
      createMinimapExtension({
        file,
        showDiff,
        minimapEnabled,
        isDarkMode,
      })
    ),
    [file, isDarkMode, minimapEnabled, showDiff],
  );

  const scrollToFirstChunkExtension = useMemo(
    () => createScrollToFirstChunkExtension({ file, showDiff }),
    [file, showDiff],
  );

  const toolbarPanelExtension = useMemo(
    () => (
      createEditorToolbarPanelExtension({
        file,
        showDiff,
        isSidebar,
        isExpanded,
        onToggleDiff: () => setShowDiff((previous) => !previous),
        onPopOut: compactHeader ? null : onPopOut,
        onToggleExpand: compactHeader ? null : onToggleExpand,
        labels: {
          changes: t('toolbar.changes'),
          previousChange: t('toolbar.previousChange'),
          nextChange: t('toolbar.nextChange'),
          hideDiff: t('toolbar.hideDiff'),
          showDiff: t('toolbar.showDiff'),
          collapse: t('toolbar.collapse'),
          expand: t('toolbar.expand'),
        },
      })
    ),
    [compactHeader, file, isExpanded, isSidebar, onPopOut, onToggleExpand, showDiff, t],
  );

  const extensions = useMemo(() => {
    const allExtensions: Extension[] = [
      ...getLanguageExtensions(file.name),
      ...toolbarPanelExtension,
    ];

    if (file.diffInfo && showDiff && file.diffInfo.old_string !== undefined) {
      allExtensions.push(
        unifiedMergeView({
          original: file.diffInfo.old_string,
          mergeControls: false,
          highlightChanges: true,
          syntaxHighlightDeletions: false,
          gutter: true,
        }),
      );
      allExtensions.push(...scrollToFirstChunkExtension);
    }

    allExtensions.push(...minimapExtension);

    if (wordWrap) {
      allExtensions.push(EditorView.lineWrapping);
    }

    return allExtensions;
  }, [
    file.diffInfo,
    file.name,
    minimapExtension,
    scrollToFirstChunkExtension,
    showDiff,
    toolbarPanelExtension,
    wordWrap,
  ]);

  useEditorKeyboardShortcuts({
    onSave: handleSave,
    onClose,
    onGoBack,
    canGoBack,
    dependency: content,
    enabled: isActive,
  });

  if (loading) {
    return (
      <CodeEditorLoadingState
        isDarkMode={isDarkMode}
        isSidebar={isSidebar}
        loadingText={t('loading', { fileName: file.name })}
        headerPrefix={headerPrefix}
      />
    );
  }

  if (loadError) {
    return (
      <CodeEditorLoadError
        file={file}
        isDarkMode={isDarkMode}
        isSidebar={isSidebar}
        errorMessage={loadError}
        onRetry={reload}
        onClose={onClose}
        headerPrefix={headerPrefix}
        labels={{
          title: t('loadError.title'),
          description: t('loadError.description', { fileName: file.name }),
          retry: t('loadError.retry'),
          close: t('actions.close'),
        }}
      />
    );
  }

  if (isBuiltinOfficeFile(file.name)) {
    return (
      <DocumentViewer
        // Key by file path so switching files remounts a clean editor
        // (viewers hold their own dirty/undo state).
        key={file.path}
        file={file}
        projectName={projectName}
        isSidebar={isSidebar}
        isFullscreen={isFullscreen}
        // Forward the file tab bar and dirty state so office documents keep
        // the editor tab strip, the tab modified-dot, and the tab-close
        // unsaved-changes guard (EditorSidebar passes both to every editor).
        headerPrefix={headerPrefix}
        onDirtyChange={onDirtyChange}
        onClose={onClose}
        onToggleFullscreen={() => setIsFullscreen((previous) => !previous)}
      />
    );
  }

  if (isBinary) {
    return (
      <CodeEditorBinaryFile
        file={file}
        projectName={projectName}
        isSidebar={isSidebar}
        compactHeader={compactHeader}
        isFullscreen={isFullscreen}
        isExpanded={isExpanded}
        onClose={onClose}
        onToggleFullscreen={() => setIsFullscreen((previous) => !previous)}
        onToggleExpand={onToggleExpand}
        title={t('binaryFile.title', 'Binary File')}
        message={t('binaryFile.message', 'The file "{{fileName}}" cannot be displayed in the text editor because it is a binary file.', { fileName: file.name })}
        headerPrefix={headerPrefix}
      />
    );
  }

  const outerContainerClassName = isSidebar
    ? 'w-full h-full flex flex-col'
    : `fixed inset-0 z-[9999] md:bg-black/40 md:backdrop-blur-sm md:flex md:items-center md:justify-center md:p-4 ${isFullscreen ? 'md:p-0' : ''}`;

  const innerContainerClassName = isSidebar
    ? 'bg-white dark:bg-neutral-950 flex flex-col w-full h-full'
    : `bg-white dark:bg-neutral-950 flex flex-col w-full h-full md:rounded-xl md:border md:border-neutral-200 dark:md:border-neutral-800${
      isFullscreen
        ? ' md:w-full md:h-full md:rounded-none md:border-0'
        : ' md:w-full md:max-w-6xl md:h-[80vh] md:max-h-[80vh] md:shadow-xl'
    }`;

  return (
    <>
      <style>{getEditorStyles(isDarkMode)}</style>
      <style>{markdownSearchHighlightStyles}</style>
      <div className={outerContainerClassName}>
        <div
          ref={surfaceRef}
          data-file-search-surface
          className={innerContainerClassName}
        >
          <div className={compactHeader ? 'relative flex min-w-0 shrink-0' : 'relative shrink-0'}>
            {headerPrefix ? <div className="min-w-0 flex-1">{headerPrefix}</div> : null}
            <CodeEditorHeader
              file={file}
              isSidebar={isSidebar}
              isFullscreen={isFullscreen}
              isMarkdownFile={isMarkdownFile}
              isHtmlFile={isHtmlFile}
              markdownPreview={markdownPreview}
              htmlPreview={htmlPreview}
              saving={saving}
              saveSuccess={saveSuccess}
              isExpanded={isExpanded}
              onToggleExpand={onToggleExpand}
              canGoBack={canGoBack}
              parentFileName={parentFileName}
              onGoBack={onGoBack}
              onToggleMarkdownPreview={() => {
                if (isHtmlFile) {
                  if (!htmlPreview) {
                    closeSearch();
                  }
                  setHtmlPreview((previous) => !previous);
                } else {
                  setMarkdownPreview((previous) => !previous);
                }
              }}
              searchOpen={searchOpen}
              onToggleSearch={globalSearch ? null : toggleSearch}
              onDownload={handleDownload}
              onSave={handleSave}
              onToggleFullscreen={() => setIsFullscreen((previous) => !previous)}
              onClose={onClose}
              showClose={!headerPrefix}
              compact={compactHeader}
              labels={{
                showingChanges: t('header.showingChanges'),
                editMarkdown: t('actions.editMarkdown'),
                previewMarkdown: t('actions.previewMarkdown'),
                editHtml: t('actions.editHtml'),
                previewHtml: t('actions.previewHtml'),
                download: t('actions.download'),
                save: t('actions.save'),
                saving: t('actions.saving'),
                saved: t('actions.saved'),
                fullscreen: t('actions.fullscreen'),
                exitFullscreen: t('actions.exitFullscreen'),
                expand: t('actions.expand', { defaultValue: 'Expand to full width' }),
                collapse: t('actions.collapse', { defaultValue: 'Collapse to split view' }),
                close: t('actions.close'),
                goBack: t('actions.goBack'),
                search: t('builtinOfficePreview.search'),
              }}
            />
            {searchOpen ? (
              <FloatingFileSearchControls
                query={searchQuery}
                onQueryChange={handleSearchQueryChange}
                matchIndex={searchMatchIndex}
                matchCount={searchMatchCount}
                onPrevious={() => moveSearch(-1)}
                onNext={() => moveSearch(1)}
                onClose={closeSearch}
                searchLabel={t('builtinOfficePreview.search')}
                placeholder={t('builtinOfficePreview.searchPlaceholder')}
                previousLabel={t('pdfToolbar.previousResult')}
                nextLabel={t('pdfToolbar.nextResult')}
                closeLabel={t('builtinOfficePreview.closeSearch')}
                noMatchesLabel={t('builtinOfficePreview.noMatches')}
              />
            ) : null}
          </div>

          {saveError && (
            <div className="border-b border-red-200/60 bg-red-50 px-4 py-1.5 text-xxs text-red-700 dark:border-red-900/40 dark:bg-red-900/10 dark:text-red-300">
              {saveError}
            </div>
          )}

          <div className="flex-1 overflow-hidden">
            <CodeEditorSurface
              content={editorContent}
              onChange={setContent}
              markdownPreview={markdownPreview}
              isMarkdownFile={isMarkdownFile}
              htmlPreview={htmlPreview}
              isHtmlFile={isHtmlFile}
              htmlPreviewUrl={htmlPreviewUrl}
              fileName={file.name}
              isDarkMode={isDarkMode}
              fontSize={Number(fontSize)}
              showLineNumbers={showLineNumbers}
              extensions={extensions}
              baseFilePath={file.path}
              onFileOpen={onPreviewFileOpen}
              previewRootRef={markdownPreviewRootRef}
              onEditorViewChange={handleEditorViewChange}
            />
          </div>

          <CodeEditorFooter
            content={content}
            linesLabel={t('footer.lines')}
            charactersLabel={t('footer.characters')}
            shortcutsLabel={t('footer.shortcuts')}
          />
        </div>
      </div>
    </>
  );
}
