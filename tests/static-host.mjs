import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { createRequire } from 'node:module'
const {Document,Packer,Paragraph}=createRequire(import.meta.url)('docx')
const word=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Bundled Word worker')]}]}))

let serveNewVersion = false
// A plain static server: no Vite and no SPA fallback to hide broken URLs.
const root = fileURLToPath(new URL('../web/', import.meta.url))
const types = { '.webmanifest':'application/manifest+json', '.mjs':'text/javascript', '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const server = createServer(async (request, response) => {
  try {
    let name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    if (name.startsWith('/Ultimate-Markdown/')) name = name.slice('/Ultimate-Markdown'.length)
    const target = path.resolve(root, '.' + name, name.endsWith('/') ? 'index.html' : '')
    if (!target.startsWith(path.resolve(root) + path.sep) || !(await stat(target)).isFile()) throw new Error('Not a file')
    response.writeHead(200, { 'Content-Type': types[path.extname(target)] ?? 'application/octet-stream' })
    let body = await readFile(target)
    // Simulates a new deployment: same files, but a worker with a different cache version.
    if (serveNewVersion && path.basename(target) === 'sw.js') body = Buffer.from(body.toString().replace(/(const cacheName = prefix \+ ')[0-9a-f]{16}'/, "$1ffffffffffffffff'"))
    response.end(body)
  } catch { response.writeHead(404); response.end('Not found') }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
let browser
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const origin = `http://127.0.0.1:${server.address().port}`
  for (const base of ['/', '/Ultimate-Markdown/']) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`) })
    await page.goto(origin + base)
    await expect(page.getByRole('heading', {name:'Every document, one Markdown workspace.'})).toBeVisible()
    expect(await page.locator('header img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
    await page.getByRole('button', {name:'Open in editor', exact:true}).click()
    await expect(page).toHaveURL(origin + base + '#/workspace')
    await page.locator('.cm-content').click()
    await page.keyboard.press('Control+f')
    await expect(page.getByRole('textbox', {name:'Find', exact:true})).toBeFocused()
    await page.keyboard.press('Escape')
    await page.reload()
    await expect(page.getByRole('link', {name:'Workspace', exact:true})).toHaveAttribute('aria-current', 'page')
    await page.getByRole('link', {name:'Home', exact:true}).click()
    await page.getByRole('button', {name:'Style & export', exact:true}).click()
    await page.getByRole('button', {name:'PDF', exact:true}).click()
    await expect(page.locator('[role=status]').filter({hasText:/^\d+ pages?$/})).toBeVisible({timeout:30000})
    await expect(page.frameLocator('iframe[title="Paginated export preview"]').locator('.pagedjs_page').first()).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', {name:'Convert document'})).toBeVisible()
    await page.getByRole('link', {name:'Import',exact:true}).click()
    await expect(page.getByLabel('Page URL',{exact:true})).toBeVisible()
    await expect(page.getByRole('button',{name:'Convert to Markdown',exact:true})).toBeVisible()
    await expect(page.getByRole('link',{name:'Ultimate Markdown home',exact:true})).toHaveAttribute('href','#/')
    await page.reload()
    await expect(page.getByLabel('Page URL',{exact:true})).toBeVisible()
    await page.getByRole('button',{name:'HTML',exact:true}).click()
    await page.getByLabel('Paste HTML',{exact:true}).fill('<main><h1>Bundled HTML worker</h1></main>')
    await page.getByRole('button',{name:'Parse & review',exact:true}).click()
    await expect(page.locator('.markdown-content h1')).toHaveText('Bundled HTML worker')
    const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download .md',exact:true}).click();expect((await download).suggestedFilename()).toBe('Bundled HTML worker.md')
    await page.getByRole('button',{name:'Close import session',exact:true}).click()
    await page.getByRole('dialog').getByRole('button',{name:'Discard review',exact:true}).click()
    await page.getByRole('button',{name:'Word Document',exact:true}).click()
    await page.getByLabel('Choose DOCX',{exact:false}).setInputFiles({name:'worker.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:word})
    await page.getByRole('button',{name:'Parse & review',exact:true}).click()
    await expect(page.locator('.markdown-content')).toContainText('Bundled Word worker')
    await page.getByRole('link',{name:'Ultimate Markdown home',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Every document, one Markdown workspace.'})).toBeVisible()
    const pdfPage = await browser.newPage()
    await pdfPage.setContent('<p>Production PDF sample</p>')
    const pdf = await pdfPage.pdf()
    await pdfPage.close()
    await page.getByRole('link',{name:'Import',exact:true}).click()
    await page.reload()
    await page.getByRole('button',{name:'PDF',exact:true}).click()
    await page.getByLabel('Choose PDF',{exact:true}).setInputFiles({name:'sample.pdf',mimeType:'application/pdf',buffer:pdf})
    await page.getByRole('button',{name:'Parse & review'}).click()
    await expect(page.locator('.markdown-content')).toContainText('Production PDF sample')
    await page.getByRole('link',{name:'Home',exact:true}).click()
    const metadata = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]')
      const manifest = await (await fetch(link.href)).json()
      const ready = await navigator.serviceWorker.ready
      return {manifest,scope:ready.scope,manifestURL:link.href}
    })
    expect(metadata.scope).toBe(origin + base)
    expect(new URL(metadata.manifest.start_url,metadata.manifestURL).href).toBe(origin + base)
    for (const icon of metadata.manifest.icons) expect((await page.request.get(new URL(icon.src,metadata.manifestURL).href)).ok()).toBe(true)
    expect(metadata.manifest.display).toBe('standalone')
    expect(metadata.manifest.icons.filter(icon => icon.purpose === 'maskable').map(icon => icon.sizes).sort()).toEqual(['192x192','512x512'])
    for (const shortcut of metadata.manifest.shortcuts) expect(new URL(shortcut.url,metadata.manifestURL).href).toMatch(origin + base + '#/')
    for (const file of ['apple-touch-icon.png','offline.html','splash/1170x2532.png','ocr/worker.min.js']) expect((await page.request.get(origin + base + file)).ok(), file).toBe(true)
    await page.evaluate(async () => {
      if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))
    })
    await page.context().setOffline(true)
    await page.reload()
    await expect(page.getByRole('heading',{name:'Every document, one Markdown workspace.'})).toBeVisible()
    await page.getByRole('link',{name:'Import',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Import to Markdown'})).toBeVisible()
    // Anything the worker cannot serve offline falls back to the branded offline page, not the browser error.
    await page.goto(origin + base + 'not-a-cached-page',{waitUntil:'domcontentloaded'})
    await expect(page.getByRole('heading',{name:'You are offline'})).toBeVisible()
    await page.context().setOffline(false)
    await page.goto(origin + base)
    // OCR engine is self-hosted under the app path, so scanned PDFs work on every host.
    const scan = await browser.newPage()
    await scan.setContent('<canvas id="c" width="1200" height="300"></canvas>')
    const image = await scan.evaluate(() => { const c = document.getElementById('c'), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,1200,300); x.fillStyle = '#000'; x.font = 'bold 80px Arial'; x.fillText('Scanned receipt 7305',60,170); return c.toDataURL('image/png') })
    await scan.setContent(`<body style="margin:0"><img src="${image}" style="width:100%"></body>`)
    const scanned = await scan.pdf(); await scan.close()
    await page.getByRole('link',{name:'Import',exact:true}).click()
    await page.getByRole('button',{name:'PDF',exact:true}).click()
    await page.getByLabel('Choose PDF',{exact:true}).setInputFiles({name:'scan.pdf',mimeType:'application/pdf',buffer:scanned})
    await page.getByRole('button',{name:'Parse & review'}).click()
    await expect(page.locator('.markdown-content')).toContainText(/receipt/i,{timeout:120000})
    // A new deployment is downloaded in the background and applied only when the user chooses.
    await page.getByRole('link',{name:'Home',exact:true}).click()
    serveNewVersion = true
    await page.evaluate(async () => { const registration = await navigator.serviceWorker.ready; await registration.update() })
    await expect(page.getByRole('status',{name:'Update ready'})).toBeVisible({timeout:20000})
    await page.getByRole('status',{name:'Update ready'}).getByRole('button',{name:'Update now'}).click()
    // The open import review counts as unsaved work, so the app asks before reloading.
    await page.getByRole('dialog').getByRole('button',{name:'Update and reload'}).click()
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).some(key => key.endsWith(':ffffffffffffffff'))).catch(() => false),{timeout:20000}).toBe(true)
    await expect.poll(() => page.evaluate(async scope => (await caches.keys()).filter(key => key.startsWith('ultimate-markdown:' + scope + ':') && !key.endsWith(':ocr')).length,origin + base).catch(() => -1),{timeout:20000}).toBe(1)
    await expect(page.getByRole('heading',{name:'Every document, one Markdown workspace.'})).toBeVisible()
    await expect(page.getByRole('status',{name:'Update ready'})).toHaveCount(0)
    serveNewVersion = false
    expect(errors).toEqual([])
    await page.close()
    console.log(`PASS: ${base} — Home, assets, hash navigation/refresh, Find, bundled paginator, HTML/DOCX workers and Markdown download.`)
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
