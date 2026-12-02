import { create } from 'zustand'
import { isDocumentDirty } from '@/types/document'
import { addUnsavedDocument, useDocumentStore } from './documentStore'
import { useSettingsStore } from './settingsStore'

const KEY = 'ultimate-markdown/drafts'
export interface Draft { id: string; name: string; content: string; savedAt: number }
interface DraftState { found: Draft[]; restore: () => void; discard: () => void }

const read = (): Draft[] => { try { const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(parsed) ? parsed : [] } catch { return [] } }
const write = (drafts: Draft[]) => { try { if (drafts.length) localStorage.setItem(KEY, JSON.stringify(drafts)); else localStorage.removeItem(KEY) } catch { /* quota or blocked: drafts are best-effort */ } }
const enabled = () => useSettingsStore.getState().storage.keepDrafts

/** Drafts found at startup, waiting for the user to restore or discard them. */
export const useDraftStore = create<DraftState>((set, get) => ({
  found: enabled() ? read() : [],
  restore: () => {
    // Restored text re-enters as unsaved documents; saving or downloading is still the user's call.
    get().found.forEach((draft, index, all) => addUnsavedDocument(draft.name, draft.content, undefined, index === all.length - 1))
    set({ found: [] })
  },
  discard: () => { write([]); set({ found: [] }) },
}))

let timer = 0
/** Debounced copy of every unsaved document. Started once, only acts while the setting is on. */
export function startDraftRecovery() {
  const flush = () => {
    if (!enabled()) return
    const open = [...useDocumentStore.getState().documents.values()]
      .filter(doc => isDocumentDirty(doc) && doc.content.trim() && doc.content !== '# Untitled Document\n')
      .map(doc => ({ id: doc.id, name: doc.node.name, content: doc.content, savedAt: Date.now() }))
    // Drafts from a previous visit stay stored until the user answers the recovery prompt.
    write([...open, ...useDraftStore.getState().found])
  }
  useDocumentStore.subscribe(() => { window.clearTimeout(timer); timer = window.setTimeout(flush, 800) })
  window.addEventListener('pagehide', flush)
  useSettingsStore.subscribe((state, previous) => {
    if (previous.storage.keepDrafts && !state.storage.keepDrafts) { write([]); useDraftStore.setState({ found: [] }) }
  })
  if (!enabled()) write([])
}
