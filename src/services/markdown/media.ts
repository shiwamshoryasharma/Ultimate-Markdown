import { unified } from 'unified'
import rehypeStringify from 'rehype-stringify'
import { svgImage } from './svgImage'
import type { Element, Root } from 'hast'

// Compact, portable artwork for named tool icons. The same image travels into exports.
const paths: Record<string, string> = {
  Select: 'M4 3l6 17 3-7 7-3z', 'Box Select': 'M4 8V4h4m3 0h3m3 0h3v4m0 3v3m0 3v3h-4m-3 0h-3m-3 0H4v-4m0-3v-3',
  'Lasso Select': 'M7 18c-8-8 1-17 10-12 8 5 2 15-7 13-5-1-5-5-2-5s4 6 0 8',
  Move: 'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  Rotate: 'M4 12a8 8 0 1 1 4 7M4 6v6h6', Scale: 'M4 15v5h5m11-11V4h-5M4 20l6-6m4-4 6-6',
  Duplicate: 'M8 8h12v12H8zM5 15H3V3h12v2', Mirror: 'M12 2v20M3 5h6v14H3zm12 0h6v14h-6z',
  Align: 'M3 3v18m3-16h14v3H6zm0 7h9v3H6zm0 7h11', Delete: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 9v8m4-8v8',
  Orbit: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M2 9c2-4 21 4 20 7S2 13 2 9z',
  Pan: 'M5 12V8a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7l2-3q3-2 2 2l-4 8H9l-6-7q-1-4 2-1z',
  Zoom: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0m-1 5 6 6M7 10h6m-3-3v6',
  'Fit All': 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5', 'Focus Selected': 'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m12-4a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  'View Cube': 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',
  Grid: 'M3 3h18v18H3zM9 3v18m6-18v18M3 9h18M3 15h18', Snap: 'M3 10l6-6a7 7 0 0 1 10 10l-6 6-3-3 6-6a3 3 0 0 0-4-4l-6 6z',
  'Show / Hide': 'M2 12q10-15 20 0-10 15-20 0zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
}
export const toolNames = Object.keys(paths)
export function toolIcon(name: string) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#777fb4" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + paths[name] + '"/></svg>'
  return 'data:image/svg+xml;base64,' + btoa(svg)
}
export function isImageLink(value: string) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
      (/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(url.pathname) ||
        (url.hostname === 'images.openai.com' && url.searchParams.get('purpose') === 'inline'))
  } catch { return false }
}
export function documentMedia() {
  return (tree: Root) => {
    function visit(parent: Root | Element, toolTable = false) {
      for (const node of parent.children) {
        if (node.type !== 'element') continue
        if (node.tagName === 'svg') {
          const markup = unified().use(rehypeStringify).stringify({type:'root',children:[node]})
          const svg = new DOMParser().parseFromString(markup,'text/html').querySelector('svg')
          const src = svg && svgImage(svg)
          if (src) {
            const alt = svg.getAttribute('aria-label') || svg.querySelector('title')?.textContent || ''
            node.tagName = 'img'; node.properties = {src,alt,width:node.properties.width,height:node.properties.height}; node.children = []
          }
        }
        if (node.tagName === 'a' && parent.type === 'element' && parent.children.filter(c => c.type !== 'text' || c.value.trim()).length === 1 &&
          node.children.every(c => c.type === 'text') && isImageLink(String(node.properties.href))) {
          const alt = node.children.map(c => c.type === 'text' ? c.value : '').join('')
          node.children = [{ type: 'element', tagName: 'img', properties: { src: node.properties.href, alt }, children: [] }]
        }
        if (node.tagName === 'table') {
          const head = node.children.find(c => c.type === 'element' && c.tagName === 'thead')
          const row = head?.type === 'element' && head.children.find(c => c.type === 'element' && c.tagName === 'tr')
          const cell = row && row.type === 'element' && row.children.find(c => c.type === 'element')
          toolTable = !!cell && cell.children.some(c => c.type === 'text' && c.value.trim().toLowerCase() === 'tool')
          visit(node, toolTable)
          toolTable = false
          continue
        }
        if (toolTable && node.tagName === 'tr') {
          const cell = node.children.find(c => c.type === 'element' && c.tagName === 'td')
          if (cell?.type === 'element' && cell.children.length === 1 && cell.children[0].type === 'text') {
            const label = cell.children[0].value
            if (/^\s/.test(label) && Object.hasOwn(paths, label.trim())) {
              cell.children.unshift({type:'element', tagName:'img', properties:{src:toolIcon(label.trim()),alt:'',width:20,height:20},children:[]})
            }
          }
        }
        visit(node, toolTable)
      }
    }
    visit(tree)
  }
}
