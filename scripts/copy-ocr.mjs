import { copyFile, mkdir, access } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Self-host the OCR engine so scanned-PDF text recognition never calls a third-party CDN.
// Output lives in public/ocr (git-ignored); builds copy it into dist and web.
const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)))
const files = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'eng.traineddata.gz'],
]
const target = path.join(root, 'public', 'ocr')
try { for (const [source] of files) await access(path.join(root, source)) }
catch { console.warn('OCR assets skipped: install dependencies with devDependencies to enable scanned-PDF OCR.'); process.exit(0) }
await mkdir(target, { recursive: true })
for (const [source, name] of files) await copyFile(path.join(root, source), path.join(target, name))
console.log('OCR engine copied to public/ocr')
