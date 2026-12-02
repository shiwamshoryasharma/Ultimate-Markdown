/** Tiny HTML helpers shared by the main thread and the import worker (no DOM needed). */
export const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
export const escapeAttr = (value: string) => escapeHtml(value).replaceAll('"', '&quot;')

/** Blank-line separated text becomes paragraphs; single newlines become line breaks. */
export const paragraphsHtml = (value: string) =>
  value.split(/\n\s*\n/).filter(part => part.trim()).map(part => '<p>' + escapeHtml(part).replaceAll('\n', '<br>') + '</p>').join('')

/** Decode text bytes: honours UTF-8/UTF-16 byte-order marks and falls back to Windows-1252 for legacy files. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes).replace(/^﻿/, '') }
  catch { return new TextDecoder('windows-1252').decode(bytes) }
}

/** Plain-text file to HTML. Runs in the import worker so a very large file never freezes the page. */
export async function plainTextHtml(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const bom = bytes[0] === 0xff && bytes[1] === 0xfe || bytes[0] === 0xfe && bytes[1] === 0xff
  if (!bom && bytes.subarray(0, 4096).includes(0)) throw new Error('This file looks like binary data, not plain text. Choose a .txt file, or use the matching document type.')
  return paragraphsHtml(decodeText(bytes).replace(/\r\n?/g, '\n'))
}
