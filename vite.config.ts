import path from 'node:path'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Portable across project Pages paths and custom domains.
  base: './',
  // Warm the file importers before an active review can be interrupted by a dev reload.
  optimizeDeps: { include: ['htmlparser2', '@xmldom/xmldom', 'mammoth', 'jszip', 'xlsx', 'pdfjs-dist', 'tesseract.js'] },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  worker: {
    format: 'es',
  },
})
