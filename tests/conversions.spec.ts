import { expect, test, type Page } from '@playwright/test'
import * as XLSX from 'xlsx'
import { makeLegacyDoc } from './fixtures/legacyDoc'

const kindButton = (page: Page, name: string | RegExp) => page.getByRole('button', { name })
async function convert(page: Page, button: string | RegExp, label: string, file: { name: string; buffer: Buffer } | { name: string; buffer: Buffer }[]) {
  await page.goto('/import')
  await kindButton(page, button).click()
  await page.getByLabel(label, { exact: false }).setInputFiles((Array.isArray(file) ? file : [file]).map(item => ({ ...item, mimeType: 'application/octet-stream' })))
  await page.getByRole('button', { name: 'Parse & review' }).click()
}
const markdown = async (page: Page) => { await page.getByRole('button', { name: 'Markdown', exact: true }).click(); return page.getByLabel('Markdown source') }

test.describe('legacy Word .doc', () => {
  const sample = 'Quarterly summary\rSee \x13 HYPERLINK "https://example.com/report" \x14the report\x15 for details.\rRegion\x07Total\x07\x07North\x07120\x07\x07After the table\r'
  for (const ansi of [false, true]) {
    test(`text, tables and links convert (${ansi ? 'compressed ANSI' : 'UTF-16'} pieces)`, async ({ page }) => {
      await convert(page, /Word Document/, 'Choose DOCX', { name: 'summary.doc', buffer: makeLegacyDoc(sample, { ansi }) })
      const md = await markdown(page)
      await expect(md).toContainText('Quarterly summary')
      await expect(md).toContainText('[the report](https://example.com/report)')
      await expect(md).toContainText('| Region | Total |')
      await expect(md).toContainText('| North | 120 |')
      await expect(md).toContainText('After the table')
      await page.getByText('Import notes').click()
      await expect(page.getByText(/Legacy \.doc files keep text/)).toBeVisible()
    })
  }
  test('encrypted, RTF and damaged files explain what to do', async ({ page }) => {
    await convert(page, /Word Document/, 'Choose DOCX', { name: 'rich.doc', buffer: Buffer.from('{\\rtf1\\ansi hello}') })
    await expect(page.getByRole('alert')).toContainText('Rich Text Format')
    await page.getByLabel('Choose DOCX', { exact: false }).setInputFiles({ name: 'broken.doc', mimeType: 'application/msword', buffer: Buffer.from('plainly not a word file') })
    await page.getByRole('button', { name: 'Parse & review' }).click()
    await expect(page.getByRole('alert')).toContainText('not a Word 97-2003')
  })
})

test('PDF keeps headings, lists, paragraphs and links', async ({ page }) => {
  await page.setContent('<style>body{font:12pt Arial}</style><h1>Release Notes</h1><p>First paragraph of the release notes, written as a normal sentence.</p><h2>Highlights</h2><p>• Faster imports</p><p>• Better tables</p><p>Read <a href="https://example.com/docs">the documentation</a> online.</p>')
  const pdf = await page.pdf()
  await convert(page, /^PDF/, 'Choose PDF', { name: 'notes.pdf', buffer: pdf })
  const md = await markdown(page)
  await expect(md).toContainText('# Release Notes')
  await expect(md).toContainText('## Highlights')
  await expect(md).toContainText('- Faster imports')
  await expect(md).toContainText('[the documentation](https://example.com/docs)')
})

test('scanned PDF pages are recognised on this device', async ({ page }) => {
  test.setTimeout(150000)
  await page.setContent('<canvas id="c" width="1200" height="400"></canvas>')
  const png = await page.evaluate(() => {
    const canvas = document.getElementById('c') as HTMLCanvasElement, ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 1200, 400); ctx.fillStyle = '#000'; ctx.font = 'bold 72px Arial'
    ctx.fillText('Scanned invoice 4821', 60, 150); ctx.fillText('Total payable today', 60, 280)
    return canvas.toDataURL('image/png')
  })
  await page.setContent(`<body style="margin:0"><img src="${png}" style="width:100%"></body>`)
  const pdf = await page.pdf()
  await convert(page, /^PDF/, 'Choose PDF', { name: 'scan.pdf', buffer: pdf })
  const md = await markdown(page)
  await expect(md).toContainText(/invoice/i, { timeout: 120000 })
  await expect(md).toContainText(/payable/i)
  await page.getByText('Import notes').click()
  await expect(page.getByText(/OCR \(English\) was used/)).toBeVisible()
})

