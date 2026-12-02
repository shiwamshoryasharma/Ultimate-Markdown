import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import { OCR_MAX_PAGES } from './limits'
import { escapeAttr, escapeHtml } from './textHtml'

interface Line { html: string; text: string; size: number; y: number }
interface LinkArea { rect: number[]; url: string }
const BULLET = /^([•◦▪●■□▫·]|[-–—*])\s+/, NUMBER = /^(\d{1,3}[.)]|[a-zA-Z][.)])\s+/

function linesOf(items: TextItem[], links: LinkArea[]): Line[] {
  const lines: Line[] = []
  let parts: { text: string; link?: string }[] = [], size = 0, y = 0, end = 0
  const close = () => {
    if (!parts.length) return
    let html = '', open: string | undefined
    for (const part of parts) {
      if (part.link !== open) { if (open) html += '</a>'; if (part.link) html += `<a href="${escapeAttr(part.link)}">`; open = part.link }
      html += escapeHtml(part.text)
    }
    if (open) html += '</a>'
    lines.push({ html, text: parts.map(part => part.text).join(''), size, y }); parts = []; size = 0
  }
  for (const item of items) {
    if (item.str) {
      const x = item.transform[4], height = item.height || Math.abs(item.transform[3]), itemY = item.transform[5]
      if (parts.length && Math.abs(itemY - y) > Math.max(2, size * 0.5)) close()
      if (!parts.length) { y = itemY; end = x }
      // Justified or tabbed text can omit the space glyph; restore it from the horizontal gap.
      const previous = parts.at(-1)
      if (x - end > height * 0.2 && previous && !/\s$/.test(previous.text) && !/^\s/.test(item.str)) parts.push({ text: ' ' })
      // A link usually covers only some words of a text run: split the run at the annotation edges, snapped to word boundaries.
      const cy = itemY + height / 2, hit = links.find(({ rect: [x1, y1, x2, y2] }) => cy >= y1 && cy <= y2 && x2 > x && x1 < x + item.width)
      if (hit) {
        const length = item.str.length
        // Glyph widths vary, so the proportional estimate snaps to the nearest word boundary rather than growing the link.
        const starts = [0], ends = [length]
        for (let i = 0; i < length; i++) if (/\s/.test(item.str[i])) { starts.push(i + 1); ends.push(i) }
        const nearest = (estimate: number, options: number[]) => options.reduce((best, option) => Math.abs(option - estimate) < Math.abs(best - estimate) ? option : best)
        const from = hit.rect[0] <= x ? 0 : nearest((hit.rect[0] - x) / item.width * length, starts)
        const to = hit.rect[2] >= x + item.width ? length : nearest((hit.rect[2] - x) / item.width * length, ends)
        for (const [text, link] of [[item.str.slice(0, from)], [item.str.slice(from, to), hit.url], [item.str.slice(to)]] as [string, string?][]) if (text) parts.push({ text, link })
      } else parts.push({ text: item.str })
      size = Math.max(size, height); end = x + item.width
    }
    if (item.hasEOL) close()
  }
  close()
  return lines
}

function pageHtml(lines: Line[], body: number): string {
  const html: string[] = []
  // One state object (not loose `let`s) so TypeScript keeps the declared unions across the closure below.
  const open = { paragraph: [] as string[], list: null as { ordered: boolean; items: string[] } | null, heading: null as { level: number; parts: string[] } | null }
  const flush = () => {
    if (open.paragraph.length) html.push('<p>' + open.paragraph.join('') + '</p>')
    if (open.list) { const tag = open.list.ordered ? 'ol' : 'ul'; html.push(`<${tag}>${open.list.items.map(item => '<li>' + item + '</li>').join('')}</${tag}>`) }
    if (open.heading) html.push(`<h${open.heading.level}>${open.heading.parts.join(' ')}</h${open.heading.level}>`)
    open.paragraph = []; open.list = null; open.heading = null
  }
  let previous: Line | undefined
  for (const line of lines) {
    const text = line.text.trim(), markup = line.html.trim()
    if (!text) continue
    const apart = !previous || previous.y - line.y > Math.max(previous.size, line.size) * 1.7
    const ratio = line.size / body, bullet = BULLET.test(text), number = !bullet && NUMBER.test(text)
    const level = text.length <= 140 && ratio >= 1.15 ? (ratio >= 1.7 ? 1 : ratio >= 1.35 ? 2 : 3) : 0
    if (level) {
      if (open.heading?.level !== level || apart) { flush(); open.heading = { level, parts: [] } }
      open.heading!.parts.push(markup)
    } else if (bullet || number) {
      if (!open.list || open.list.ordered !== number) { flush(); open.list = { ordered: number, items: [] } }
      open.list.items.push(markup.replace(bullet ? BULLET : NUMBER, ''))
    } else if (open.list && !apart) {
      open.list.items[open.list.items.length - 1] += ' ' + markup
    } else {
      if (apart || open.heading || open.list) flush()
      const last = open.paragraph.at(-1)
      // Rejoin words hyphenated across a line break.
      if (last && /[a-z]-$/.test(last) && /^[a-z]/.test(text)) open.paragraph[open.paragraph.length - 1] = last.slice(0, -1) + markup
      else open.paragraph.push((last ? ' ' : '') + markup)
    }
    previous = line
  }
  flush()
  return html.join('')
}

