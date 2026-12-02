import { openImportRoute } from './helpers'
import { expect, test, type Page } from '@playwright/test'

const article = '<html><head><title>Direct guide</title></head><body><main><h1>Fetched without an extension</h1><p>Plain <strong>browser</strong> download.</p></main></body></html>'
const html = { status: 200, contentType: 'text/html; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: article }

async function convert(page: Page, url: string) {
  await page.goto('/import')
  await page.getByLabel('Page URL', { exact: true }).fill(url)
  await page.getByRole('button', { name: 'Convert to Markdown', exact: true }).click()
}

test.describe('URL import without the companion extension', () => {
  test('the panel explains that nothing needs installing and keeps the steps collapsed', async ({ page }) => {
    await page.goto('/import')
    await expect(page.getByText('Web pages convert without installing anything')).toBeVisible()
    await expect(page.getByRole('link', { name: /Download extension/i })).toBeVisible()
    await expect(page.locator('details', { hasText: 'Optional: install the companion extension' })).not.toHaveAttribute('open', '')
    await expect(page.getByRole('button', { name: 'Enable URL imports' })).toHaveCount(0)
  })

  test('downloads directly when the site allows cross-origin reads', async ({ page }) => {
    await page.route('https://docs.direct.test/**', route => route.fulfill(html))
    await convert(page, 'https://docs.direct.test/guide')
    await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('Fetched without an extension')
  })

  test('uses the site function when one is deployed, and never calls a relay', async ({ page }) => {
    let relayCalls = 0
    await page.route('https://blocked.direct.test/**', route => route.abort())
    await page.route(/corsproxy\.io|allorigins\.win/, route => { relayCalls++; return route.abort() })
    await page.route('**/api/fetch?**', route => route.fulfill({ status: 200, contentType: 'text/html', headers: { 'x-um-proxy': '1', 'x-final-url': 'https://blocked.direct.test/final' }, body: article }))
    await convert(page, 'https://blocked.direct.test/start')
    await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('Fetched without an extension')
    await expect(page.getByRole('link', { name: 'https://blocked.direct.test/final' })).toBeVisible()
    expect(relayCalls).toBe(0)
  })

  test('falls back to a web relay when direct access is blocked', async ({ page }) => {
    const relayed: string[] = []
    await page.route('https://strict.direct.test/**', route => route.abort())
    await page.route('**/api/fetch?**', route => route.fulfill({ status: 404, body: 'none' }))
    await page.route('https://corsproxy.io/**', route => { relayed.push(decodeURIComponent(route.request().url())); return route.fulfill(html) })
    await convert(page, 'https://strict.direct.test/article')
    await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('Fetched without an extension')
    expect(relayed.join()).toContain('https://strict.direct.test/article')
  })

  test('turning the relay off keeps pages local and explains the alternatives', async ({ page }) => {
    let relayCalls = 0
    await page.route('https://strict.direct.test/**', route => route.abort())
    await page.route('**/api/fetch?**', route => route.fulfill({ status: 404, body: 'none' }))
    await page.route(/corsproxy\.io|allorigins\.win/, route => { relayCalls++; return route.abort() })
    await page.goto('/settings')
    await page.getByRole('button', { name: /Storage/ }).click()
    await page.getByRole('switch', { name: 'Web relay for URL import' }).click()
    await openImportRoute(page)
    await page.getByLabel('Page URL', { exact: true }).fill('https://strict.direct.test/article')
    await page.getByRole('button', { name: 'Convert to Markdown', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(/install the optional companion extension/i)
    await expect(page.getByRole('button', { name: 'Import saved or pasted HTML' })).toBeVisible()
    expect(relayCalls).toBe(0)
  })
})
