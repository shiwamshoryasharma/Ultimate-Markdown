import { create } from 'zustand'

export type ImportKind = 'url' | 'site' | 'docx' | 'html' | 'pdf' | 'xlsx' | 'txt'
interface Pending { files: File[]; kind?: ImportKind; url?: string }
interface PendingState { pending: Pending | null; set: (pending: Pending) => void; take: () => Pending | null }

/** Hand-off from the landing page (or palette) to the Import page: files or a URL to convert as soon as it opens. Held in memory only. */
export const usePendingImportStore = create<PendingState>((set, get) => ({
  pending: null,
  set: pending => set({ pending }),
  take: () => { const pending = get().pending; if (pending) set({ pending: null }); return pending },
}))
