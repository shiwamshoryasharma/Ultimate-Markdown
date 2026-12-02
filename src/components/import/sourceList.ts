import { AlignLeft, BookOpen, FileCode2, FileText, Globe, Network, Sheet } from 'lucide-react'

export type SourceId = 'url' | 'site' | 'docx' | 'html' | 'pdf' | 'xlsx' | 'txt'
/** Every "X to Markdown" conversion. `title` names the focused page and the hub card. */
export const SOURCES = [
  { id: 'url', name: 'Web Page', title: 'Web page to Markdown', detail: 'Extract an article or documentation page.', icon: Globe, color: '#3e5cf0' },
  { id: 'site', name: 'Documentation Site', title: 'Documentation site to Markdown', detail: 'Discover connected pages and choose what to import.', icon: Network, color: '#259b7d' },
  { id: 'docx', name: 'Word Document', title: 'Word to Markdown', detail: 'Import DOCX structure, styles and images, or text from legacy DOC.', icon: FileText, color: '#3875db' },
  { id: 'html', name: 'HTML', title: 'HTML to Markdown', detail: 'Paste HTML or open a saved page.', icon: FileCode2, color: '#d78726' },
  { id: 'pdf', name: 'PDF', title: 'PDF to Markdown', detail: 'Headings, lists and links; scanned pages use on-device OCR.', icon: BookOpen, color: '#df5c77' },
  { id: 'xlsx', name: 'Excel workbook', title: 'Excel to Markdown', detail: 'Convert worksheet values to Markdown tables.', icon: Sheet, color: '#259b7d' },
  { id: 'txt', name: 'Plain text', title: 'Text to Markdown', detail: 'Keep paragraphs and line breaks.', icon: AlignLeft, color: '#9763cc' },
] as const
export const sourceById = (id: string | null | undefined) => SOURCES.find(source => source.id === id)
