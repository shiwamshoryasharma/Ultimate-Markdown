import { create } from 'zustand'
import type { ImportedDocument } from '@/types/import'
import { documentMarkdown } from '@/services/import/serialize'
import { useSettingsStore } from './settingsStore'

const KEY = 'ultimate-markdown/history'
const MAX_ENTRIES = 12
const MAX_ENTRY_CHARS = 400_000
const MAX_TOTAL_CHARS = 1_600_000

export interface HistoryEntry { id: string; title: string; name: string; format: string; words: number; at: number; markdown: string }
interface HistoryState {
  entries: HistoryEntry[]
  record: (documents: ImportedDocument[]) => void
  remove: (id: string) => void
  clear: () => void
}

function load(): HistoryEntry[] {
  try { const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(parsed) ? parsed : [] } catch { return [] }
}
function save(entries: HistoryEntry[]) {
  try { if (entries.length) localStorage.setItem(KEY, JSON.stringify(entries)); else localStorage.removeItem(KEY) } catch { /* storage full or blocked: history is best-effort */ }
}
const enabled = () => useSettingsStore.getState().storage.keepHistory

/** Recent conversions. Nothing is written unless the user opted in under Settings → Storage. */
export const useHistoryStore = create<HistoryState>((set, get) => ({
  entries: enabled() ? load() : [],
  record: documents => {
    if (!enabled()) return
    const fresh = documents.map<HistoryEntry>(doc => {
      const markdown = documentMarkdown(doc)
      return { id: crypto.randomUUID(), title: doc.title, name: doc.source.url ?? doc.source.name, format: doc.source.type, words: markdown.split(/\s+/).filter(Boolean).length, at: Date.now(), markdown: markdown.slice(0, MAX_ENTRY_CHARS) }
    })
    let total = 0
    const entries = [...fresh, ...get().entries].slice(0, MAX_ENTRIES).filter(entry => (total += entry.markdown.length) <= MAX_TOTAL_CHARS)
    save(entries); set({ entries })
  },
  remove: id => { const entries = get().entries.filter(entry => entry.id !== id); save(entries); set({ entries }) },
  clear: () => { save([]); set({ entries: [] }) },
}))

// Turning the option off immediately deletes what was stored.
useSettingsStore.subscribe((state, previous) => {
  if (previous.storage.keepHistory && !state.storage.keepHistory) useHistoryStore.getState().clear()
})
if (!enabled()) save([])
