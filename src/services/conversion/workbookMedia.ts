import type JSZip from 'jszip'
import type { Element } from 'hast'
import type { ExportModel } from './model'
import { walkElements } from './model'
import { escapeHtml } from './html'

interface Picture { row:number; column:number; src:string; label:string }
export function workbookMedia(model: ExportModel) {
  const sheets: Picture[][] = [], loose: Picture[] = []
  for (const doc of model.documents) {
    const inside = new Set<Element>()
    walkElements(doc.tree, table => {
      if (table.tagName !== 'table') return
      let row = 0
      const pictures: Picture[] = []
      walkElements(table, tr => {
        if (tr.tagName !== 'tr') return
        let column = 0
        for (const cell of tr.children) {
          if (cell.type !== 'element' || !['td','th'].includes(cell.tagName)) continue
          walkElements(cell, img => {
            if (img.tagName !== 'img') return
            inside.add(img)
            pictures.push({row,column,src:String(img.properties.src || ''),label:String(img.properties.alt || '')})
          })
          column++
        }
        row++
      })
      if (row) sheets.push(pictures)
    })
    walkElements(doc.tree,img => {
      if (img.tagName === 'img' && !inside.has(img)) loose.push({row:loose.length+1,column:1,src:String(img.properties.src || ''),label:String(img.properties.alt || doc.path)})
    })
  }
  return {sheets,loose}
}
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006'
async function thumbnail(src: string) {
  if (!src.startsWith('data:image/')) return null
  const image = new Image()
  image.src = src
  try { await image.decode() } catch { return null }
  const scale = Math.min(1,88/image.naturalWidth,54/image.naturalHeight)
  const width = Math.max(1,Math.round(image.naturalWidth*scale)), height = Math.max(1,Math.round(image.naturalHeight*scale))
  const canvas = document.createElement('canvas'); canvas.width=width; canvas.height=height
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(image,0,0,width,height)
  return {width,height,bytes:canvas.toDataURL('image/png').split(',')[1]}
}
export async function embedWorkbookPictures(zip: JSZip, sheets: Picture[][]) {
  let types = await zip.file('[Content_Types].xml')!.async('string')
  const rels = 'http://schemas.openxmlformats.org/package/2006/relationships'
  const bitmaps = new Map<string, Awaited<ReturnType<typeof thumbnail>>>()
  for (const [index,pictures] of sheets.entries()) {
    if (!pictures.length) continue
    const n = index+1, anchors:string[] = [], links:string[] = []
    const heights = new Map<number,number>(), offsets = new Map<string,number>()
    for (const picture of pictures) {
      if (!bitmaps.has(picture.src)) bitmaps.set(picture.src,await thumbnail(picture.src))
      const bitmap = bitmaps.get(picture.src)
      if (!bitmap) continue
      const i=anchors.length+1, name='image'+n+'-'+i+'.png'
      zip.file('xl/media/'+name,bitmap.bytes,{base64:true})
      links.push('<Relationship Id="rId'+i+'" Type="'+office+'/image" Target="../media/'+name+'"/>')
      const cell=picture.row+':'+picture.column, offset=offsets.get(cell) ?? 2
      offsets.set(cell,offset+bitmap.height+2)
      heights.set(picture.row,Math.max(heights.get(picture.row) ?? 0,offset+bitmap.height+20))
      const size='cx="'+bitmap.width*9525+'" cy="'+bitmap.height*9525+'"'
      anchors.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${picture.column}</xdr:col><xdr:colOff>19050</xdr:colOff><xdr:row>${picture.row}</xdr:row><xdr:rowOff>${offset*9525}</xdr:rowOff></xdr:from><xdr:ext ${size}/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${i}" name="Picture ${i}" descr="${escapeHtml(picture.label)}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId${i}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`)
    }
    if (!anchors.length) continue
    const path = 'xl/worksheets/sheet'+n+'.xml'
    let sheet = await zip.file(path)!.async('string')
    sheet = sheet.replace(/<row r="(\d+)">/g,(original,r) => heights.has(+r-1) ? '<row r="'+r+'" ht="'+Math.ceil(heights.get(+r-1)!*0.75)+'" customHeight="1">' : original)
    zip.file(path,sheet.replace('</worksheet>','<drawing xmlns:r="'+office+'" r:id="rDraw"/></worksheet>'))
    zip.file('xl/worksheets/_rels/sheet'+n+'.xml.rels','<Relationships xmlns="'+rels+'"><Relationship Id="rDraw" Type="'+office+'/drawing" Target="../drawings/drawing'+n+'.xml"/></Relationships>')
    zip.file('xl/drawings/drawing'+n+'.xml','<xdr:wsDr xmlns:xdr="'+drawing+'/spreadsheetDrawing" xmlns:a="'+drawing+'/main" xmlns:r="'+office+'">'+anchors.join('')+'</xdr:wsDr>')
    zip.file('xl/drawings/_rels/drawing'+n+'.xml.rels','<Relationships xmlns="'+rels+'">'+links.join('')+'</Relationships>')
    types=types.replace('</Types>','<Override PartName="/xl/drawings/drawing'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>')
  }
  zip.file('[Content_Types].xml',types.replace('</Types>','<Default Extension="png" ContentType="image/png"/></Types>'))
}
