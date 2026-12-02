import { EditorSelection } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { slugify } from './slug'

/** Wraps each selection range in `before`/`after` (e.g. **bold**, *italic*). With no selection, inserts the pair and places the cursor between them. */
export function wrapSelection(view: EditorView, before: string, after: string = before): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to)
    const insert = `${before}${selected}${after}`
    return {
      changes: { from: range.from, to: range.to, insert },
      range: selected
        ? EditorSelection.range(range.from + before.length, range.from + before.length + selected.length)
        : EditorSelection.cursor(range.from + before.length),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

/** Toggles a literal prefix (e.g. "# ", "> ", "- ") at the start of the line each selection is on. */
export function toggleLinePrefix(view: EditorView, prefix: string): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from)
    const hasPrefix = line.text.startsWith(prefix)
    if (hasPrefix) {
      const removed = prefix.length
      return {
        changes: { from: line.from, to: line.from + removed, insert: '' },
        range: EditorSelection.range(
          Math.max(line.from, range.from - removed),
          Math.max(line.from, range.to - removed),
        ),
      }
    }
    return {
      changes: { from: line.from, to: line.from, insert: prefix },
      range: EditorSelection.range(range.from + prefix.length, range.to + prefix.length),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

const HEADING_LEVELS = ['#', '##', '###', '####', '#####', '######']

/** Cycles the current line through H1 → H2 → H3 → (plain paragraph) → H1 ... */
export function cycleHeading(view: EditorView): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.from)
    const match = /^(#{1,6})\s/.exec(line.text)
    const currentLevel = match ? match[1].length : 0
    const nextLevel = currentLevel >= 3 ? 0 : currentLevel + 1
    const stripped = match ? line.text.slice(match[0].length) : line.text
    const newText = nextLevel === 0 ? stripped : `${HEADING_LEVELS[nextLevel - 1]} ${stripped}`
    const delta = newText.length - line.text.length
    return {
      changes: { from: line.from, to: line.to, insert: newText },
      range: EditorSelection.range(Math.max(line.from, range.from + delta), Math.max(line.from, range.to + delta)),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

export function insertCodeBlock(view: EditorView): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to)
    if (selected) {
      const insert = `\`\`\`\n${selected}\n\`\`\``
      return {
        changes: { from: range.from, to: range.to, insert },
        range: EditorSelection.cursor(range.from + insert.length),
      }
    }
    const insert = '```\n\n```'
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.cursor(range.from + 4),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

export function insertLink(view: EditorView): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to)
    const text = selected || 'title'
    const insert = `[${text}](https://example.com)`
    const urlStart = range.from + text.length + 3
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(urlStart, urlStart + 'https://example.com'.length),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

export function insertImage(view: EditorView): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const selected = state.sliceDoc(range.from, range.to)
    const alt = selected || 'alt'
    const insert = `![${alt}](image.png)`
    const pathStart = range.from + alt.length + 4
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.range(pathStart, pathStart + 'image.png'.length),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  view.focus()
}

const TABLE_TEMPLATE = '| Name | Value |\n| --- | --- |\n| A | 1 |\n| B | 2 |\n'

export function insertTable(view: EditorView): void {
  insertBlockAtCursor(view, TABLE_TEMPLATE)
}

export function insertHorizontalRule(view: EditorView): void {
  insertBlockAtCursor(view, '\n---\n')
}

/** Inserts a `[^1]` reference at the cursor and its `[^1]: ` definition line at the end of the document, in one transaction. */
export function insertFootnote(view: EditorView): void {
  const { state } = view
  const cursor = state.selection.main.from
  const docEnd = state.doc.length
  const refInsert = '[^1]'
  const defInsert = '\n\n[^1]: '
  const changes = state.changes([
    { from: cursor, to: cursor, insert: refInsert },
    { from: docEnd, to: docEnd, insert: defInsert },
  ])
  const newDocLength = docEnd + refInsert.length + defInsert.length
  view.dispatch({ changes, selection: EditorSelection.cursor(newDocLength), scrollIntoView: true })
  view.focus()
}

export function insertMath(view: EditorView): void {
  wrapSelection(view, '$')
}

function insertBlockAtCursor(view: EditorView, block: string, skipFocus = false): void {
  const { state } = view
  const tr = state.changeByRange((range) => {
    const needsLeadingBreak = range.from > 0 && state.doc.sliceString(range.from - 1, range.from) !== '\n'
    const insert = (needsLeadingBreak ? '\n' : '') + block
    return {
      changes: { from: range.from, to: range.to, insert },
      range: EditorSelection.cursor(range.from + insert.length),
    }
  })
  view.dispatch(state.update(tr, { scrollIntoView: true }))
  if (!skipFocus) view.focus()
}

export function toggleBulletList(view: EditorView): void {
  toggleLinePrefix(view, '- ')
}

