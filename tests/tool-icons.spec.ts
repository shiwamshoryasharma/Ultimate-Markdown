import { expect, test } from '@playwright/test'
import { createRequire } from 'node:module'
const JSZip = createRequire(import.meta.url)('jszip')

const source = [
  '| Tool | Function | Priority |', '| --- | --- | --- |',
  '| Select | Select individual objects | Essential |', '| **Box Select** | Select multiple objects | Essential |', '| Translate | Move along an axis | High |',
  '| Extrude | Pull a sketch into a solid | High |', '| &#x20;Move | Placeholder form still works | High |', '| Unknown thing | No icon expected | Low |',
].join('\n')

test('tool names get icons with or without the &#x20; placeholder, and icons travel into every export', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Try Markdown' }).fill(source)
  const icons = page.locator('.markdown-content td img')
  await expect(icons).toHaveCount(5)
  await expect(page.locator('.markdown-content tr', { hasText: 'Unknown thing' }).locator('img')).toHaveCount(0)
  await expect(page.locator('.markdown-content tr', { hasText: 'Box Select' }).locator('img')).toHaveCount(1)

  const result = await page.evaluate(async source => {
    const { buildExportModel } = await import('/src/services/conversion/model.ts')
    const { exportDocx } = await import('/src/services/conversion/docx.ts')
    const { exportXlsx } = await import('/src/services/conversion/xlsx.ts')
    const { standaloneHtml } = await import('/src/services/conversion/html.ts')
    const { DEFAULT_CONVERSION: settings } = await import('/src/types/conversion.ts')
    const model = await buildExportModel([{ id: 'one', path: 'one.md', content: source }], settings, null)
    const html = new DOMParser().parseFromString(standaloneHtml(model, settings), 'text/html')
    return { images: html.images.length, warnings: model.warnings,
      word: Array.from(new Uint8Array(await (await exportDocx(model, settings)).arrayBuffer())), excel: Array.from(new Uint8Array(await (await exportXlsx(model)).arrayBuffer())) }
  }, source)
  expect(result.warnings).toEqual([])
  expect(result.images).toBe(5) // HTML, and therefore the PDF preview built from it
  const word = await JSZip.loadAsync(Buffer.from(result.word)), excel = await JSZip.loadAsync(Buffer.from(result.excel))
  expect(Object.keys(word.files).filter(name => /^word\/media\/.+\.png$/.test(name)).length).toBeGreaterThanOrEqual(4)
  expect(Object.keys(excel.files).filter(name => /^xl\/media\/.+\.png$/.test(name)).length).toBeGreaterThanOrEqual(4)
})
