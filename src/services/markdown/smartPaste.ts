/** True for clipboard content that carries structure worth keeping (tables, headings, lists, links, images, emphasis). Code copied from editors is left alone. */
export function isRichClipboard(data: DataTransfer): boolean {
  if (data.types.includes('vscode-editor-data') || data.types.includes('text/markdown')) return false
  return /<(table|h[1-6]|ul|ol|blockquote|img|a\s|strong|em)\b/i.test(data.getData('text/html'))
}

/** Clipboard HTML to Markdown, reusing the import pipeline (sanitising, tables, links, images). */
export async function htmlToMarkdown(html: string): Promise<string> {
  const { parseHtml } = await import('@/services/import/html')
  const doc = parseHtml(html, { type: 'html', name: 'Pasted content' }, { includeImages: true, extractMain: false })
  return doc.blocks.filter(block => block.include && !block.removed).map(block => block.markdown).join('\n\n')
}
