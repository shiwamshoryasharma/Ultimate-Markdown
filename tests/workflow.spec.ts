import { expect, test, type Page } from '@playwright/test'
import * as XLSX from 'xlsx'

const workbook = () => {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Name', 'Count'], ['Release sample', '0012']]), 'Parts')
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer
}
const newDocument = async (page: Page) => {
  await page.goto('/workspace')
  await page.getByRole('button', { name: /New Markdown/ }).first().click()
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete')
}

test.describe('conversion from the landing page', () => {
  test('dropping a document converts it immediately', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Every document, one Markdown workspace.' })).toBeVisible()
    await page.evaluate(bytes => {
      const data = new DataTransfer(); data.items.add(new File([new Uint8Array(bytes)], 'parts.xlsx'))
      document.querySelector('[aria-label="Convert to Markdown"][role="region"]')!.dispatchEvent(new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }))
    }, Array.from(workbook()))
    await expect(page.getByRole('region', { name: 'Custom Preview' })).toContainText('Release sample')
    await expect(page.getByRole('button', { name: 'Download .md', exact: true })).toBeEnabled()
  })

  test('Choose files hands the file to Import and converts it', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Choose files to convert').setInputFiles({ name: 'parts.xlsx', mimeType: 'application/octet-stream', buffer: workbook() })
    await expect(page.locator('.markdown-content table')).toContainText('0012')
  })

  test('a pasted web address opens Import with the URL ready', async ({ page }) => {
    await page.goto('/')
    await page.getByLabel('Web page URL to convert').fill('https://example.com/docs/')
    await page.getByRole('button', { name: 'Convert page' }).click()
    await expect(page.getByRole('heading', { name: 'Import to Markdown' })).toBeVisible()
    await expect(page.getByLabel('Page URL', { exact: true })).toHaveValue('https://example.com/docs/')
  })
})

test.describe('editor power tools', () => {
  test('the command palette runs writing tools and navigates', async ({ page }) => {
    await newDocument(page)
    await page.keyboard.press('Control+k')
    const palette = page.getByRole('dialog', { name: 'Command palette' })
    await expect(palette).toBeVisible()
    await palette.getByRole('combobox').fill('mermaid')
    await page.keyboard.press('Enter')
    await expect(page.locator('.cm-content').first()).toContainText('flowchart LR')
    await page.keyboard.press('Control+k')
    await page.getByRole('dialog', { name: 'Command palette' }).getByRole('combobox').fill('convert a pdf')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('heading', { name: 'Import to Markdown' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^PDF/ })).toHaveAttribute('aria-pressed', 'true')
  })

  test('palette closes with Escape and hides writing tools outside the editor', async ({ page }) => {
    await page.goto('/import')
    await page.getByRole('button', { name: 'Command palette' }).click()
    const palette = page.getByRole('dialog', { name: 'Command palette' })
    await palette.getByRole('combobox').fill('bold')
    await expect(palette.getByText('No matching command')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(palette).toHaveCount(0)
  })

  test('smart paste turns copied web content into Markdown, and can be switched off', async ({ page }) => {
    await newDocument(page)
    const paste = () => page.evaluate(() => {
      const data = new DataTransfer()
      data.setData('text/html', '<h2>Plan</h2><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>')
      data.setData('text/plain', 'Plan A B 1 2')
      document.querySelector('.cm-content')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    await paste()
    await expect(page.locator('.cm-content').first()).toContainText('## Plan')
    await expect(page.locator('.cm-content').first()).toContainText('| A | B |')
    await page.goto('/settings')
    await page.getByRole('button', { name: /Editor/ }).click()
    await page.getByRole('switch', { name: 'Smart paste' }).click()
    await newDocument(page)
    await paste()
    await expect(page.locator('.cm-content').first()).toContainText('Plan A B 1 2')
  })

  test('PDF, Word, Excel and HTML files import straight into the editor', async ({ page }) => {
    await page.goto('/workspace')
    await page.locator('input[type=file][accept*=".xlsm"]').setInputFiles({ name: 'parts.xlsx', mimeType: 'application/octet-stream', buffer: workbook() })
    await expect(page.locator('.cm-content').first()).toContainText('| Name | Count |', { timeout: 30000 })
    await expect(page.locator('.cm-content').first()).toContainText('0012')
  })

  test('formatting helpers: align tables, contents, sorting and casing', async ({ page }) => {
    await page.goto('/import')
    const result = await page.evaluate(async () => {
      const tools = await import('/src/services/markdown/editorCommands.ts')
      return {
        table: tools.formatTables('| a | long header |\n|:-|-:|\n| 1 | 2 |'),
        toc: tools.buildToc('# One\n\n```\n# not a heading\n```\n\n## Two words\n\n## Two words'),
        sorted: tools.sortLines()('b\nA\nc'), unique: tools.removeDuplicateLines('x\ny\nx'), title: tools.titleCase('hello wORLD-wide'),
      }
    })
    expect(result.table).toBe('| a   | long header |\n| :-- | ----------: |\n| 1   | 2           |')
    expect(result.toc).toBe('- [One](#one)\n  - [Two words](#two-words)\n  - [Two words](#two-words-1)\n\n')
    expect(result.sorted).toBe('A\nb\nc')
    expect(result.unique).toBe('x\ny')
    expect(result.title).toBe('Hello World-Wide')
  })
})
