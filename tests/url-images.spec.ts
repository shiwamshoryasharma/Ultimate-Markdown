import { expect, test, type Page } from '@playwright/test'

// 1x1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

test.describe('image URL resolution in webpage import', () => {
  test('lazy, srcset, base href, protocol-relative and special-character URLs resolve to working Markdown', async ({ page }) => {
    await page.goto('/import')
    const markdown = await page.evaluate(async () => {
      const { parseHtml } = await import('/src/services/import/html.ts')
      const html = `<html><head><base href="/media/"></head><body><article><h1>Gallery</h1>
        <p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" data-src="photos/lazy one.jpg" alt="Lazy"></p>
        <p><picture><source srcset="/cdn-cgi/image/width=480,quality=75/a.jpg 480w, /cdn-cgi/image/width=1200,quality=75/a.jpg 1200w"><img src="a-small.jpg" alt="Comma CDN"></picture></p>
        <p><img srcset="//cdn.example.org/b.png 1x, //cdn.example.org/b@2x.png 2x" alt="Protocol relative"></p>
        <p><img src="pic_(final).png" alt="Parens"></p>
        <p><img src="https://t.example.com/p.gif" width="1" height="1" alt="pixel"></p>
        <p><a href="next.html">Next</a></p></article></body></html>`
      const doc = parseHtml(html, { type: 'url', name: '/blog/post/', url: 'https://example.com/blog/post/index.html' }, { includeImages: true })
      return doc.blocks.map(block => block.markdown).join('\n')
    })
    expect(markdown).toContain('![Lazy](https://example.com/media/photos/lazy%20one.jpg)')
    expect(markdown).toContain('![Comma CDN](https://example.com/cdn-cgi/image/width=1200,quality=75/a.jpg)')
    expect(markdown).toContain('![Protocol relative](https://cdn.example.org/b@2x.png)')
    expect(markdown).toContain('![Parens](https://example.com/media/pic_%28final%29.png)')
    expect(markdown).not.toContain('t.example.com')
    expect(markdown).toContain('[Next](https://example.com/media/next.html)')
  })

  const show = async (page: Page, src: string) => {
    await page.goto('/import')
    await page.getByRole('button', { name: 'HTML', exact: true }).click()
    await page.getByLabel('Paste HTML').fill(`<main><h1>Photos</h1><p><img alt="Remote photo" src="${src}"></p></main>`)
    await page.getByRole('button', { name: 'Parse & review' }).click()
    await expect(page.getByRole('region', { name: 'Custom Preview' })).toBeVisible()
  }

  test('hotlink protection that rejects the app referrer no longer breaks images', async ({ page }) => {
    const referrers: (string | undefined)[] = []
    await page.route('https://cdn.hotlink.test/**', async route => {
      const referer = (await route.request().allHeaders())['referer']
      referrers.push(referer)
      return referer ? route.fulfill({ status: 403, body: 'hotlinking not allowed' }) : route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
    })
    // (every request the page makes for the photo must arrive without a referrer)
    await show(page, 'https://cdn.hotlink.test/a.png')
    await expect(page.locator('img[alt="Remote photo"]')).toHaveJSProperty('naturalWidth', 1)
    expect(referrers.length).toBeGreaterThan(0)
    expect(referrers.every(value => value === undefined)).toBe(true)
  })

  test('an image the browser cannot display is recovered through a credential-free read when the source allows it', async ({ page }) => {
    await page.route('https://cdn.cors.test/**', route => route.request().resourceType() === 'image'
      ? route.fulfill({ status: 403, body: 'no' })
      : route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PNG }))
    await show(page, 'https://cdn.cors.test/b.png')
    await expect(page.locator('img[alt="Remote photo"]')).toHaveAttribute('src', /^data:image\/png;base64,/)
    await expect(page.locator('img[alt="Remote photo"]')).toHaveJSProperty('naturalWidth', 1)
  })

  test('a broken image becomes a clear fallback with a link to the original, never a retry loop', async ({ page }) => {
    let requests = 0
    await page.route('https://cdn.gone.test/**', route => { requests++; return route.fulfill({ status: 404, body: 'gone' }) })
    await show(page, 'https://cdn.gone.test/c.png')
    const fallback = page.getByRole('link', { name: 'Open original' })
    await expect(fallback).toHaveAttribute('href', 'https://cdn.gone.test/c.png')
    await expect(fallback).toHaveAttribute('rel', /noreferrer/)
    await page.waitForTimeout(1000)
    expect(requests).toBeLessThan(6)
  })
})
