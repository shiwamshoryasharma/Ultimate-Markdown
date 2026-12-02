import { parseHtml } from './html'
import { MAX_IMPORT_BYTES } from './limits'
import { inspectOfficeArchive } from './docxCore'

type Format = 'pdf' | 'txt' | 'xlsx'
const escape = (value: string) => value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const paragraphs = (value: string) => value.split(/\n\s*\n/).map(p => '<p>' + escape(p).replaceAll('\n','<br>') + '</p>').join('')

async function workbook(file: File, signal: AbortSignal) {
  const buffer = await inspectOfficeArchive(file,'XLSX')
  const XLSX = await import('xlsx')
  signal.throwIfAborted()
  const book = XLSX.read(buffer,{type:'array',cellHTML:false,cellFormula:false})
  const sheets: string[] = []
  let cells = 0
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet['!ref']) continue
    const { s, e } = XLSX.utils.decode_range(sheet['!ref'])
    cells += (e.r - s.r + 1) * (e.c - s.c + 1)
    if (cells > 250000) throw new Error('This workbook exceeds 250,000 cells. Import a smaller selection.')
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet,{header:1,raw:false,defval:''})
    sheets.push('<h2>' + escape(name) + '</h2><table>' + rows.map(row =>
      '<tr>' + row.map(value => '<td>' + escape(String(value)).replace(/\r?\n/g,'<br>') + '</td>').join('') + '</tr>').join('') + '</table>')
  }
  if (!sheets.length) throw new Error('This workbook has no populated worksheets.')
  return sheets.join('')
}
async function pdfText(file: File, signal: AbortSignal) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({data:await file.arrayBuffer(),useSystemFonts:true})
  const cancel = () => { void task.destroy() }
  signal.addEventListener('abort',cancel,{once:true})
  try {
    signal.throwIfAborted()
    const doc = await task.promise
    const pages: string[] = [], empty: number[] = []
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted()
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim()
      if (text) pages.push(paragraphs(text))
      else empty.push(n)
      page.cleanup()
    }
    if (!pages.length) throw new Error('This PDF has no selectable text. Run OCR on the scan and import it again.')
    return {html:pages.join('<hr>'), warnings:empty.length ? ['No selectable text on pages ' + empty.join(', ') + '. Run OCR to include them.'] : []}
  } finally { signal.removeEventListener('abort',cancel); await task.destroy() }
}
export async function importLocalDocument(file: File, kind: Format, signal: AbortSignal) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('This file exceeds the 200 MiB import limit.')
  const result = kind === 'pdf' ? await pdfText(file,signal) : {
    html:kind === 'xlsx' ? await workbook(file,signal) : paragraphs((await file.text()).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')),
    warnings:[],
  }
  signal.throwIfAborted()
  const doc = parseHtml(result.html,{type:kind,name:file.name},{includeImages:false,extractMain:false})
  doc.warnings.push(...result.warnings)
  return doc
}
