import { MAX_IMPORT_BYTES } from './limits'
import { escapeAttr, escapeHtml } from './textHtml'

const CFB_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]
const damaged = () => new Error('This .doc file is damaged or uses an unsupported Word layout. Open it in Word and save it as .docx, then import that file.')

/** Reads the piece table of a Word 97-2003 binary file and returns its main-story text. */
function mainText(word: Uint8Array, table: Uint8Array): string {
  const w = new DataView(word.buffer, word.byteOffset, word.byteLength), t = new DataView(table.buffer, table.byteOffset, table.byteLength)
  const ccpText = w.getInt32(0x4c, true), fcClx = w.getUint32(0x1a2, true), lcbClx = w.getUint32(0x1a6, true)
  if (ccpText <= 0 || fcClx + lcbClx > table.length || !lcbClx) throw damaged()
  let pos = fcClx
  while (pos < fcClx + lcbClx && table[pos] === 1) pos += 3 + t.getUint16(pos + 1, true) // skip property modifiers
  if (table[pos] !== 2) throw damaged()
  const size = t.getUint32(pos + 1, true), count = (size - 4) / 12
  if (!Number.isInteger(count) || count < 1) throw damaged()
  const cps = pos + 5, pcds = cps + 4 * (count + 1)
  let text = ''
  for (let i = 0; i < count && text.length < ccpText; i++) {
    const length = Math.min(t.getUint32(cps + 4 * (i + 1), true) - t.getUint32(cps + 4 * i, true), ccpText - text.length)
    const fc = t.getUint32(pcds + 8 * i + 2, true), ansi = (fc & 0x40000000) !== 0
    const start = ansi ? (fc & 0x3fffffff) / 2 : fc, end = start + (ansi ? length : length * 2)
    if (end > word.length || length < 0) throw damaged()
    text += new TextDecoder(ansi ? 'windows-1252' : 'utf-16le').decode(word.subarray(start, end))
  }
  return text
}

/** Word control characters become structure: fields keep hyperlink targets, cell/row marks become tables. */
function wordHtml(text: string): string {
  let plain = ''
  const marks: { at: number; link: string }[] = [], stack: { result: boolean; instruction: string; start: number }[] = []
  for (const char of text) {
    const top = stack.at(-1)
    if (char === '\x13') { stack.push({ result: false, instruction: '', start: -1 }); continue }
    if (char === '\x14' && top && !top.result) { top.result = true; top.start = plain.length; continue }
    if (char === '\x15' && top) {
      stack.pop()
      const target = /HYPERLINK\s+"([^"]+)"/i.exec(top.instruction)?.[1]
      if (target && top.start >= 0 && plain.length > top.start) marks.push({ at: top.start, link: target }, { at: plain.length, link: '' })
      continue
    }
    if (top && !top.result) { top.instruction += char; continue }
    const code = char.charCodeAt(0)
    plain += code === 0x0b ? '\n' : code === 0x1e ? '-' : code < 32 && ![7, 9, 10, 13].includes(code) ? '' : char
  }
  marks.sort((a, b) => a.at - b.at)
  const inline = (from: number, to: number) => {
    let out = '', cursor = from, open = false
    for (const mark of marks.filter(m => m.at >= from && m.at <= to)) {
      out += escapeHtml(plain.slice(cursor, mark.at)); cursor = mark.at
      if (mark.link) { out += `<a href="${escapeAttr(mark.link)}">`; open = true } else if (open) { out += '</a>'; open = false }
    }
    return (out + escapeHtml(plain.slice(cursor, to)) + (open ? '</a>' : '')).replaceAll('\n', '<br>')
  }
  const html: string[] = []
  let row: string[] = [], rows: string[] = [], index = 0
  // Paragraph (\r) and cell/row (\x07) marks are the control characters this format is built from.
  // eslint-disable-next-line no-control-regex
  for (const match of plain.matchAll(/[^\r\x07]*[\r\x07]/g)) {
    const raw = match[0], end = raw.at(-1), from = match.index, to = from + raw.length - 1
    index = to + 1
    if (end === '\x07') {
      if (to === from && row.length) { rows.push('<tr>' + row.join('') + '</tr>'); row = [] } // row-end mark
      else row.push('<td>' + inline(from, to) + '</td>')
      continue
    }
    if (rows.length || row.length) { html.push('<table>' + rows.join('') + '</table>'); rows = []; row = [] }
    if (plain.slice(from, to).trim()) html.push('<p>' + inline(from, to) + '</p>')
  }
  if (rows.length) html.push('<table>' + rows.join('') + '</table>')
  if (index < plain.length && plain.slice(index).trim()) html.push('<p>' + inline(index, plain.length) + '</p>')
  return html.join('')
}

/** Text, paragraphs, tables and hyperlinks from a legacy .doc file; headings, lists and images need .docx. */
export async function legacyDocHtml(file: File): Promise<string> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('DOC exceeds the 200 MiB file limit.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (new TextDecoder().decode(bytes.subarray(0, 5)) === '{\\rtf') throw new Error('This file is Rich Text Format, not a binary .doc. Open it in Word and save it as .docx.')
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new Error('This file is a .docx archive with a .doc name. Rename it to .docx and import it as a Word document.')
  if (!CFB_MAGIC.every((value, index) => bytes[index] === value)) throw new Error('This is not a Word 97-2003 .doc file. It may be damaged or a different format.')
  const { CFB } = await import('xlsx')
  let container: { content?: Uint8Array | number[] } | null
  let find: (name: string) => { content?: Uint8Array | number[] } | null
  try { const cfb = CFB.read(bytes, { type: 'array' }); find = (name: string) => CFB.find(cfb, name); container = find('/WordDocument') } catch { throw damaged() }
  if (!container?.content) throw new Error('This compound file does not contain a Word document.')
  const word = Uint8Array.from(container.content)
  const view = new DataView(word.buffer)
  if (word.length < 0x1aa || view.getUint16(0, true) !== 0xa5ec) throw new Error('This file is not a Word document.')
  if (view.getUint16(2, true) < 0xc1) throw new Error('Word 6/95 documents are not supported. Open the file in Word and save it as .docx.')
  const flags = view.getUint16(0x0a, true)
  if (flags & 0x0100) throw new Error('This Word document is password-protected. Remove the password in Word and import it again.')
  const table = find(flags & 0x0200 ? '/1Table' : '/0Table')?.content
  if (!table) throw damaged()
  const html = wordHtml(mainText(word, Uint8Array.from(table)))
  if (!html) throw new Error('No readable text was found in this .doc file.')
  return html
}