export function toggleNumberedList(view: EditorView): void {
  toggleLinePrefix(view, '1. ')
}

export function toggleTaskList(view: EditorView): void {
  toggleLinePrefix(view, '- [ ] ')
}

export function toggleQuote(view: EditorView): void {
  toggleLinePrefix(view, '> ')
}

// ---- Writing tools (used by the command palette) ----

/** Inserts a block at the cursor and selects `select` inside it (so a placeholder can be typed over immediately). */
export function insertSnippet(view: EditorView, snippet: string, select?: string): void {
  const { from, to } = view.state.selection.main
  const needsBreak = from > 0 && view.state.doc.sliceString(from - 1, from) !== '\n'
  const insert = (needsBreak ? '\n' : '') + snippet
  const at = select ? insert.indexOf(select) : -1
  view.dispatch({
    changes: { from, to, insert },
    selection: at >= 0 ? EditorSelection.range(from + at, from + at + select!.length) : EditorSelection.cursor(from + insert.length),
    scrollIntoView: true,
  })
  view.focus()
}

export const CALLOUT = (kind: string) => `> [!${kind}]\n> Write your note here.\n\n`
export const FRONT_MATTER = () => `---\ntitle: Untitled\ndate: ${new Date().toISOString().slice(0, 10)}\ntags: []\n---\n\n`
export const MERMAID = '```mermaid\nflowchart LR\n  A[Start] --> B{Decision}\n  B -->|Yes| C[Done]\n  B -->|No| A\n```\n\n'
export const DETAILS = '<details>\n<summary>Summary</summary>\n\nHidden content goes here.\n\n</details>\n\n'

/** Applies `change` to the selection, or to the whole document when nothing is selected. */
export function transformText(view: EditorView, change: (text: string) => string): void {
  const { from, to } = view.state.selection.main
  const whole = from === to
  const start = whole ? 0 : from, end = whole ? view.state.doc.length : to
  const text = view.state.sliceDoc(start, end), next = change(text)
  if (next === text) return
  view.dispatch({ changes: { from: start, to: end, insert: next }, scrollIntoView: true })
  view.focus()
}

export const sortLines = (descending = false) => (text: string) => {
  const lines = text.split('\n'), sorted = [...lines].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
  return (descending ? sorted.reverse() : sorted).join('\n')
}
export const removeDuplicateLines = (text: string) => { const seen = new Set<string>(); return text.split('\n').filter(line => !line.trim() || !seen.has(line) && !!seen.add(line)).join('\n') }
export const trimTrailingSpace = (text: string) => text.replace(/[ \t]+$/gm, '')
export const titleCase = (text: string) => text.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (_match, lead: string, letter: string) => lead + letter.toUpperCase())

/** Pads every pipe table to aligned columns, keeping the delimiter row's alignment markers. */
export function formatTables(markdown: string): string {
  const lines = markdown.split('\n'), out: string[] = []
  for (let i = 0; i < lines.length;) {
    if (!/^\s*\|.*\|\s*$/.test(lines[i])) { out.push(lines[i++]); continue }
    const block: string[] = []
    while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) block.push(lines[i++])
    const rows = block.map(line => line.trim().slice(1, -1).split(/(?<!\\)\|/).map(cell => cell.trim()))
    const isDelimiter = (row: string[]) => row.length > 0 && row.every(cell => /^:?-{1,}:?$/.test(cell))
    if (rows.length < 2 || !isDelimiter(rows[1])) { out.push(...block); continue }
    const width = Math.max(...rows.map(row => row.length))
    const widths = Array.from({ length: width }, (_, column) => Math.max(3, ...rows.map((row, index) => index === 1 ? 3 : (row[column] ?? '').length)))
    rows.forEach((row, index) => {
      const cells = widths.map((size, column) => {
        const cell = row[column] ?? ''
        if (index === 1) { const left = cell.startsWith(':'), right = cell.endsWith(':'); return (left ? ':' : '-') + '-'.repeat(size - 2) + (right ? ':' : '-') }
        return cell.padEnd(size)
      })
      out.push('| ' + cells.join(' | ') + ' |')
    })
  }
  return out.join('\n')
}

/** A linked contents list built from the document's headings (levels 1-3), in the same slugs the preview uses. */
export function buildToc(markdown: string): string {
  const slugs = new Map<string, number>(), items: string[] = []
  let fenced = false
  for (const line of markdown.split('\n')) {
    if (/^\s{0,3}(```|~~~)/.test(line)) { fenced = !fenced; continue }
    const match = !fenced && /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match) continue
    const title = match[2].replace(/[*_`]/g, '')
    items.push(`${'  '.repeat(match[1].length - 1)}- [${title}](#${slugify(match[2], slugs)})`)
  }
  return items.length ? items.join('\n') + '\n\n' : ''
}
