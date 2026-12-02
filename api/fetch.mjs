// Optional same-origin page downloader (.mjs so it is ES-module code on every host) for hosts that run serverless functions (Vercel).
// The static app works without it: URL import then falls back to a direct request or a web relay.
//
// Safety: GET only, same-origin callers only, public http(s) hosts on standard ports, every redirect hop and every
// resolved address is checked against private ranges, HTML only, size and time limits, no cookies or credentials.
// Known limit: a hostname that changes its DNS answer between the check and the request (rebinding) is not caught here.
import { promises as dns } from 'node:dns'
import net from 'node:net'

const MAX_BYTES = 4 * 1024 * 1024 // stays under typical serverless response limits; larger pages fall back to a relay
const MAX_REDIRECTS = 5

export function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
  }
  const value = address.toLowerCase()
  if (value.startsWith('::ffff:') && net.isIPv4(value.slice(7))) return isPrivateAddress(value.slice(7))
  return value === '::1' || value === '::' || /^f[cd]/.test(value) || /^fe[89ab]/.test(value)
}

export async function assertPublic(value) {
  const url = new URL(value)
  const host = url.hostname.toLowerCase()
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) throw new Error('Only public http(s) pages on standard ports are allowed.')
  if (!host.includes('.') || net.isIP(host) || /(^|\.)(localhost|local|internal|lan|home|test|invalid)$/.test(host)) throw new Error('Only public websites can be imported.')
  const addresses = await dns.lookup(host, { all: true })
  if (!addresses.length || addresses.some(entry => isPrivateAddress(entry.address))) throw new Error('Only public websites can be imported.')
  url.hash = ''
  return url
}

export default async function handler(request, response) {
  const send = (status, message) => { response.statusCode = status; response.setHeader('content-type', 'text/plain; charset=utf-8'); response.end(message) }
  if (request.method !== 'GET') return send(405, 'Method not allowed')
  // Browsers label cross-site use; refuse it so this cannot become an open proxy for other sites.
  const site = request.headers['sec-fetch-site']
  if (site && site !== 'same-origin') return send(403, 'Same-origin use only')
  let current
  try { current = new URL(request.url, 'http://localhost').searchParams.get('url') || '' } catch { return send(400, 'Bad request') }
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const url = await assertPublic(current)
      const upstream = await fetch(url, {
        redirect: 'manual', signal: AbortSignal.timeout(15000),
        headers: { accept: 'text/html,application/xhtml+xml', 'user-agent': 'Mozilla/5.0 (compatible; UltimateMarkdown/1.0; +page-import)' },
      })
      if ([301, 302, 303, 307, 308].includes(upstream.status)) {
        const location = upstream.headers.get('location')
        if (!location) throw new Error('Redirect without a target.')
        current = new URL(location, url).href
        continue
      }
      if (!upstream.ok) return send(502, `The source website returned HTTP ${upstream.status}.`)
      const type = upstream.headers.get('content-type') || ''
      if (!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)) return send(415, 'This URL does not return an HTML page.')
      const chunks = []
      let size = 0
      for await (const chunk of upstream.body) {
        size += chunk.length
        if (size > MAX_BYTES) return send(413, 'Page too large for this function.')
        chunks.push(Buffer.from(chunk))
      }
      response.statusCode = 200
      response.setHeader('content-type', type)
      response.setHeader('x-um-proxy', '1')
      response.setHeader('x-final-url', url.href)
      response.setHeader('cache-control', 'no-store')
      return response.end(Buffer.concat(chunks))
    }
    return send(508, 'Too many redirects.')
  } catch (error) {
    return send(400, error instanceof Error ? error.message : 'Could not download this page.')
  }
}

