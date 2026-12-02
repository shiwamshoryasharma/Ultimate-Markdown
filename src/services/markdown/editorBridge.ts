import type { EditorView } from '@codemirror/view'

/** The mounted editor, so global commands (palette, shortcuts) can act on it without prop drilling. */
let current: EditorView | null = null
export const setEditorView = (view: EditorView | null) => { current = view }
export const getEditorView = () => current