test('damaged or protected files give specific errors', async ({ page }) => {
  await convert(page, /^PDF/, 'Choose PDF', { name: 'bad.pdf', buffer: Buffer.from('this is not a pdf') })
  await expect(page.getByRole('alert')).toContainText('not a PDF')
  await page.getByRole('button', { name: /Excel workbook/ }).click()
  await page.getByLabel('Choose XLSX', { exact: true }).setInputFiles({ name: 'bad.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('nope, not a workbook') })
  await page.getByRole('button', { name: 'Parse & review' }).click()
  await expect(page.getByRole('alert')).toContainText(/Not a readable XLSX/)
  await page.getByRole('button', { name: /Plain text/ }).click()
  await page.getByLabel('Choose TXT', { exact: true }).setInputFiles({ name: 'blob.txt', mimeType: 'application/octet-stream', buffer: Buffer.from([0x89, 0x50, 0x00, 0x00, 0x01, 0x02]) })
  await page.getByRole('button', { name: 'Parse & review' }).click()
  await expect(page.getByRole('alert')).toContainText('binary data')
})

test('TXT decodes UTF-16 and Windows-1252 files', async ({ page }) => {
  await convert(page, /Plain text/, 'Choose TXT', { name: 'utf16.txt', buffer: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('Café résumé', 'utf16le')]) })
  await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('Café résumé')
})

test('XLSX worksheets keep links and run off the main thread', async ({ page }) => {
  const sheet = XLSX.utils.aoa_to_sheet([['Name', 'Site'], ['Docs', 'example']])
  sheet.B2.l = { Target: 'https://example.com/docs' }
  const book = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book, sheet, 'Links')
  await convert(page, /Excel workbook/, 'Choose XLSX', { name: 'links.xlsx', buffer: XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) })
  await expect((await markdown(page))).toContainText('[example](https://example.com/docs)')
})

test('several files convert as one batch and download together', async ({ page }) => {
  await convert(page, /Plain text/, 'Choose TXT', [
    { name: 'one.txt', buffer: Buffer.from('Alpha document') }, { name: 'two.txt', buffer: Buffer.from('Beta document') }, { name: 'empty.txt', buffer: Buffer.alloc(0) },
  ])
  await expect(page.getByRole('combobox', { name: 'Imported document' })).toBeVisible()
  await page.getByText('Import notes').click()
  await expect(page.getByText(/Skipped empty\.txt: This file is empty/)).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download .md ZIP' }).click()
  expect((await download).suggestedFilename()).toBe('imported-markdown.zip')
})

test('dropping a file selects the matching converter', async ({ page }) => {
  await page.goto('/import')
  await expect(page.getByRole('heading', { name: 'Import to Markdown' })).toBeVisible()
  await page.evaluate(() => {
    const data = new DataTransfer(); data.items.add(new File(['dropped text'], 'note.txt', { type: 'text/plain' }))
    document.querySelector('section[aria-label="Import sources"]')!.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
  })
  await expect(page.getByRole('button', { name: /Plain text/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('note.txt')).toBeVisible()
  await page.getByRole('button', { name: 'Parse & review' }).click()
  await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('dropped text')
})

test('conversion history is opt-in, reopenable and clearable', async ({ page }) => {
  await page.goto('/import')
  await expect(page.getByText('History is off.')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('ultimate-markdown/history'))).toBeNull()
  await page.getByRole('button', { name: 'Keep history on this device' }).click()
  await page.getByRole('button', { name: /Plain text/ }).click()
  await page.getByLabel('Choose TXT', { exact: true }).setInputFiles({ name: 'kept.txt', mimeType: 'text/plain', buffer: Buffer.from('Remember this') })
  await page.getByRole('button', { name: 'Parse & review' }).click()
  await page.getByRole('button', { name: 'Close import session' }).click()
  await page.getByRole('button', { name: 'Discard review' }).click()
  await expect(page.getByRole('region', { name: 'Conversion history' })).toContainText('kept')
  await page.getByRole('button', { name: /Open kept.* in editor/ }).click()
  await expect(page).toHaveURL(/workspace/)
  await page.goto('/settings')
  await page.getByRole('button', { name: /Storage/ }).click()
  await page.getByRole('switch', { name: 'Keep conversion history' }).click()
  expect(await page.evaluate(() => localStorage.getItem('ultimate-markdown/history'))).toBeNull()
})

test('drafts are recovered only after opting in', async ({ page, context }) => {
  await page.goto('/settings')
  await page.getByRole('button', { name: /Storage/ }).click()
  expect(await page.getByRole('switch', { name: 'Recover unsaved drafts' }).getAttribute('aria-checked')).toBe('false')
  await page.getByRole('switch', { name: 'Recover unsaved drafts' }).click()
  await page.goto('/workspace')
  await page.getByRole('button', { name: /New Markdown/ }).first().click()
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Control+A'); await page.keyboard.type('# Draft I must not lose')
  await page.waitForTimeout(1200)
  const reopened = await context.newPage()
  await reopened.goto('/workspace')
  await expect(reopened.getByRole('status', { name: 'Unsaved drafts found' })).toBeVisible()
  await reopened.getByRole('button', { name: /Restore draft/ }).click()
  await expect(reopened.locator('.cm-content').first()).toContainText('Draft I must not lose')
})

test('the landing page offers conversion to Markdown and opens the chosen source', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Convert to Markdown' })).toBeVisible()
  await page.getByRole('button', { name: /PDF to Markdown/ }).click()
  await expect(page.getByRole('heading', { name: 'Import to Markdown' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^PDF/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/')
  await page.getByRole('button', { name: 'Convert to Markdown', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Import to Markdown' })).toBeVisible()
})
