import { useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlignLeft, ArrowRight, ScanText, BookOpen, Check, Clock, Code2, Command, FilePlus2, FileInput, FileText, FolderOpen, Globe, Layers, ListTree, Palette, PenLine, ShieldCheck, Sparkles, Table2, UploadCloud, Eye, WifiOff, ClipboardPaste } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { TopAppBar } from '@/components/layout/TopAppBar'
import { MarkdownPreview } from '@/components/preview/MarkdownPreview'
import { Toast } from '@/components/common/Toast'
import { useWorkspaceStore } from '@/stores/workspaceStore'
import { useDocumentStore } from '@/stores/documentStore'
import { useRecentFilesStore } from '@/stores/recentFilesStore'
import { useConversionStore } from '@/stores/conversionStore'
import { useFileDrop } from '@/hooks/useFileDrop'
import { formatOf, needsConversion } from '@/services/import/fileKinds'
import { usePendingImportStore, type ImportKind } from '@/stores/pendingImportStore'
import type { OutputFormat } from '@/types/conversion'
import styles from './HomePage.module.css'

const EXAMPLE = '# A little clarity goes a long way\n\nTurn your notes into **something worth sharing**.\n\n## The plan\n\n- Write in Markdown\n- Choose your favourite style\n- Preview every page\n\n| Document | Ready for |\n| --- | --- |\n| Project notes | Your team |\n| Field guide | Your readers |\n\n> Good ideas deserve a clear page.'
const TOOLS: { format: OutputFormat; label: string; badge: string; description: string; color: string; icon: typeof FileText }[] = [
  { format: 'docx', label: 'Markdown to Word', badge: 'DOCX', description: 'Editable documents with headings, lists, and tables.', color: '#3875db', icon: FileText },
  { format: 'pdf', label: 'Markdown to PDF', badge: 'PDF', description: 'Lay out every page, then print or save a PDF.', color: '#df5c77', icon: BookOpen },
  { format: 'html', label: 'Markdown to HTML', badge: 'HTML', description: 'A styled web document you can save and share.', color: '#d78726', icon: Code2 },
  { format: 'xlsx', label: 'Markdown to Excel', badge: 'XLSX', description: 'Turn each Markdown table into a worksheet.', color: '#259b7d', icon: Table2 },
  { format: 'txt', label: 'Markdown to Text', badge: 'TXT', description: 'Keep the words. Export clean, readable plain text.', color: '#9763cc', icon: FileText },
]

/** Sources the Import page converts into Markdown; `source` is the Import page's source id. */
const TO_MARKDOWN: { source: string; label: string; badge: string; description: string; color: string; icon: typeof FileText }[] = [
  { source: 'url', label: 'Web page to Markdown', badge: 'URL', description: 'Extract an article or docs page with its images.', color: '#3e5cf0', icon: Globe },
  { source: 'pdf', label: 'PDF to Markdown', badge: 'PDF', description: 'Headings, lists and links. Scans are read with OCR.', color: '#df5c77', icon: BookOpen },
  { source: 'docx', label: 'Word to Markdown', badge: 'DOC', description: 'DOCX and legacy DOC with styles, tables and images.', color: '#3875db', icon: FileText },
  { source: 'xlsx', label: 'Excel to Markdown', badge: 'XLSX', description: 'Every worksheet becomes a Markdown table.', color: '#259b7d', icon: Table2 },
  { source: 'html', label: 'HTML to Markdown', badge: 'HTML', description: 'Paste markup or open a saved page.', color: '#d78726', icon: Code2 },
  { source: 'txt', label: 'Text to Markdown', badge: 'TXT', description: 'Keep paragraphs and line breaks from plain text.', color: '#9763cc', icon: AlignLeft },
]

