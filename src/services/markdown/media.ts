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
  // Modelling, sketching and everyday CAD actions.
  Extrude: 'M4 14l8 4 8-4M4 14V8l8-4 8 4v6M4 8l8 4 8-4M12 12v6', Revolve: 'M12 3v18M12 6c5 0 8 2.5 8 6s-3 6-8 6M12 6C7 6 4 8.5 4 12s3 6 8 6',
  Fillet: 'M4 4v8a8 8 0 0 0 8 8h8', Chamfer: 'M4 4v9l7 7h9', Sketch: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  Line: 'M4 20L20 4M3 20a1 1 0 1 0 2 0 1 1 0 1 0-2 0M19 4a1 1 0 1 0 2 0 1 1 0 1 0-2 0', Circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 12h.01',
  Rectangle: 'M3 6h18v12H3z', Arc: 'M4 18A12 12 0 0 1 20 18M4 18h.01M20 18h.01M12 8h.01', Polygon: 'M12 3l8 6-3 10H7L4 9z',
  Dimension: 'M3 8v8m18-8v8M3 12h18M7 9l-4 3 4 3m10-6l4 3-4 3', Measure: 'M3 16L16 3l5 5L8 21zM7 13l2 2m1-5l2 2m1-5l2 2',
  'Section View': 'M4 4h16v16H4zM4 4l16 16', Undo: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', Redo: 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3',
  Paste: 'M8 4h8v3H8zM6 5H5v16h14V5h-1M9 12h6m-6 4h6', Trim: 'M4 20L20 4M4 4l5 5m6 6l5 5', Extend: 'M3 12h12M15 7l5 5-5 5M3 6v12',
  Offset: 'M4 20V8a4 4 0 0 1 4-4h12M9 20v-7a4 4 0 0 1 4-4h7', Union: 'M5 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M9 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  Subtract: 'M5 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M16 7a5 5 0 0 1 0 10', Intersect: 'M5 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M9 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 8a5 5 0 0 1 0 8',
  Loft: 'M4 6h16M6 12h12M8 18h8M4 6l2 6 2 6M20 6l-2 6-2 6', Sweep: 'M4 20c0-8 6-8 8-8s8 0 8-8M18 4h2v2', Shell: 'M4 8l8-4 8 4v8l-8 4-8-4zM8 10l4-2 4 2v4l-4 2-4-2z',
  Pattern: 'M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4z', Hole: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  Group: 'M3 3h18v18H3zM8 8h8v8H8z', Lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4', Layer: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  Material: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 3v18M3 12h18', Render: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
  Save: 'M4 4h13l3 3v13H4zM8 4v5h8V4M8 20v-6h8v6', Export: 'M12 3v12m-4-4l4 4 4-4M4 17v4h16v-4', Import: 'M12 15V3m-4 8l4-4 4 4M4 17v4h16v-4',
}
export const toolNames = Object.keys(paths)
const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
/** Common alternative names, so a document written with "Translate" or "Copy" still gets the matching icon. */
const aliases: Record<string, string> = {
  boxselection: 'Box Select', rectangleselect: 'Box Select', marquee: 'Box Select', lasso: 'Lasso Select', freehandselect: 'Lasso Select', selecttool: 'Select', selection: 'Select',
  translate: 'Move', reflect: 'Mirror', resize: 'Scale', copy: 'Duplicate', clone: 'Duplicate', remove: 'Delete', erase: 'Delete', arrange: 'Align', distribute: 'Align',
  fit: 'Fit All', zoomtofit: 'Fit All', zoomextents: 'Fit All', focus: 'Focus Selected', visibility: 'Show / Hide', hide: 'Show / Hide', show: 'Show / Hide', cube: 'View Cube',
  snapping: 'Snap', boolean: 'Union', combine: 'Union', cut: 'Subtract', rotate3d: 'Orbit', pushpull: 'Extrude', draw: 'Sketch', pencil: 'Sketch', ruler: 'Measure', distance: 'Measure',
  cutaway: 'Section View', section: 'Section View', array: 'Pattern', linearpattern: 'Pattern', group: 'Group', layers: 'Layer', materials: 'Material', appearance: 'Material',
  rendering: 'Render', export: 'Export', import: 'Import', save: 'Save', undo: 'Undo', redo: 'Redo', paste: 'Paste',
}
const known = new Map<string, string>([...toolNames.map(name => [key(name), name] as [string, string]), ...Object.entries(aliases)])
/** The icon name for a tool label, ignoring case, punctuation, a trailing "tool" and leading placeholder spaces. */
export function matchTool(label: string): string | undefined {
  const text = key(label)
  return known.get(text) ?? known.get(text.replace(/tool$/, ''))
}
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
const plainText = (node: Element | Root): string => node.children.map(child => child.type === 'text' ? child.value : child.type === 'element' ? plainText(child) : '').join('').trim()
const hasImage = (node: Element | Root): boolean => node.children.some(child => child.type === 'element' && (child.tagName === 'img' || child.tagName === 'svg' || hasImage(child)))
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
          toolTable = !!cell && /^(tool|tools|tool name|operation|command)$/i.test(plainText(cell))
          visit(node, toolTable)
          toolTable = false
          continue
        }
        if (toolTable && node.tagName === 'tr') {
          const cell = node.children.find(c => c.type === 'element' && c.tagName === 'td')
          // A recognised tool name gets its icon whether or not the author left the "&#x20;" placeholder, and
          // even when the name is bold or linked. Cells that already hold an image are left alone.
          if (cell?.type === 'element' && !hasImage(cell)) {
            const label = plainText(cell), name = matchTool(label)
            if (name) {
              const gap = /^\s/.test(cell.children[0]?.type === 'text' ? cell.children[0].value : '')
              cell.children.unshift({type:'element', tagName:'img', properties:{src:toolIcon(name),alt:'',width:20,height:20},children:[]}, ...(gap ? [] : [{type:'text' as const, value:' '}]))
            }
          }
        }
        visit(node, toolTable)
      }
    }
    visit(tree)
  }
}
