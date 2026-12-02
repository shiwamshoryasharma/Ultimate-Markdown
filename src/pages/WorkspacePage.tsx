import { isDocumentDirty } from '@/types/document'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { EditorView } from '@codemirror/view'
import {
  BookOpen,
  Check,
  Copy,
  FileInput,
  FilePlus2,
  FileText,
  FolderOpen,
  List as ListIcon,
  Maximize2,
  Minimize2,
  PanelLeft,
  PanelRight,
  Rows3,
  Share2,
  Save,
  SquareSplitHorizontal,
} from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { TopAppBar } from '@/components/layout/TopAppBar'
import { StatusBar } from '@/components/layout/StatusBar'
import { Resizer } from '@/components/layout/Resizer'
import { ExplorerPanel } from '@/components/explorer/ExplorerPanel'
import { DocumentTabs } from '@/components/editor/DocumentTabs'
import { EditorToolbar } from '@/components/editor/EditorToolbar'
import { MarkdownEditor } from '@/components/editor/MarkdownEditor'
import { DocumentReader } from '@/components/preview/DocumentReader'
import { TocPanel } from '@/components/toc/TocPanel'
import { IconButton } from '@/components/common/IconButton'
import { Button } from '@/components/common/Button'
import { EmptyState } from '@/components/common/EmptyState'
import { Toast } from '@/components/common/Toast'
import { BottomSheet } from '@/components/common/BottomSheet'
import { useWorkspaceStore } from '@/stores/workspaceStore'
import { useDocumentStore } from '@/stores/documentStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useViewport } from '@/hooks/useViewport'
import { useFileDrop } from '@/hooks/useFileDrop'
import { computeDocumentStats } from '@/services/markdown/documentStats'
import { downloadTextFile } from '@/utils/downloadFile'
import { needsConversion } from '@/services/import/fileKinds'
import { setEditorView } from '@/services/markdown/editorBridge'
import { addUnsavedDocument } from '@/stores/documentStore'
import styles from './WorkspacePage.module.css'

type ViewMode = 'split' | 'edit' | 'preview'
type MobileTab = 'files' | 'edit' | 'preview'

