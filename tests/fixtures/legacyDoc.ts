import XLSX from 'xlsx'

// The CommonJS build only exposes CFB through the default export.
const CFB = (XLSX as unknown as { CFB: any }).CFB

/** Builds a minimal Word 97-2003 compound file (FIB + piece table) around `text`, for import tests. */
export function makeLegacyDoc(text: string, { ansi = false } = {}): Buffer {
  const body = ansi ? Buffer.from(text, 'latin1') : Buffer.from(text, 'utf16le')
  const word = Buffer.alloc(0x400 + body.length)
  word.writeUInt16LE(0xa5ec, 0)     // wIdent
  word.writeUInt16LE(0x00c1, 2)     // nFib: Word 97
  word.writeUInt16LE(0x0200, 0x0a)  // fWhichTblStm: use 1Table
  word.writeInt32LE(text.length, 0x4c) // ccpText
  body.copy(word, 0x400)
  const clx = Buffer.alloc(5 + 16)
  clx[0] = 2; clx.writeUInt32LE(16, 1)           // Pcdt with one piece
  clx.writeUInt32LE(0, 5); clx.writeUInt32LE(text.length, 9) // character positions
  clx.writeUInt32LE(ansi ? (0x400 * 2 | 0x40000000) >>> 0 : 0x400, 5 + 8 + 2) // PCD.fc
  word.writeUInt32LE(0, 0x1a2); word.writeUInt32LE(clx.length, 0x1a6) // fcClx, lcbClx
  const cfb = CFB.utils.cfb_new()
  CFB.utils.cfb_add(cfb, '/WordDocument', word)
  CFB.utils.cfb_add(cfb, '/1Table', clx)
  return Buffer.from(CFB.write(cfb, { type: 'buffer' }))
}
