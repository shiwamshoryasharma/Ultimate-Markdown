import assert from 'node:assert/strict'
import test from 'node:test'
import handler, { assertPublic, isPrivateAddress } from '../api/fetch.mjs'

const run = async (url, headers = {}, method = 'GET') => {
  const response = { statusCode: 0, headers: {}, body: '', setHeader(name, value) { this.headers[name] = value }, end(body) { this.body = String(body ?? '') } }
  await handler({ method, url, headers }, response)
  return response
}

test('private, loopback, link-local and mapped addresses are refused', () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) assert.equal(isPrivateAddress(address), true, address)
  for (const address of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) assert.equal(isPrivateAddress(address), false, address)
})

test('only public hostnames on standard ports are accepted', async () => {
  for (const url of ['http://localhost/', 'http://127.0.0.1/', 'https://intranet/', 'https://printer.local/', 'https://example.com:8443/', 'ftp://example.com/', 'https://user:pass@example.com/', 'https://metadata.internal/']) await assert.rejects(assertPublic(url), undefined, url)
})

test('requests are GET-only, same-origin only and need a public URL', async () => {
  assert.equal((await run('/api/fetch?url=https://example.com/', {}, 'POST')).statusCode, 405)
  assert.equal((await run('/api/fetch?url=https://example.com/', { 'sec-fetch-site': 'cross-site' })).statusCode, 403)
  assert.equal((await run('/api/fetch?url=http://169.254.169.254/latest/meta-data/', { 'sec-fetch-site': 'same-origin' })).statusCode, 400)
  assert.equal((await run('/api/fetch', { 'sec-fetch-site': 'same-origin' })).statusCode, 400)
})
