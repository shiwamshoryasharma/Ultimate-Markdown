import { expect, test } from '@playwright/test'

test('the primary navigation is Home, Workspace and Converter, with the brand and tools in the corners', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/converter')
  const nav = page.getByRole('navigation', { name: 'Primary' })
  await expect(nav.getByRole('link')).toHaveText(['Home', 'Workspace', 'Converter'])
  const box = (await nav.boundingBox())!
  expect(Math.abs(box.x + box.width / 2 - 720)).toBeLessThan(6)
  const brand = (await page.getByRole('link', { name: 'Ultimate Markdown home' }).boundingBox())!
  const settings = (await page.getByRole('link', { name: 'Settings' }).boundingBox())!
  expect(brand.x).toBeLessThan(40)
  expect(settings.x + settings.width).toBeGreaterThan(1440 - 40)
})

test('the converter opens as a card grid, and each card opens only that conversion', async ({ page }) => {
  await page.goto('/converter')
  await expect(page.getByRole('heading', { name: 'What do you want to convert?' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Markdown to PDF/ })).toBeVisible()
  await expect(page.getByLabel('Export filename')).toHaveCount(0)
  for (const [card, heading, input] of [[/^PDF to Markdown/, 'PDF to Markdown', 'Choose PDF'], [/^Excel to Markdown/, 'Excel to Markdown', 'Choose XLSX'], [/^Text to Markdown/, 'Text to Markdown', 'Choose TXT']] as const) {
    await page.goto('/converter')
    await page.getByRole('button', { name: card }).click()
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page.getByLabel(input, { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Documentation Site' })).toHaveCount(0) // no source switcher in a focused conversion
  }
  await page.getByRole('link', { name: 'All conversions' }).click()
  await expect(page.getByRole('heading', { name: 'What do you want to convert?' })).toBeVisible()
})

test('the Markdown design and preview layer appears only for Markdown documents', async ({ page }) => {
  await page.goto('/converter')
  await page.getByRole('button', { name: /Markdown to Word/ }).click()
  await expect(page.getByRole('heading', { name: 'Convert document' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'DOCX', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/workspace')
  await page.getByRole('button', { name: /New Markdown/ }).first().click()
  await page.getByRole('link', { name: 'Converter', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Convert document' })).toBeVisible()
  await page.goto('/workspace')
  await page.getByRole('button', { name: /New Markdown/ }).first().click()
  await page.getByRole('button', { name: /Export this document/ }).click()
  await expect(page.getByRole('heading', { name: 'Convert document' })).toBeVisible()
})

test('dropdowns and scrollbars use the app styling, and buttons do not gain a border on hover', async ({ page }) => {
  await page.goto('/workspace')
  await page.getByRole('button', { name: /New Markdown/ }).first().click()
  await expect(page.locator('select')).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Insert tool icon' }).click()
  await expect(page.getByRole('listbox', { name: 'Insert tool icon' })).toBeVisible()
  await page.keyboard.press('Escape')
  const thumb = await page.evaluate(() => { const rule = [...document.styleSheets].flatMap(sheet => { try { return [...sheet.cssRules] } catch { return [] } }).find(entry => entry.cssText.includes('::-webkit-scrollbar-thumb') && !entry.cssText.includes(':hover') && entry.cssText.includes('border-radius')); return !!rule })
  expect(thumb).toBe(true)
  await page.goto('/converter')
  const card = page.getByRole('button', { name: /^PDF to Markdown/ })
  const before = await card.evaluate(el => getComputedStyle(el).borderColor)
  await card.hover(); await page.waitForTimeout(300)
  expect(await card.evaluate(el => getComputedStyle(el).borderColor)).toBe(before)
})
