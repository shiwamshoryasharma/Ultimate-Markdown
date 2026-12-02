// One-off generator for the installable-app artwork (run with `node scripts/generate-pwa-assets.mjs`).
// Output is committed under public/, so builds never need this script or a browser.
import { chromium } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)))
const logo = 'data:image/png;base64,' + (await readFile(path.join(root, 'public', 'icon-512.png'))).toString('base64')
const BACKGROUND = '#191b29' // matches manifest background_color and theme-color
// Portrait iOS splash sizes: [css width, css height, pixel ratio]
const splash = [[430, 932, 3], [393, 852, 3], [390, 844, 3], [414, 896, 2], [375, 667, 2], [834, 1194, 2], [820, 1180, 2], [1024, 1366, 2]]

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.setContent('<canvas id="c"></canvas>')
const render = (spec) => page.evaluate(async ({ logo, spec }) => {
  const image = new Image(); image.src = logo; await image.decode()
  const canvas = document.getElementById('c'); canvas.width = spec.width; canvas.height = spec.height
  const ctx = canvas.getContext('2d')
  if (spec.kind === 'splash') {
    ctx.fillStyle = spec.background; ctx.fillRect(0, 0, spec.width, spec.height)
    const size = Math.round(Math.min(spec.width, spec.height) * 0.28)
    ctx.drawImage(image, (spec.width - size) / 2, (spec.height - size) / 2 - size * 0.1, size, size)
  } else {
    // Full-bleed brand gradient sampled from the tile's own corners, then the tile on top.
    const probe = document.createElement('canvas'); probe.width = probe.height = 512
    const p = probe.getContext('2d'); p.drawImage(image, 0, 0)
    const at = (x, y) => { const d = p.getImageData(x, y, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})` }
    const gradient = ctx.createLinearGradient(0, 0, spec.width, spec.height)
    gradient.addColorStop(0, at(70, 70)); gradient.addColorStop(1, at(442, 442))
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, spec.width, spec.height)
    // The tile fills the canvas (glyph stays inside the maskable safe zone); only its transparent corners show the gradient.
    const size = spec.width
    ctx.drawImage(image, (spec.width - size) / 2, (spec.height - size) / 2, size, size)
  }
  return canvas.toDataURL('image/png').split(',')[1]
}, { logo, spec })

const write = async (file, spec) => writeFile(path.join(root, 'public', file), Buffer.from(await render(spec), 'base64'))
await write('icon-maskable-512.png', { kind: 'maskable', width: 512, height: 512 })
await write('icon-maskable-192.png', { kind: 'maskable', width: 192, height: 192 })
await write('apple-touch-icon.png', { kind: 'touch', width: 180, height: 180 })
await mkdir(path.join(root, 'public', 'splash'), { recursive: true })
for (const [w, h, ratio] of splash) await write(`splash/${w * ratio}x${h * ratio}.png`, { kind: 'splash', width: w * ratio, height: h * ratio, background: BACKGROUND })
console.log('Link tags:')
for (const [w, h, ratio] of splash) console.log(`<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" href="%BASE_URL%splash/${w * ratio}x${h * ratio}.png" />`)
await browser.close()
