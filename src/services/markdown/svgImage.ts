// Rebuild static geometry only. SVG links, external paint servers, CSS, animation,
// event attributes and embedded documents never enter the image.
const shapes = new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','title'])
const attributes = new Set('viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray fill-rule opacity fill-opacity stroke-opacity transform'.split(' '))
export function svgImage(source: Element) {
  const doc = document.implementation.createDocument('http://www.w3.org/2000/svg','svg')
  function copy(from: Element, to: Element) {
    for (const attr of from.attributes) {
      const key = attr.name.toLowerCase() === 'viewbox' ? 'viewBox' : attr.name
      if (!attributes.has(key)) continue
      if ((key === 'fill' || key === 'stroke') && !/^(?:#[\da-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\))$/i.test(attr.value)) continue
      to.setAttribute(key, attr.value === 'currentColor' ? '#777fb4' : attr.value)
    }
    for (const child of from.children) {
      if (!shapes.has(child.localName)) continue
      const next = doc.createElementNS(doc.documentElement.namespaceURI,child.localName)
      if (child.localName === 'title') next.textContent = child.textContent
      else copy(child,next)
      to.append(next)
    }
  }
  copy(source,doc.documentElement)
  if (!doc.querySelector('path,rect,circle,ellipse,line,polyline,polygon')) return null
  const root = doc.documentElement
  if (!root.hasAttribute('width') && !root.hasAttribute('height')) {
    const box = root.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
    if (box?.length === 4 && box[2] > 0 && box[3] > 0) {
      root.setAttribute('width', String(box[2])); root.setAttribute('height', String(box[3]))
    }
  }
  const bytes = new TextEncoder().encode(new XMLSerializer().serializeToString(root))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return 'data:image/svg+xml;base64,' + btoa(binary)
}
