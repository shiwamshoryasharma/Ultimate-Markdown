import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const XLSX = require('xlsx')
const JSZip = require('jszip')

test('tool placeholders, content SVG and inline image links survive preview and office export',async ({page}) => {
  await page.goto('/')
  const source = '| Tool | Function |\n| --- | --- |\n| &#x20;Select | Pick |\n\n<svg width="18" height="18" viewBox="0 0 18 18"><circle cx="9" cy="9" r="7" fill="red"/></svg>\n\n[Diagram](https://images.openai.com/static-rsc-4/test?purpose=inline)'
  await page.route('https://images.openai.com/**',route => route.fulfill({path:'public/icon-192.png',contentType:'image/png',headers:{'access-control-allow-origin':'*'}}))
  await page.getByRole('textbox',{name:'Try Markdown'}).fill(source)
  await expect(page.locator('.markdown-content td img')).toHaveCount(1)
  await expect(page.locator('.markdown-content a img[alt="Diagram"]')).toBeVisible()
  const result = await page.evaluate(async source => {
    const {buildExportModel} = await import('/src/services/conversion/model.ts')
    const {exportDocx} = await import('/src/services/conversion/docx.ts')
    const {exportXlsx} = await import('/src/services/conversion/xlsx.ts')
    const {standaloneHtml} = await import('/src/services/conversion/html.ts')
    const {DEFAULT_CONVERSION:s} = await import('/src/types/conversion.ts')
    const model = await buildExportModel([{id:'one',path:'one.md',content:source}],s,null)
    const html = new DOMParser().parseFromString(standaloneHtml(model,s),'text/html')
    return {sources:Array.from(html.images,i=>i.src.slice(0,11)),warnings:model.warnings,
      word:Array.from(new Uint8Array(await (await exportDocx(model,s)).arrayBuffer())),
      excel:Array.from(new Uint8Array(await (await exportXlsx(model)).arrayBuffer()))}
  },source)
  expect(result.warnings).toEqual([])
  expect(result.sources).toEqual(Array(3).fill('data:image/'))
  const word = await JSZip.loadAsync(Buffer.from(result.word)), excel = await JSZip.loadAsync(Buffer.from(result.excel))
  expect(Object.keys(word.files).filter(k => /^word\/media\/.+\.png$/.test(k))).toHaveLength(3)
  expect(Object.keys(excel.files).filter(k => /^xl\/media\/.+\.png$/.test(k))).toHaveLength(3)
  expect(await excel.file('xl/drawings/drawing1.xml').async('string')).toContain('<xdr:row>1</xdr:row>')
})
test('HTML import preserves content logos and geometric icons in downloaded Markdown',async ({page}) => {
  await page.goto('/import')
  await page.getByRole('button',{name:'HTML',exact:true}).click()
  await page.getByLabel('Paste HTML').fill('<main><h1>Brand</h1><p><img class="logo" alt="Brand logo" src="./icon-192.png"></p><p><svg aria-label="Tool" viewBox="0 0 18 18"><circle cx="9" cy="9" r="6" /></svg></p></main>')
  await page.getByRole('button',{name:'Parse & review'}).click()
  await page.getByRole('button',{name:'Markdown',exact:true}).click()
  const md=page.getByLabel('Markdown source')
  await expect(md).toContainText('![Brand logo](./icon-192.png)')
  await expect(md).toContainText('![Tool](data:image/svg+xml;base64,')
})
for (const kind of ['TXT','XLSX','PDF']) {
  test(kind+' converts a local file through the import review',async ({page}) => {
    let input = Buffer.from('First paragraph\n\nRelease sample')
    if (kind === 'XLSX') {
      const b = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(b,XLSX.utils.aoa_to_sheet([['Name','Count'],['Release sample','0012']]),'Parts')
      input = XLSX.write(b,{type:'buffer',bookType:'xlsx'})
    }
    if (kind === 'PDF') {
      await page.setContent('<h1>Release sample</h1>'); input = await page.pdf()
    }
    await page.goto('/import')
    await page.getByRole('button',{name:new RegExp('^'+({TXT:'Plain text',PDF:'PDF',XLSX:'Excel workbook'}[kind]))}).click()
    await page.getByLabel('Choose '+kind,{exact:true}).setInputFiles({name:'sample.'+kind.toLowerCase(),mimeType:'application/octet-stream',buffer:input})
    await page.getByRole('button',{name:'Parse & review'}).click()
    await expect(page.getByRole('region',{name:'Custom Preview'})).toContainText('Release sample')
    if (kind==='XLSX') await expect(page.locator('.markdown-content table')).toContainText('0012')
    await expect(page.getByRole('button',{name:'Download .md',exact:true})).toBeEnabled()
  })
}
for (const [width,height,edge] of [[390,844,'bottom'],[820,1180,'left']] as const) {
  test('primary navigation fits '+width+'px viewport',async ({page}) => {
    await page.setViewportSize({width,height})
    await page.goto('/workspace')
    const box = await page.getByRole('navigation',{name:'Primary'}).boundingBox()
    expect(box).toBeTruthy()
    if (edge==='bottom') expect(box!.y+box!.height).toBeCloseTo(height,0)
    else expect(box!.x).toBe(0)
    expect(await page.evaluate(()=> document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('link',{name:'Converter',exact:true}).click()
    await expect(page.getByRole('heading',{name:'Convert document'})).toBeVisible()
  })
}
