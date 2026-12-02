import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

export async function writeOfflineWorker(root) {
  const assets = (await readdir(path.join(root,'assets'))).sort().map(name => './assets/' + name)
  const shell = ['./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./ultimate-markdown-logo.png']
  const files = [...shell,...assets]
  const revision = createHash('sha256')
  for (const file of files) revision.update(await readFile(path.join(root,file)))
  const version = revision.digest('hex').slice(0,16)
  const code = `const prefix = 'ultimate-markdown:' + self.registration.scope + ':'
const cacheName = prefix + '${version}'
const files = ${JSON.stringify(files)}
const app = new URL('./',self.registration.scope)
const urls = new Set(files.map(file => new URL(file,app).href))
self.addEventListener('install',event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files.map(file => new Request(new URL(file,app),{cache:'reload'})))))
})
self.addEventListener('activate',event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch',event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  const entry = event.request.mode === 'navigate' && url.origin === app.origin && (url.pathname === app.pathname || url.pathname === app.pathname+'index.html')
  if (!entry && !urls.has(url.href)) return
  event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(entry ? new URL('index.html',app).href : url.href)) || fetch(event.request)))
})\n`
  await writeFile(path.join(root,'sw.js'),code)
}
