import { useNavigate } from 'react-router-dom'
import { ArrowRight, BookOpen, Code2, FileText, FilePen, Sheet, AlignLeft } from 'lucide-react'
import type { CSSProperties } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { TopAppBar } from '@/components/layout/TopAppBar'
import { SOURCES } from '@/components/import/sourceList'
import { useDocumentStore } from '@/stores/documentStore'
import { useConversionStore } from '@/stores/conversionStore'
import type { OutputFormat } from '@/types/conversion'
import styles from './ConvertHubPage.module.css'

const EXPORTS: { format: OutputFormat; title: string; detail: string; color: string; icon: typeof FileText }[] = [
  { format: 'pdf', title: 'Markdown to PDF', detail: 'Paginated pages you can print or save.', color: '#df5c77', icon: BookOpen },
  { format: 'docx', title: 'Markdown to Word', detail: 'Editable headings, lists, tables and images.', color: '#3875db', icon: FileText },
  { format: 'html', title: 'Markdown to HTML', detail: 'A styled, standalone web document.', color: '#d78726', icon: Code2 },
  { format: 'xlsx', title: 'Markdown to Excel', detail: 'Every Markdown table becomes a worksheet.', color: '#259b7d', icon: Sheet },
  { format: 'txt', title: 'Markdown to Text', detail: 'Clean, readable plain text.', color: '#9763cc', icon: AlignLeft },
]

/** Card grid: choose what to convert. Each card opens only that conversion; the export design view opens just for Markdown documents. */
export function ConvertHubPage() {
  const navigate = useNavigate()
  const open = useDocumentStore(state => state.documents.size)
  const exportAs = (format: OutputFormat) => { useConversionStore.getState().update({ format }); navigate('/converter?mode=export') }
  return <AppShell topBar={<TopAppBar />}><main className={styles.page}><div className={styles.container}>
    <header className={styles.heading}><span className={styles.eyebrow}>CONVERT</span><h1>What do you want to convert?</h1><p>Pick a conversion. Each one opens on its own, ready for your file.</p></header>
    <section aria-labelledby="to-markdown"><div className={styles.groupHead}><h2 id="to-markdown">Into Markdown</h2><span>Bring a file or page in, then edit or download it</span></div>
      <div className={styles.grid}>{SOURCES.map(({ id, title, detail, color, icon: Icon }) => <button key={id} type="button" className={styles.card} style={{ '--card': color } as CSSProperties} onClick={() => navigate(`/converter?source=${id}`)}>
        <span className={styles.icon}><Icon size={22} /></span><strong>{title}</strong><small>{detail}</small><span className={styles.go}>Open<ArrowRight size={15} /></span></button>)}</div></section>
    <section aria-labelledby="from-markdown"><div className={styles.groupHead}><h2 id="from-markdown">Out of Markdown</h2><span>{open ? `${open} document${open === 1 ? '' : 's'} open in the editor` : 'Uses documents from the editor, or files you open'}</span></div>
      <div className={styles.grid}>{EXPORTS.map(({ format, title, detail, color, icon: Icon }) => <button key={format} type="button" className={styles.card} style={{ '--card': color } as CSSProperties} onClick={() => exportAs(format)}>
        <span className={styles.icon}><Icon size={22} /></span><strong>{title}</strong><small>{detail}</small><span className={styles.go}>Choose design<ArrowRight size={15} /></span></button>)}
        <button type="button" className={`${styles.card} ${styles.editorCard}`} onClick={() => navigate('/workspace')}><span className={styles.icon}><FilePen size={22} /></span><strong>Write in the editor</strong><small>Open a document, then export it from the workspace.</small><span className={styles.go}>Open editor<ArrowRight size={15} /></span></button></div></section>
  </div></main></AppShell>
}