export function WorkspacePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const viewport = useViewport()

  const workspace = useWorkspaceStore((state) => state.workspace)
  const wsError = useWorkspaceStore((state) => state.error)
  const clearWsError = useWorkspaceStore((state) => state.clearError)
  const openFolder = useWorkspaceStore((state) => state.openFolder)
  const openFile = useWorkspaceStore((state) => state.openFile)
  const openDropped = useWorkspaceStore((state) => state.openDropped)

  const documents = useDocumentStore((state) => state.documents)
  const activeId = useDocumentStore((state) => state.activeId)
  const updateContent = useDocumentStore((state) => state.updateContent)
  const createNewDocument = useDocumentStore((state) => state.createNewDocument)
  const saveDocument = useDocumentStore((state) => state.saveDocument)
  const saveDocumentAs = useDocumentStore((state) => state.saveDocumentAs)
  const saving = useDocumentStore((state) => state.saving)
  const docError = useDocumentStore((state) => state.error)
  const clearDocError = useDocumentStore((state) => state.clearError)
  const openDocument = useDocumentStore((state) => state.openDocument)

  const editorSettings = useSettingsStore((state) => state.editor)
  const previewSettings = useSettingsStore((state) => state.preview)

  const activeDocument = activeId ? documents.get(activeId) : null
  const [explorerCollapsed, setExplorerCollapsed] = useState(() => viewport !== 'desktop')
  const [explorerWidth, setExplorerWidth] = useState(280)
  const [tocOpen, setTocOpen] = useState(false)
  const [editorSplit, setEditorSplit] = useState(50)
  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [mobileTab, setMobileTab] = useState<MobileTab>('edit')
  const [readerMode, setReaderMode] = useState(() => searchParams.get('reader') === '1')

  const editorViewRef = useRef<EditorView | null>(null)
  const previewScrollRef = useRef<HTMLDivElement | null>(null)

  const exitReaderMode = useCallback(() => {
    setReaderMode(false)
    if (searchParams.get('reader')) {
      const next = new URLSearchParams(searchParams)
      next.delete('reader')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const handleContentChange = useCallback(
    (value: string) => {
      if (activeId) updateContent(activeId, value)
    },
    [activeId, updateContent],
  )

  const handleSave = useCallback(async () => {
    const current=useDocumentStore.getState()
    const doc=current.activeId?current.documents.get(current.activeId):undefined
    if (!doc) return
    const result = await saveDocument(doc.id)
    if (result === 'unsupported') {
      downloadTextFile(doc.content, doc.node.name)
    }
  }, [saveDocument])

  const handleSaveAs = useCallback(async () => {
    const current=useDocumentStore.getState()
    const doc=current.activeId?current.documents.get(current.activeId):undefined
    if (!doc) return
    const result = await saveDocumentAs(doc.id)
    if (result === 'unsupported') {
      downloadTextFile(doc.content, doc.node.name)
    }
  }, [saveDocumentAs])

  const handleNavigateToDocument = useCallback(
    (path: string) => {
      const node = workspace?.filesById.get(path)
      if (node) void openDocument(node)
    },
    [workspace, openDocument],
  )

  // Convert PDF, Word, Excel or HTML straight into editable Markdown, without leaving the editor.
  const importInput = useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState('')
  const [importNotice, setImportNotice] = useState('')
  const importIntoEditor = useCallback(async (files: File[]) => {
    if (!files.length) return
    setImportNotice(''); setImportStatus('Converting…')
    try {
      const [{ convertFiles }, { importedSources }, { useHistoryStore }] = await Promise.all([import('@/services/import/convertFiles'), import('@/services/import/serialize'), import('@/stores/historyStore')])
      const { documents, failures } = await convertFiles(files, { signal: new AbortController().signal, progress: setImportStatus })
      const sources = importedSources(documents).filter(source => source.content.trim())
      sources.forEach((source, index) => addUnsavedDocument(source.path, source.content, source.embeddedAssets, index === sources.length - 1))
      useHistoryStore.getState().record(documents)
      setImportNotice(failures.join(' '))
    } finally { setImportStatus('') }
  }, [])
  useEffect(() => {
    const open = () => importInput.current?.click()
    window.addEventListener('um-import-into-editor', open)
    return () => window.removeEventListener('um-import-into-editor', open)
  }, [])
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const [fullscreen, setFullscreen] = useState(() => !!document.fullscreenElement)
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else void document.documentElement.requestFullscreen().catch(() => undefined)
  }, [])
  const copyMarkdown = async () => {
    if (!activeDocument) return
    try { await navigator.clipboard.writeText(activeDocument.content); setCopied(true); window.setTimeout(() => setCopied(false), 1600) }
    catch { /* clipboard blocked: the user can still select and copy from the editor */ }
  }
  // Chrome reserves Ctrl+N for a browser window; use Ctrl+Alt+N for documents.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const isMod = event.ctrlKey || event.metaKey
      if (!isMod) return
      const key = event.key.toLowerCase()
      if (event.altKey && event.code === 'KeyF' && document.fullscreenEnabled) { event.preventDefault(); toggleFullscreen(); return }
      if (key === 's') {
        event.preventDefault()
        if (event.shiftKey) void handleSaveAs()
        else void handleSave()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [handleSave, handleSaveAs, createNewDocument, toggleFullscreen])

  useEffect(()=>{
    const create=(event:KeyboardEvent)=>{if(event.ctrlKey&&event.altKey&&event.code==='KeyN'&&!event.shiftKey){event.preventDefault();event.stopPropagation();if(document.querySelector('dialog[open]'))return;createNewDocument();exitReaderMode();setMobileTab('edit');requestAnimationFrame(()=>editorViewRef.current?.focus())}}
    window.addEventListener('keydown',create,true);return()=>window.removeEventListener('keydown',create,true)
  },[createNewDocument,exitReaderMode])

  const { dragActive, dragHandlers } = useFileDrop(async (dataTransfer) => {
    const files = Array.from(dataTransfer.files)
    const hasFolder = Array.from(dataTransfer.items ?? []).some((item) => item.webkitGetAsEntry?.()?.isDirectory)
    if (!hasFolder && files.length && files.every(needsConversion)) { await importIntoEditor(files); return }
    await openDropped(dataTransfer)
  })

  const stats = useMemo(
    () => (activeDocument ? computeDocumentStats(activeDocument.content) : null),
    [activeDocument],
  )

  const handleExplorerResize = useCallback((deltaX: number) => {
    setExplorerWidth((width) => Math.min(480, Math.max(200, width + deltaX)))
  }, [])

  const handleSplitResize = useCallback((deltaX: number) => {
    setEditorSplit((split) => {
      const containerWidth = previewScrollRef.current?.parentElement?.clientWidth ?? 1000
      const deltaPercent = (deltaX / containerWidth) * 100
      return Math.min(80, Math.max(20, split + deltaPercent))
    })
  }, [])

  const isDirty = !!activeDocument && isDocumentDirty(activeDocument)

  const topBarActions = (
    <>
      {viewport === 'desktop' && (
        <IconButton
          icon={<PanelLeft />}
          label={explorerCollapsed ? 'Show explorer' : 'Hide explorer'}
          active={!explorerCollapsed}
          onClick={() => setExplorerCollapsed((v) => !v)}
        />
      )}
      {viewport !== 'mobile' && (
        <IconButton icon={<PanelRight />} label={tocOpen ? 'Hide table of contents' : 'Show table of contents'} active={tocOpen} onClick={() => setTocOpen((v) => !v)} />
      )}
      {viewport !== 'mobile' && !readerMode && (
        <IconButton
          icon={<SquareSplitHorizontal />}
          label="Toggle split view"
          active={viewMode === 'split'}
          onClick={() => setViewMode((mode) => (mode === 'split' ? 'edit' : 'split'))}
        />
      )}
      <IconButton icon={<FileInput />} label="Import PDF, Word, Excel or HTML into the editor" onClick={() => importInput.current?.click()} />
      <input ref={importInput} type="file" hidden multiple accept=".pdf,.doc,.docx,.xlsx,.xlsm,.html,.htm" onChange={(event) => { const files = Array.from(event.target.files ?? []); event.target.value = ''; void importIntoEditor(files) }} />
      {activeDocument && !readerMode && <IconButton icon={copied ? <Check /> : <Copy />} label={copied ? 'Copied Markdown' : 'Copy Markdown'} onClick={() => void copyMarkdown()} />}
      {activeDocument && !readerMode && <IconButton icon={<Share2 />} label="Export this document (PDF, Word, HTML, Excel, text)" onClick={() => navigate('/converter?mode=export', { state: { fromEditor: true } })} />}
      {document.fullscreenEnabled && <IconButton icon={fullscreen ? <Minimize2 /> : <Maximize2 />} label={fullscreen ? 'Exit full screen (Ctrl+Alt+F)' : 'Full screen (Ctrl+Alt+F)'} active={fullscreen} onClick={toggleFullscreen} />}
      <IconButton icon={<BookOpen />} label={readerMode ? 'Exit reader mode' : 'Reader mode'} active={readerMode} onClick={() => (readerMode ? exitReaderMode() : setReaderMode(true))} />
      {activeDocument && !readerMode && (
        <Button variant="filled" size="sm" icon={<Save />} onClick={() => void handleSave()} disabled={saving || !isDirty}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      )}
    </>
  )

  const statusLeft = stats && activeDocument ? (
    <>
      <span>{activeDocument.node.path}</span>
      <span>{stats.words} words</span>
      <span>{stats.characters} characters</span>
      <span>{stats.lines} lines</span>
      {importStatus && <span role="status">{importStatus}</span>}
      <span>{stats.readingTimeMinutes} min read</span>
    </>
  ) : (
    <span>No document selected</span>
  )

  const statusRight = workspace ? (
    <span>{workspace.rootName} · {workspace.filesById.size} file{workspace.filesById.size === 1 ? '' : 's'}</span>
  ) : (
    <span>No folder open</span>
  )

  if (readerMode && activeDocument) {
    return (
      <AppShell topBar={<TopAppBar actions={topBarActions} />}>
        <div className={styles.readerWithTabs}><DocumentTabs/><div className={styles.readerRoot}>
          <div className={styles.readerScroll} ref={previewScrollRef}>
            <DocumentReader
              content={activeDocument.content}
              documentPath={activeDocument.node.path}
              workspace={workspace}
              onNavigateToDocument={handleNavigateToDocument}
              fontSize={previewSettings.fontSize}
              contentWidth={previewSettings.contentWidth}
            />
          </div>
          {tocOpen && (
            <div className={styles.readerToc}>
              <TocPanel content={activeDocument.content} scrollContainerRef={previewScrollRef} />
            </div>
          )}
        </div></div>
      </AppShell>
    )
  }

  const showExplorer = viewport === 'mobile' ? mobileTab === 'files' : !explorerCollapsed
  const showEditorPane = viewport === 'mobile' ? mobileTab === 'edit' : viewMode !== 'preview'
  const showPreviewPane = viewport === 'mobile' ? mobileTab === 'preview' : viewMode !== 'edit'
  const showSplitResizer = viewport !== 'mobile' && viewMode === 'split'

  return (
    <AppShell
      topBar={<TopAppBar actions={topBarActions} />}
      statusBar={<StatusBar left={statusLeft} right={statusRight} />}
    >
      <div className={styles.page}>
      <div className={styles.workspace} {...dragHandlers}>
        {showExplorer && viewport !== 'mobile' && (
          <>
            <div className={styles.explorerContainer} style={{ width: explorerWidth }}>
              <ExplorerPanel />
            </div>
            <Resizer onResize={handleExplorerResize} ariaLabel="Resize file explorer" />
          </>
        )}
        {showExplorer && viewport === 'mobile' && (
          <div className={styles.mobilePane}>
            <ExplorerPanel />
          </div>
        )}

        {viewport !== 'mobile' && (
          <div className={styles.center}>
            <DocumentTabs />
            {!activeDocument ? (
              <EmptyState
                icon={<FileText />}
                title="No document selected"
                description="Open a file or folder, or start a new document, to begin."
                action={
                  <div className={styles.emptyActions}>
                    <Button variant="tonal" icon={<FolderOpen />} onClick={() => void openFolder()}>
                      Open Folder
                    </Button>
                    <Button variant="tonal" icon={<FileText />} onClick={() => void openFile()}>
                      Open File
                    </Button>
                    <Button variant="filled" icon={<FilePlus2 />} onClick={() => createNewDocument()}>
                      New Document
                    </Button>
                  </div>
                }
              />
            ) : (
              <>
                <EditorToolbar getView={() => editorViewRef.current} />
                <div className={styles.splitArea}>
                  {showEditorPane && (
                    <div className={styles.editorPane} style={{ width: viewMode === 'split' ? `${editorSplit}%` : '100%' }}>
                      <MarkdownEditor
                        key={activeId}
                        initialValue={activeDocument.content}
                        onChange={handleContentChange}
                        settings={editorSettings}
                        onViewReady={(view) => {
                          editorViewRef.current = view
                          setEditorView(view)
                        }}
                      />
                    </div>
                  )}
                  {showSplitResizer && <Resizer onResize={handleSplitResize} ariaLabel="Resize editor and preview" />}
                  {showPreviewPane && (
                    <div
                      className={styles.previewPane}
                      ref={previewScrollRef}
                      style={{ width: viewMode === 'split' ? `${100 - editorSplit}%` : '100%' }}
                    >
                      <DocumentReader
                        content={activeDocument.content}
                        documentPath={activeDocument.node.path}
                        workspace={workspace}
                        onNavigateToDocument={handleNavigateToDocument}
                        fontSize={previewSettings.fontSize}
                        contentWidth={previewSettings.contentWidth}
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {viewport === 'mobile' && mobileTab === 'edit' && (
          <div className={styles.mobilePane}>
            <DocumentTabs />
            {!activeDocument ? (
              <EmptyState icon={<FileText />} title="No document selected" description="Open a file from the Files tab, or start a new one." />
            ) : (
              <>
                <EditorToolbar getView={() => editorViewRef.current} />
                <div className={styles.editorPane} style={{ width: '100%', flex: 1 }}>
                  <MarkdownEditor
                    key={activeId}
                    initialValue={activeDocument.content}
                    onChange={handleContentChange}
                    settings={editorSettings}
                    onViewReady={(view) => {
                      editorViewRef.current = view
                          setEditorView(view)
                    }}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {viewport === 'mobile' && mobileTab === 'preview' && (
          <div className={styles.mobilePane}>
            <DocumentTabs />
            {!activeDocument ? (
              <EmptyState icon={<FileText />} title="Nothing to preview" description="Open or write a document first." />
            ) : (
              <>
                <div className={styles.previewPane} ref={previewScrollRef} style={{ width: '100%' }}>
                  <DocumentReader
                    content={activeDocument.content}
                    documentPath={activeDocument.node.path}
                    workspace={workspace}
                    onNavigateToDocument={handleNavigateToDocument}
                    fontSize={previewSettings.fontSize}
                    contentWidth={previewSettings.contentWidth}
                  />
                </div>
                <IconButton
                  className={styles.mobileTocFab}
                  icon={<ListIcon />}
                  label="Table of contents"
                  variant="filled"
                  size="lg"
                  onClick={() => setTocOpen(true)}
                />
              </>
            )}
          </div>
        )}

        {viewport !== 'mobile' && tocOpen && activeDocument && (
          <div className={styles.tocContainer}>
            <TocPanel content={activeDocument.content} scrollContainerRef={previewScrollRef} />
          </div>
        )}

        {dragActive && (
          <div className={styles.dropOverlay} aria-hidden="true">
            <div className={styles.dropCard}>
              <FolderOpen className={styles.dropIcon} />
              <p>Drop to add to this workspace</p>
            </div>
          </div>
        )}

        {(wsError || docError) && (
          <div className={styles.toastStack}>
            {importNotice && <Toast message={importNotice} onDismiss={() => setImportNotice('')} />}
            {wsError && <Toast message={wsError} onDismiss={clearWsError} />}
            {docError && <Toast message={docError} onDismiss={clearDocError} />}
          </div>
        )}
      </div>

      {viewport === 'mobile' && (
        <nav className={styles.mobileTabs} aria-label="Workspace sections">
          <button type="button" className={mobileTab === 'files' ? styles.mobileTabActive : styles.mobileTab} onClick={() => setMobileTab('files')}>
            <FolderOpen />
            <span>Files</span>
          </button>
          <button type="button" className={mobileTab === 'edit' ? styles.mobileTabActive : styles.mobileTab} onClick={() => setMobileTab('edit')}>
            <Rows3 />
            <span>Edit</span>
          </button>
          <button type="button" className={mobileTab === 'preview' ? styles.mobileTabActive : styles.mobileTab} onClick={() => setMobileTab('preview')}>
            <BookOpen />
            <span>Preview</span>
          </button>
        </nav>
      )}
      </div>

      {viewport === 'mobile' && activeDocument && (
        <BottomSheet open={tocOpen} title="Table of contents" onClose={() => setTocOpen(false)}>
          <TocPanel content={activeDocument.content} scrollContainerRef={previewScrollRef} />
        </BottomSheet>
      )}
    </AppShell>
  )
}
