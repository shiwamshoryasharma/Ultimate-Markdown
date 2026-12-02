import { inspectOfficeArchive } from './docxCore'
import { escapeAttr, escapeHtml } from './textHtml'

const MAX_CELLS = 250000
const cellHtml = (text: string, link?: string) => {
  const body = escapeHtml(text).replace(/\r?\n/g, '<br>')
  return '<td>' + (link && /^(https?:|mailto:)/i.test(link) ? `<a href="${escapeAttr(link)}">${body}</a>` : body) + '</td>'
}

/** Every populated worksheet becomes a heading plus a table. Values are the displayed text; formulas are never evaluated. */
export async function workbookHtml(file: File): Promise<string> {
  const buffer = await inspectOfficeArchive(file, 'XLSX')
  const XLSX = await import('xlsx')
  let book: import('xlsx').WorkBook
  try { book = XLSX.read(buffer, { type: 'array', cellHTML: false, cellFormula: false }) }
  catch { throw new Error('This XLSX file could not be read. It may be damaged; re-save it in Excel and try again.') }
  const sheets: string[] = []
  let cells = 0
  for (const name of book.SheetNames) {
    const sheet = book.Sheets[name]
    if (!sheet['!ref']) continue
    const { s, e } = XLSX.utils.decode_range(sheet['!ref'])
    cells += (e.r - s.r + 1) * (e.c - s.c + 1)
    if (cells > MAX_CELLS) throw new Error('This workbook exceeds 250,000 cells. Import a smaller selection.')
    const rows: string[] = []
    for (let r = s.r; r <= e.r; r++) {
      const row: string[] = []
      for (let c = s.c; c <= e.c; c++) {
        const cell = sheet[XLSX.utils.encode_cell({ r, c })]
        row.push(cellHtml(cell ? String(cell.w ?? cell.v ?? '') : '', cell?.l?.Target))
      }
      rows.push('<tr>' + row.join('') + '</tr>')
    }
    sheets.push('<h2>' + escapeHtml(name) + '</h2><table>' + rows.join('') + '</table>')
  }
  if (!sheets.length) throw new Error('This workbook has no populated worksheets.')
  return sheets.join('')
}
