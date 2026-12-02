export type ThemeMode = 'system' | 'light' | 'dark'

export type CodeTheme = 'auto' | 'light' | 'dark'

export type PaperSize = 'a4' | 'letter'

export interface EditorSettings {
  fontSize: number
  lineHeight: number
  wordWrap: boolean
  tabSize: number
  showLineNumbers: boolean
  /** Pasting rich content (web pages, Word, Excel) inserts Markdown instead of flat text. */
  smartPaste: boolean
}

export interface PreviewSettings {
  fontSize: number
  contentWidth: 'narrow' | 'comfortable' | 'wide' | 'full'
  codeTheme: CodeTheme
  showToc: boolean
  tableDensity: 'comfortable' | 'compact'
  imageCaptions: boolean
  reducedMotion: boolean
}

export interface ExportSettings {
  paperSize: PaperSize
  marginMm: number
  documentTitle: string
  showPageNumbers: boolean
}

/** Local persistence is opt-in: document text is only kept on this device when the user turns these on. */
export interface StorageSettings {
  keepDrafts: boolean
  keepHistory: boolean
  /** Let URL import fall back to a public relay when a page cannot be fetched directly (the page address is sent to that relay). */
  webRelay: boolean
}

export interface AppSettings {
  theme: ThemeMode
  editor: EditorSettings
  preview: PreviewSettings
  export: ExportSettings
  storage: StorageSettings
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  editor: {
    fontSize: 15,
    lineHeight: 1.6,
    wordWrap: true,
    tabSize: 2,
    showLineNumbers: true,
    smartPaste: true,
  },
  preview: {
    fontSize: 16,
    contentWidth: 'comfortable',
    codeTheme: 'auto',
    showToc: true,
    tableDensity: 'comfortable',
    imageCaptions: true,
    reducedMotion: false,
  },
  export: {
    paperSize: 'a4',
    marginMm: 20,
    documentTitle: '',
    showPageNumbers: true,
  },
  storage: { keepDrafts: false, keepHistory: false, webRelay: true },
}
