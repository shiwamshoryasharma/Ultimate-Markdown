import { parseHtml } from './html'
import { MAX_IMPORT_BYTES } from './limits'
import { prepareImport } from './prepare'

export type LocalFormat = 'pdf' | 'txt' | 'xlsx' | 'doc'
/** File extensions the Import page can route to a converter. */
export const LOCAL_EXTENSIONS: Record<string, LocalFormat | 'docx' | 'html'> = { pdf: 'pdf', txt: 'txt', text: 'txt', xlsx: 'xlsx', xlsm: 'xlsx', doc: 'doc', docx: 'docx', html: 'html', htm: 'html' }

/** Converts one local PDF, text, Excel or legacy Word file into the shared review model. Heavy formats parse in a worker. */
export async function importLocalDocument(file: File, kind: LocalFormat, signal: AbortSignal, progress: (message: string) => void = () => {}) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('This file exceeds the 200 MiB import limit.')
  if (!file.size) throw new Error('This file is empty.')
  let result: { html: string; warnings: string[] }
  if (kind === 'pdf') result = await (await import('./pdf')).pdfHtml(file, signal, progress)
  else result = { html: (await prepareImport({ kind, file }, signal)).html, warnings: [] }
  signal.throwIfAborted()
  if (!result.html.trim()) throw new Error('This file contains no readable text.')
  const doc = parseHtml(result.html, { type: kind, name: file.name }, { includeImages: false, extractMain: false })
  doc.warnings.push(...result.warnings)
  if (kind === 'doc') doc.warnings.push('Legacy .doc files keep text, paragraphs, tables and links. Headings, lists and images need the .docx format.')
  return doc
}
