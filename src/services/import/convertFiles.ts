import type { ImportedDocument } from '@/types/import'
import { DEFAULT_DOCX_MAPPINGS } from '@/types/import'
import { importDocx } from './docx'
import { parseHtml } from './html'
import { importLocalDocument } from './localDocuments'
import { formatOf, type ConvertFormat } from './fileKinds'
import { prepareImport } from './prepare'

interface Options { signal: AbortSignal; progress?: (message: string) => void; step?: (index: number) => void; includeImages?: boolean; fallback?: ConvertFormat; force?: ConvertFormat }
/** Converts each file on its own: one failure is reported and the rest continue. Shared by Import, the landing page and the editor. */
export async function convertFiles(files: File[], { signal, progress = () => {}, step, includeImages = true, fallback, force }: Options) {
  const documents: ImportedDocument[] = [], failures: string[] = []
  let styles: string[] = []
  for (const [index, file] of files.entries()) {
    if (signal.aborted) break
    step?.(index)
    progress(files.length > 1 ? `Converting ${index + 1} of ${files.length}: ${file.name}` : 'Converting…')
    try {
      const format = force ?? formatOf(file) ?? fallback
      if (!format) throw new Error('This file type is not supported. Use PDF, Word, Excel, HTML or text.')
      if (format === 'docx') { const result = await importDocx(file, DEFAULT_DOCX_MAPPINGS, includeImages, signal); documents.push(result.doc); styles = result.styles }
      else if (format === 'html') documents.push(parseHtml((await prepareImport({ kind: 'html', file }, signal)).html, { type: 'html', name: file.name }, { includeImages }))
      else documents.push(await importLocalDocument(file, format, signal, progress))
    } catch (reason) {
      if (signal.aborted) break
      failures.push((files.length > 1 ? file.name + ': ' : '') + (reason instanceof Error ? reason.message : 'Conversion failed.'))
    }
  }
  return { documents, failures, styles }
}
