import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Search } from 'lucide-react'
import { useDocumentStore } from '@/stores/documentStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useConversionStore } from '@/stores/conversionStore'
import { getEditorView } from '@/services/markdown/editorBridge'
import {
  CALLOUT, DETAILS, FRONT_MATTER, MERMAID, buildToc, cycleHeading, formatTables, insertCodeBlock, insertFootnote, insertHorizontalRule, insertImage, insertLink, insertMath,
  insertSnippet, insertTable, removeDuplicateLines, sortLines, titleCase, toggleBulletList, toggleNumberedList, toggleQuote, toggleTaskList, transformText, trimTrailingSpace, wrapSelection,
} from '@/services/markdown/editorCommands'
import type { OutputFormat } from '@/types/conversion'
import styles from './CommandPalette.module.css'

interface Command { id: string; title: string; group: string; keywords?: string; shortcut?: string; needsEditor?: boolean; run: () => void }

/** Ctrl/Cmd+K: every navigation, conversion, export and writing action in one searchable list. */
export function CommandPalette() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const restore = useRef<HTMLElement | null>(null)
  const isOpen = useRef(false)

  const show = useCallback(() => { restore.current = document.activeElement as HTMLElement | null; setQuery(''); setActive(0); setOpen(true) }, [])
  const close = useCallback(() => { setOpen(false); requestAnimationFrame(() => restore.current?.focus?.()) }, [])
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); event.stopPropagation(); if (isOpen.current) close(); else show() } }
    window.addEventListener('keydown', key, true)
    window.addEventListener('um-open-palette', show)
    return () => { window.removeEventListener('keydown', key, true); window.removeEventListener('um-open-palette', show) }
  }, [show, close])
  useEffect(() => { isOpen.current = open }, [open])
  useEffect(() => { if (open) input.current?.focus() }, [open])

  const commands = useMemo<Command[]>(() => {
    if (!open) return []
    const view = () => getEditorView()!
    const go = (path: string) => () => navigate(path)
    const exportAs = (format: OutputFormat) => () => { useConversionStore.getState().update({ format }); navigate('/converter?mode=export') }
    const settings = useSettingsStore.getState()
    const edit = (fn: (view: NonNullable<ReturnType<typeof getEditorView>>) => void): Pick<Command, 'needsEditor' | 'run'> => ({ needsEditor: true, run: () => fn(view()) })
    const docs = useDocumentStore.getState()
    const themes = ['system', 'light', 'dark'] as const
    const list: Command[] = [
      { id: 'go-home', group: 'Go to', title: 'Home', keywords: 'landing start', run: go('/') },
      { id: 'go-workspace', group: 'Go to', title: 'Workspace', keywords: 'editor write', run: go('/workspace') },
      { id: 'go-import', group: 'Go to', title: 'All conversions (card grid)', keywords: 'convert import markdown', run: go('/converter') },
      { id: 'go-converter', group: 'Go to', title: 'Export Markdown (design and preview)', keywords: 'converter pdf docx', run: go('/converter?mode=export') },
      { id: 'go-settings', group: 'Go to', title: 'Settings', keywords: 'preferences', run: go('/settings') },
      { id: 'new', group: 'File', title: 'New Markdown document', shortcut: 'Ctrl Alt N', keywords: 'create untitled', run: () => { docs.createNewDocument(); navigate('/workspace') } },
      { id: 'save', group: 'File', title: 'Save document', shortcut: 'Ctrl S', run: () => { const id = useDocumentStore.getState().activeId; if (id) void useDocumentStore.getState().saveDocument(id) } },
      { id: 'save-as', group: 'File', title: 'Save document as…', shortcut: 'Ctrl Shift S', run: () => { const id = useDocumentStore.getState().activeId; if (id) void useDocumentStore.getState().saveDocumentAs(id) } },
      { id: 'import-editor', group: 'Convert', title: 'Import a PDF, Word, Excel or HTML file into the editor', keywords: 'open convert document', run: () => { navigate('/workspace'); window.setTimeout(() => window.dispatchEvent(new Event('um-import-into-editor')), 150) } },
      { id: 'cv-url', group: 'Convert', title: 'Convert a web page to Markdown', keywords: 'url website article', run: go('/converter?source=url') },
      { id: 'cv-pdf', group: 'Convert', title: 'Convert a PDF to Markdown', keywords: 'ocr scan', run: go('/converter?source=pdf') },
      { id: 'cv-docx', group: 'Convert', title: 'Convert Word (DOCX or DOC) to Markdown', run: go('/converter?source=docx') },
      { id: 'cv-xlsx', group: 'Convert', title: 'Convert Excel to Markdown tables', keywords: 'spreadsheet', run: go('/converter?source=xlsx') },
      { id: 'cv-html', group: 'Convert', title: 'Convert HTML to Markdown', run: go('/converter?source=html') },
      { id: 'cv-txt', group: 'Convert', title: 'Convert plain text to Markdown', run: go('/converter?source=txt') },
      { id: 'ex-pdf', group: 'Export', title: 'Export as PDF', run: exportAs('pdf') },
      { id: 'ex-docx', group: 'Export', title: 'Export as Word (DOCX)', run: exportAs('docx') },
      { id: 'ex-html', group: 'Export', title: 'Export as HTML', run: exportAs('html') },
      { id: 'ex-txt', group: 'Export', title: 'Export as plain text', run: exportAs('txt') },
      { id: 'ex-xlsx', group: 'Export', title: 'Export tables as Excel', run: exportAs('xlsx') },
      { id: 'theme', group: 'View', title: `Switch theme (now ${settings.theme})`, keywords: 'dark light mode', run: () => settings.setTheme(themes[(themes.indexOf(settings.theme) + 1) % themes.length]) },
      { id: 'fullscreen', group: 'View', title: 'Toggle full screen', shortcut: 'Ctrl Alt F', run: () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen().catch(() => undefined) } },
      { id: 'wrap', group: 'View', title: `${settings.editor.wordWrap ? 'Turn off' : 'Turn on'} word wrap`, run: () => settings.updateEditorSettings({ wordWrap: !settings.editor.wordWrap }) },
      { id: 'lines', group: 'View', title: `${settings.editor.showLineNumbers ? 'Hide' : 'Show'} line numbers`, run: () => settings.updateEditorSettings({ showLineNumbers: !settings.editor.showLineNumbers }) },
      { id: 'smart', group: 'View', title: `${settings.editor.smartPaste ? 'Turn off' : 'Turn on'} smart paste (web, Word and Excel to Markdown)`, run: () => settings.updateEditorSettings({ smartPaste: !settings.editor.smartPaste }) },
      { id: 'in-heading', group: 'Insert', title: 'Heading (cycle level)', ...edit(cycleHeading) },
      { id: 'in-bold', group: 'Insert', title: 'Bold', shortcut: 'Select text first', ...edit(v => wrapSelection(v, '**')) },
      { id: 'in-italic', group: 'Insert', title: 'Italic', ...edit(v => wrapSelection(v, '*')) },
      { id: 'in-link', group: 'Insert', title: 'Link', ...edit(insertLink) },
      { id: 'in-image', group: 'Insert', title: 'Image', ...edit(insertImage) },
      { id: 'in-table', group: 'Insert', title: 'Table', ...edit(insertTable) },
      { id: 'in-code', group: 'Insert', title: 'Code block', ...edit(insertCodeBlock) },
      { id: 'in-quote', group: 'Insert', title: 'Quote', ...edit(toggleQuote) },
      { id: 'in-bullets', group: 'Insert', title: 'Bulleted list', ...edit(toggleBulletList) },
      { id: 'in-numbers', group: 'Insert', title: 'Numbered list', ...edit(toggleNumberedList) },
      { id: 'in-tasks', group: 'Insert', title: 'Task list', ...edit(toggleTaskList) },
      { id: 'in-math', group: 'Insert', title: 'Math', ...edit(insertMath) },
      { id: 'in-footnote', group: 'Insert', title: 'Footnote', ...edit(insertFootnote) },
      { id: 'in-rule', group: 'Insert', title: 'Horizontal rule', ...edit(insertHorizontalRule) },
      { id: 'in-note', group: 'Insert', title: 'Callout: note', ...edit(v => insertSnippet(v, CALLOUT('NOTE'), 'Write your note here.')) },
      { id: 'in-warning', group: 'Insert', title: 'Callout: warning', ...edit(v => insertSnippet(v, CALLOUT('WARNING'), 'Write your note here.')) },
      { id: 'in-front', group: 'Insert', title: 'Front matter (title, date, tags)', ...edit(v => insertSnippet(v, FRONT_MATTER(), 'Untitled')) },
      { id: 'in-toc', group: 'Insert', title: 'Table of contents from headings', keywords: 'toc outline', ...edit(v => insertSnippet(v, buildToc(v.state.doc.toString()) || '> Add headings first, then insert the table of contents.\n\n')) },
      { id: 'in-mermaid', group: 'Insert', title: 'Mermaid diagram', keywords: 'flowchart chart', ...edit(v => insertSnippet(v, MERMAID, 'Start')) },
      { id: 'in-details', group: 'Insert', title: 'Collapsible section', keywords: 'details summary', ...edit(v => insertSnippet(v, DETAILS, 'Summary')) },
      { id: 'in-date', group: 'Insert', title: "Today's date", ...edit(v => insertSnippet(v, new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }))) },
      { id: 'tx-tables', group: 'Format', title: 'Align all tables', keywords: 'format pipe', ...edit(v => transformText(v, formatTables)) },
      { id: 'tx-sort', group: 'Format', title: 'Sort lines A to Z (selection or document)', ...edit(v => transformText(v, sortLines())) },
      { id: 'tx-sort-desc', group: 'Format', title: 'Sort lines Z to A (selection or document)', ...edit(v => transformText(v, sortLines(true))) },
      { id: 'tx-dupes', group: 'Format', title: 'Remove duplicate lines', ...edit(v => transformText(v, removeDuplicateLines)) },
      { id: 'tx-trim', group: 'Format', title: 'Trim trailing spaces', ...edit(v => transformText(v, trimTrailingSpace)) },
      { id: 'tx-upper', group: 'Format', title: 'UPPERCASE selection', ...edit(v => transformText(v, text => text.toUpperCase())) },
      { id: 'tx-lower', group: 'Format', title: 'lowercase selection', ...edit(v => transformText(v, text => text.toLowerCase())) },
      { id: 'tx-title', group: 'Format', title: 'Title Case selection', ...edit(v => transformText(v, titleCase)) },
    ]
    return list.filter(command => !command.needsEditor || !!getEditorView())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, navigate])

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const phrase = query.trim().toLowerCase()
    const matches = commands.filter(command => { const haystack = `${command.title} ${command.group} ${command.keywords ?? ''}`.toLowerCase(); return words.every(word => haystack.includes(word)) })
    // Titles containing the whole phrase rank first; the rest keep their natural order.
    return phrase ? [...matches.filter(command => command.title.toLowerCase().includes(phrase)), ...matches.filter(command => !command.title.toLowerCase().includes(phrase))].slice(0, 60) : matches.slice(0, 60)
  }, [commands, query])
  const run = (command: Command | undefined) => { if (!command) return; setOpen(false); window.setTimeout(command.run, 0) }
  useEffect(() => { document.getElementById(`palette-${results[active]?.id}`)?.scrollIntoView({ block: 'nearest' }) }, [active, results])

  if (!open) return null
  return <div className={styles.backdrop} onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <div className={styles.palette} role="dialog" aria-modal="true" aria-label="Command palette">
      <label className={styles.search}><Search size={18} aria-hidden="true" />
        <input ref={input} role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={results[active] ? `palette-${results[active].id}` : undefined} aria-label="Search commands" placeholder="Search commands, conversions and writing tools…" value={query} autoComplete="off" spellCheck={false}
          onChange={event => { setQuery(event.target.value); setActive(0) }}
          onKeyDown={event => {
            if (event.key === 'Escape') { event.preventDefault(); close() }
            else if (event.key === 'ArrowDown') { event.preventDefault(); setActive(value => Math.min(results.length - 1, value + 1)) }
            else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(value => Math.max(0, value - 1)) }
            else if (event.key === 'Enter') { event.preventDefault(); run(results[active]) }
          }} />
        <kbd>Esc</kbd>
      </label>
      <ul id="palette-list" role="listbox" aria-label="Commands" className={styles.list}>
        {results.length === 0 && <li className={styles.empty} role="presentation">No matching command</li>}
        {results.map((command, index) => <li key={command.id} id={`palette-${command.id}`} role="option" aria-selected={index === active} data-active={index === active}
          onMouseMove={() => setActive(index)} onClick={() => run(command)}>
          <span className={styles.group}>{command.group}</span><span className={styles.title}>{command.title}</span>
          {command.shortcut ? <kbd>{command.shortcut}</kbd> : index === active ? <CornerDownLeft size={14} aria-hidden="true" /> : null}
        </li>)}
      </ul>
      <footer><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>Enter</kbd> run</span><span><kbd>Ctrl</kbd><kbd>K</kbd> toggle</span></footer>
    </div>
  </div>
}