const failure = (error: unknown) => {
  const name = (error as { name?: string })?.name
  if (name === 'PasswordException') return new Error('This PDF is password-protected. Remove the password and import it again.')
  if (name === 'InvalidPDFException' || name === 'FormatError') return new Error('This file is not a readable PDF. It may be damaged or incomplete.')
  if (name === 'AbortException') return new Error('Import stopped.')
  return error instanceof Error ? error : new Error('Could not read this PDF.')
}

/** Headings, lists, paragraphs and links from selectable text; pages without text are recognised with on-device OCR. */
export async function pdfHtml(file: File, signal: AbortSignal, progress: (message: string) => void): Promise<{ html: string; warnings: string[] }> {
  const head = new TextDecoder('latin1').decode(new Uint8Array(await file.slice(0, 1024).arrayBuffer()))
  if (!head.includes('%PDF-')) throw new Error('This file is not a PDF. Choose a file that starts with a PDF header.')
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true })
  const cancel = () => { void task.destroy() }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    const doc: PDFDocumentProxy = await task.promise.catch(error => { throw failure(error) })
    const pages = new Map<number, Line[]>(), empty: number[] = [], sizes = new Map<number, number>()
    for (let n = 1; n <= doc.numPages; n++) {
      signal.throwIfAborted()
      if (n === 1 || n % 10 === 0) progress(`Reading page ${n} of ${doc.numPages}…`)
      const page = await doc.getPage(n)
      const content = await page.getTextContent()
      const links = (await page.getAnnotations()).filter(a => a.subtype === 'Link' && typeof a.url === 'string' && /^(https?:|mailto:)/i.test(a.url)).map(a => ({ rect: a.rect as number[], url: a.url as string }))
      const lines = linesOf(content.items.filter((item): item is TextItem => 'str' in item), links)
      page.cleanup()
      if (lines.some(line => line.text.trim())) {
        pages.set(n, lines)
        for (const line of lines) { const key = Math.round(line.size * 2) / 2; sizes.set(key, (sizes.get(key) ?? 0) + line.text.length) }
      } else empty.push(n)
    }
    const body = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] || 1
    const out = new Map<number, string>(), warnings: string[] = []
    for (const [n, lines] of pages) out.set(n, pageHtml(lines, body))
    if (empty.length) {
      const recognised = await (await import('./ocr')).recognizePages(doc, empty, signal, progress)
      for (const [n, text] of recognised) if (text) out.set(n, text.split(/\n\s*\n/).map(part => '<p>' + escapeHtml(part.replace(/\s*\n\s*/g, ' ').trim()) + '</p>').join(''))
      const failed = empty.filter(n => !out.has(n))
      if (recognised.size) warnings.push(`OCR (English) was used for page${recognised.size > 1 ? 's' : ''} ${[...recognised.keys()].join(', ')}. Check the recognised text for errors.`)
      if (empty.length > OCR_MAX_PAGES) warnings.push(`OCR stopped after ${OCR_MAX_PAGES} pages; ${empty.length - OCR_MAX_PAGES} scanned pages were skipped.`)
      if (failed.length && empty.length <= OCR_MAX_PAGES) warnings.push(`No text was found on page${failed.length > 1 ? 's' : ''} ${failed.join(', ')}.`)
    }
    const html = [...out].sort((a, b) => a[0] - b[0]).map(([, value]) => value).join('<hr>')
    if (!html) throw new Error('No text could be read from this PDF, even with OCR. The pages may be blank or images with very low quality.')
    return { html, warnings }
  } catch (error) { throw failure(error) }
  finally { signal.removeEventListener('abort', cancel); await task.destroy() }
}
