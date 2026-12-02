import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

// Static application files only. Documents, imports, credentials and cross-origin responses are never cached.
export async function writeOfflineWorker(root) {
  const assets = (await readdir(path.join(root,'assets'))).sort().map(name => './assets/' + name)
  const shell = ['./index.html','./offline.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./apple-touch-icon.png','./ultimate-markdown-logo.png']
  const files = [...shell,...assets]
  const revision = createHash('sha256')
  for (const file of files) revision.update(await readFile(path.join(root,file)))
  const version = revision.digest('hex').slice(0,16)
  const code = `const prefix = 'ultimate-markdown:' + self.registration.scope + ':'
const cacheName = prefix + '${version}'
// The self-hosted OCR engine is large, so it is cached on first use instead of at install.
const ocrCache = prefix + 'ocr'
const files = ${JSON.stringify(files)}
const app = new URL('./',self.registration.scope)
const urls = new Set(files.map(file => new URL(file,app).href))
const ocr = new URL('ocr/',app).href
// A new version waits until the page asks for it, so an open document is never replaced underneath the user.
self.addEventListener('message',event => { if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting() })
self.addEventListener('install',event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files.map(file => new Request(new URL(file,app),{cache:'reload'})))))
})
self.addEventListener('activate',event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName && key !== ocrCache).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch',event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== app.origin) return
  if (url.href.startsWith(ocr)) {
    event.respondWith(caches.open(ocrCache).then(async cache => {
      const hit = await cache.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok && !request.headers.has('range')) await cache.put(request, response.clone())
      return response
    }))
    return
  }
  if (request.mode === 'navigate') {
    const entry = url.pathname === app.pathname || url.pathname === app.pathname + 'index.html'
    event.respondWith(caches.open(cacheName).then(async cache => entry
      ? (await cache.match(new URL('index.html',app).href)) || fetch(request)
      : fetch(request).catch(async () => (await cache.match(new URL('offline.html',app).href)) || Response.error())))
    return
  }
  if (!urls.has(url.href)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(url.href)) || fetch(request)))
})\n`
  await writeFile(path.join(root,'sw.js'),code)
}