export function HomePage() {
  const navigate = useNavigate()
  const ws = useWorkspaceStore()
  const recent = useRecentFilesStore((state) => state.entries)
  const [example, setExample] = useState(EXAMPLE)
  const [message, setMessage] = useState('')
  const open = async (folder = false) => {
    const before = useWorkspaceStore.getState().workspace
    const beforeId = useDocumentStore.getState().activeId
    await (folder ? ws.openFolder() : ws.openFile())
    if (useWorkspaceStore.getState().workspace !== before || useDocumentStore.getState().activeId !== beforeId) navigate('/workspace?reader=1')
  }
  const create = (content?: string) => {
    const store = useDocumentStore.getState()
    const id = store.createNewDocument()
    store.updateContent(id, content ?? '')
    navigate('/workspace')
  }
  const importAs = (source?: string) => navigate(source ? `/converter?source=${source}` : '/converter')
  const picker = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  // Files go to Import and convert immediately; the page opens already set to the right source.
  const handOff = (files: File[]) => {
    const lead = files.find(needsConversion) ?? files[0]
    const format = formatOf(lead)
    const kind: ImportKind = format === 'doc' ? 'docx' : (format ?? 'txt')
    usePendingImportStore.getState().set({ files: files.filter(file => { const other = formatOf(file); return (other === 'doc' ? 'docx' : other) === kind }), kind })
    navigate(`/converter?source=${kind}`)
  }
  const submitUrl = (event: FormEvent) => {
    event.preventDefault()
    if (!url.trim()) return
    usePendingImportStore.getState().set({ files: [], kind: 'url', url: url.trim() })
    navigate("/converter?source=url")
  }
  const convert = (format: OutputFormat) => { useConversionStore.getState().update({ format }); navigate('/converter?mode=export') }
  const { dragActive, dragHandlers } = useFileDrop(async (data) => {
    const files = Array.from(data.files)
    const hasFolder = Array.from(data.items ?? []).some(item => item.webkitGetAsEntry?.()?.isDirectory)
    if (!hasFolder && files.length && files.every(file => !!formatOf(file)) && files.some(needsConversion)) { handOff(files); return }
    await ws.openDropped(data)
    if (!useWorkspaceStore.getState().error) navigate('/workspace?reader=1')
  })
  const openRecent = (path: string) => {
    const store = useDocumentStore.getState()
    const doc = Array.from(store.documents.values()).find((entry) => entry.node.path === path)
    if (doc) { store.setActiveDocument(doc.id); navigate('/workspace?reader=1') }
    else setMessage('Choose Open Markdown to reopen this document. Recent history keeps filenames, not document contents.')
  }
  return <AppShell topBar={<TopAppBar />}><div className={styles.root} {...dragHandlers}><div className={styles.scroll}>
    <section className={styles.stage}>
      <div className={styles.aurora} aria-hidden="true"><i /><i /><i /></div>
      <div className={styles.stageCopy}>
        <span className={styles.pill}><Sparkles size={14} />Convert · Write · Share, privately</span>
        <h1>Every document,<br />one <em>Markdown</em> workspace.</h1>
        <p className={styles.lead}>Turn PDFs, Word, Excel and web pages into clean Markdown. Write with a live preview and a command palette. Share as Word, PDF and more, all in your browser.</p>
        <div className={styles.actions}><button className={styles.primary} type="button" onClick={() => void open()} disabled={ws.status === 'loading'}><UploadCloud size={19} />Open Markdown</button><button className={styles.secondary} type="button" onClick={() => void open(true)} disabled={ws.status === 'loading'}><FolderOpen size={19} />Open folder</button><button className={styles.secondary} type="button" onClick={() => create()}><FilePlus2 size={19} />Start writing</button></div>
        <ul className={styles.trust}><li><ShieldCheck size={16} />Runs in your browser</li><li><WifiOff size={16} />Works offline</li><li><ScanText size={16} />On-device OCR</li></ul>
        <div className={styles.helper}>Folder mode includes local images and follows Next links. Recent files: {recent.length ? recent.length : 'none yet'}.</div>
      </div>
      <div className={styles.stageArt}>
        <div className={styles.dropCard} aria-label="Convert to Markdown" role="region">
          <div className={styles.dropIcon}><FileInput size={26} /></div>
          <strong>Drop a file to convert it to Markdown</strong>
          <span className={styles.dropTypes}>PDF · Word · Excel · HTML · Text</span>
          <div className={styles.dropButtons}>
            <button className={styles.primary} type="button" onClick={() => picker.current?.click()}><UploadCloud size={18} />Choose files</button>
            <input ref={picker} type="file" hidden multiple accept=".pdf,.doc,.docx,.xlsx,.xlsm,.html,.htm,.txt,.text" aria-label="Choose files to convert" onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; if (files.length) handOff(files) }} />
            <span>or</span>
            <form className={styles.urlRow} onSubmit={submitUrl}><Globe size={17} aria-hidden="true" /><input type="url" aria-label="Web page URL to convert" placeholder="Paste a web page address" value={url} onChange={event => setUrl(event.target.value)} /><button type="submit">Convert page</button></form>
          </div>
          <div className={styles.chips} aria-label="Conversion sources">{TO_MARKDOWN.map(({ source, badge, color, icon: Icon }) => <button key={source} type="button" style={{ '--tool-color': color } as CSSProperties} onClick={() => importAs(source)}><Icon size={15} />{badge}</button>)}</div>
        </div>
        <div className={styles.resultCard} aria-hidden="true">
          <header><i /><i /><i /><span>quarterly-report.md</span><b>PDF → Markdown</b></header>
          <pre><span className={styles.h}># Quarterly report</span>{'\n\n'}Revenue grew <span className={styles.b}>**18%**</span> year on year.{'\n\n'}<span className={styles.h}>## Highlights</span>{'\n'}<span className={styles.k}>-</span> New markets opened{'\n'}<span className={styles.k}>-</span> Churn down to 2.1%{'\n\n'}<span className={styles.k}>|</span> Region <span className={styles.k}>|</span> Total <span className={styles.k}>|</span></pre>
        </div>
      </div>
    </section>
    <div className={styles.marquee} aria-hidden="true"><div>{[0, 1].map(round => <span key={round}>{['PDF', 'DOCX', 'XLSX', 'HTML', 'TXT', 'URL', 'MARKDOWN', 'DOC', 'OCR'].map(label => <em key={label + round}>{label}</em>)}</span>)}</div></div>
    {(ws.error || message) && <Toast message={ws.error || message} onDismiss={() => { ws.clearError(); setMessage('') }} />}
    <section className={styles.section} aria-label="How it works"><div className={styles.centerHeading}><span className={styles.eyebrow}>ONE WORKFLOW, THREE STEPS</span><h2>Convert in. Write. Share out.</h2><p>Everything you need to move a document through Markdown, without leaving the page.</p></div>
      <div className={styles.bento}>
        <article className={styles.bentoCard} data-tone="blue"><header><span><FileInput size={20} /></span><h3>1 · Convert to Markdown</h3></header><p>Bring any source in. Headings, lists, tables and links are kept, and scanned pages are read with on-device OCR.</p>
          <div className={styles.sourceGrid}>{TO_MARKDOWN.map(({ source, label, description, color, icon: Icon }) => <button key={source} type="button" style={{ '--tool-color': color } as CSSProperties} onClick={() => importAs(source)}><Icon size={18} /><span><strong>{label}</strong><small>{description}</small></span></button>)}</div></article>
        <article className={styles.bentoCard} data-tone="violet"><header><span><PenLine size={20} /></span><h3>2 · Write and refine</h3></header><p>A focused editor with split preview, smart paste and a command palette for everything else.</p>
          <ul className={styles.ticks}><li><Check size={15} />Press <kbd>Ctrl</kbd><kbd>K</kbd> for commands</li><li><Check size={15} />Paste from the web, Word or Excel as Markdown</li><li><Check size={15} />Callouts, diagrams, tables of contents</li><li><Check size={15} />Align tables, sort and clean up lines</li></ul>
          <button className={styles.secondary} type="button" onClick={() => navigate('/workspace')}>Open the editor<ArrowRight size={16} /></button></article>
        <article className={styles.bentoCard} data-tone="amber"><header><span><Palette size={20} /></span><h3>3 · Style and export</h3></header><p>Pick a design, check every page, then save as Word, PDF, HTML, text or Excel.</p>
          <div className={styles.formatRow}>{TOOLS.map(({ format, badge, color }) => <span key={format} style={{ '--tool-color': color } as CSSProperties}>{badge}</span>)}</div>
          <button className={styles.secondary} type="button" onClick={() => navigate('/converter')}>Open the converter<ArrowRight size={16} /></button></article>
      </div></section>
    <section className={styles.section} aria-label="Editor power tools"><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>BUILT FOR WRITING</span><h2>A faster editor</h2></div><p>Small tools that save a lot of clicks.</p></div>
      <div className={styles.power}>{[
        { icon: Command, title: 'Command palette', text: 'Search every action, conversion and snippet. Ctrl K from any page.' },
        { icon: ClipboardPaste, title: 'Smart paste', text: 'Tables, headings and links pasted from the web, Word or Excel arrive as clean Markdown.' },
        { icon: FileInput, title: 'Import into the editor', text: 'Drop a PDF, Word, Excel or HTML file on the workspace and keep writing.' },
        { icon: Sparkles, title: 'Insert helpers', text: 'Callouts, front matter, Mermaid diagrams, collapsible sections and today’s date.' },
        { icon: ListTree, title: 'Contents and tables', text: 'Generate a linked table of contents, align pipe tables and sort or de-duplicate lines.' },
        { icon: WifiOff, title: 'Safe and offline', text: 'Install it as an app, work offline, and opt in to draft recovery for unsaved text.' },
      ].map(({ icon: Icon, title, text }) => <article key={title}><span><Icon size={20} /></span><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section className={styles.section}><div className={styles.sectionHeading}><div><span className={styles.eyebrow}>ONE WORKSPACE, MANY POSSIBILITIES</span><h2>Where will your words go?</h2></div><p>Choose a format to get started.</p></div><div className={styles.tools}>{TOOLS.map(({ format, label, badge, description, color, icon: Icon }) => <button key={format} type="button" className={styles.tool} style={{ '--tool-color': color } as CSSProperties} onClick={() => convert(format)}><span className={styles.fileIcon}><Icon /><b>{badge}</b><i /><i /></span><h3>{label}</h3><p>{description}</p><span className={styles.try}>Convert to {badge}<ArrowRight size={15} /></span></button>)}</div></section>
    <section className={styles.section}><div className={styles.centerHeading}><span className={styles.eyebrow}>SEE IT BEFORE YOU SHARE IT</span><h2>A simple idea. A polished document.</h2><p>Try this example or paste your own Markdown. The preview updates as you type.</p></div><div className={styles.demo}><div><div className={styles.demoHeading}><Code2 size={17} />Markdown <span>Editable example</span></div><textarea aria-label="Try Markdown" spellCheck={false} value={example} onChange={(e) => setExample(e.target.value)} /></div><div><div className={styles.demoHeading}><Eye size={17} />Live preview</div><div className={styles.demoPreview}><MarkdownPreview content={example} documentPath="example.md" workspace={null} /></div></div></div><div className={styles.demoActions}><button className={styles.secondary} type="button" onClick={() => create(example)}><PenLine size={16} />Open in editor</button><button className={styles.primary} type="button" onClick={() => { const store = useDocumentStore.getState(); const id = store.createNewDocument(); store.updateContent(id, example); convert('docx') }}>Style &amp; export<ArrowRight size={16} /></button></div></section>
    <section className={styles.section}><div className={styles.centerHeading}><h2>Less setup. More possibilities.</h2><p>Useful tools for everyday documents, together in one place.</p></div><div className={styles.features}>{[
      { icon: Eye, title: 'Preview every page', text: 'Check paper size, spacing, and page breaks before saving your PDF.', tone: 'blue' },
      { icon: Palette, title: 'Make it feel like yours', text: 'Pick a theme, warm up the page colour, and fine-tune your typography.', tone: 'purple' },
      { icon: Layers, title: 'One manual, in order', text: 'Open a folder and follow its Next links into one combined export.', tone: 'green' },
      { icon: FileText, title: 'Words that stay editable', text: 'DOCX keeps paragraphs, lists, and tables ready for the next revision.', tone: 'blue' },
      { icon: FolderOpen, title: 'Bring your documents', text: 'Open a file, select a folder, drag and drop, or paste your Markdown.', tone: 'amber' },
      { icon: ShieldCheck, title: 'Your files stay with you', text: 'Conversion runs locally. Source files change only when you choose Save.', tone: 'green' },
    ].map(({ icon: Icon, title, text, tone }) => <article key={title}><div className={styles.featureVisual} data-tone={tone}><Icon /><span><i /><i /><i /></span></div><h3>{title}</h3><p>{text}</p></article>)}</div></section>
    <section className={styles.section}><div className={styles.sectionHeading}><h2><Clock size={21} />Recently opened</h2><span className={styles.helper}>On this device</span></div>{recent.length ? <div className={styles.recents}>{recent.map((entry) => <button type="button" key={entry.id} onClick={() => openRecent(entry.path)}><FileText /><span><strong>{entry.name}</strong><small>{entry.path}</small></span><ArrowRight size={16} /></button>)}</div> : <div className={styles.recentEmpty}>Your recently opened documents will appear here.</div>}</section>
    <footer className={styles.footer}><span>Ultimate Markdown</span><span>Write simply. Share beautifully.</span><ShieldCheck size={18} /></footer>
    </div>{dragActive && <div className={styles.dropOverlay}><UploadCloud size={46} /><h2>Drop your Markdown or folder here</h2></div>}</div></AppShell>
}
