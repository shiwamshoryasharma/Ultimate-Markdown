import type { Page } from '@playwright/test'

/** Client-side navigation to the Markdown conversion workbench (no reload, so in-memory documents and reviews survive). */
export async function openImportRoute(page: Page) {
  await page.evaluate(() => { history.pushState({}, '', '/import'); window.dispatchEvent(new PopStateEvent('popstate')) })
}
