import type { PDFDocumentProxy } from 'pdfjs-dist'
import { OCR_MAX_PAGES } from './limits'

// Smallest WebAssembly module that uses SIMD; the bundled OCR core requires it.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])

/** OCR runs entirely on this device: engine, worker and English data are served from this app's own `ocr/` folder. */
export async function recognizePages(doc: PDFDocumentProxy, pages: number[], signal: AbortSignal, progress: (message: string) => void): Promise<Map<number, string>> {
  if (typeof WebAssembly !== 'object' || !WebAssembly.validate(SIMD_PROBE)) throw new Error('OCR needs a newer browser with WebAssembly SIMD. Update your browser or import a PDF that has selectable text.')
  progress('Loading OCR engine…')
  const base = new URL(import.meta.env.BASE_URL + 'ocr/', document.baseURI).href
  const { createWorker } = await import('tesseract.js')
  signal.throwIfAborted()
  const worker = await createWorker('eng', 1, {
    workerPath: base + 'worker.min.js', corePath: base + 'tesseract-core-simd-lstm.wasm.js', langPath: base, gzip: true,
  }).catch(() => { throw new Error('The OCR engine could not be loaded. Check your connection and try again.') })
  const stop = () => { void worker.terminate() }
  signal.addEventListener('abort', stop, { once: true })
  const text = new Map<number, string>()
  try {
    for (const [index, number] of pages.slice(0, OCR_MAX_PAGES).entries()) {
      signal.throwIfAborted()
      progress(`Recognizing text on page ${number} (${index + 1} of ${Math.min(pages.length, OCR_MAX_PAGES)})…`)
      const page = await doc.getPage(number)
      const size = page.getViewport({ scale: 1 }), scale = Math.max(1, Math.min(2.5, 3000 / Math.max(size.width, size.height)))
      const canvas = document.createElement('canvas'), viewport = page.getViewport({ scale })
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height)
      try {
        await page.render({ canvas, viewport, background: '#ffffff' }).promise
        text.set(number, (await worker.recognize(canvas)).data.text.trim())
      } finally { canvas.width = canvas.height = 0; page.cleanup() }
    }
  } finally { signal.removeEventListener('abort', stop); await worker.terminate().catch(() => undefined) }
  return text
}
