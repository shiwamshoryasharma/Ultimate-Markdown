import { useEffect, useState, type ReactNode } from 'react'
import { DownloadCloud, RefreshCw, RotateCcw, Share, X } from 'lucide-react'
import { applyUpdate, isStandalone, needsHomeScreenGuide, updateReady } from '@/services/install'
import { useConfirmation } from '@/hooks/useConfirmation'
import { useDocumentStore } from '@/stores/documentStore'
import { useDraftStore } from '@/stores/draftStore'
import { useImportStore } from '@/stores/importStore'
import styles from './AppPrompts.module.css'

const IOS_KEY = 'ultimate-markdown/ios-install-hint'
const hintSeen = () => { try { return !!localStorage.getItem(IOS_KEY) } catch { return true } }

function Prompt({ icon, title, children, actions, onClose }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode; onClose?: () => void }) {
  return <section className={styles.prompt} role="status" aria-label={title}>
    <span className={styles.icon} aria-hidden="true">{icon}</span>
    <div className={styles.body}><strong>{title}</strong><p>{children}</p>{actions && <div className={styles.actions}>{actions}</div>}</div>
    {onClose && <button type="button" className={styles.close} aria-label={`Dismiss: ${title}`} onClick={onClose}><X size={16} /></button>}
  </section>
}

/** Non-blocking notices: draft recovery, a ready update, and the iOS/iPadOS Add to Home Screen guide. */
export function AppPrompts() {
  const confirm = useConfirmation()
  const drafts = useDraftStore(state => state.found)
  const [update, setUpdate] = useState(updateReady)
  const [dismissedUpdate, setDismissedUpdate] = useState(false)
  const [ios, setIos] = useState(() => needsHomeScreenGuide() && !isStandalone() && !hintSeen())
  useEffect(() => {
    const sync = () => setUpdate(updateReady())
    window.addEventListener('um-update-state', sync)
    return () => window.removeEventListener('um-update-state', sync)
  }, [])
  const refresh = async () => {
    const unsaved = useDocumentStore.getState().hasAnyUnsaved() || !!useImportStore.getState().session
    if (unsaved && !await confirm({ title: 'Reload to update?', description: 'Unsaved documents or an import review will be discarded when the app reloads. Save or download them first, or update later.', confirmLabel: 'Update and reload', cancelLabel: 'Not now' })) return
    applyUpdate()
  }
  const dismissIos = () => { try { localStorage.setItem(IOS_KEY, '1') } catch { /* hint may return next visit */ } setIos(false) }
  if (!drafts.length && !(update && !dismissedUpdate) && !ios) return null
  return <div className={styles.host}>
    {drafts.length > 0 && <Prompt icon={<RotateCcw size={18} />} title="Unsaved drafts found" onClose={() => useDraftStore.getState().discard()}
      actions={<><button type="button" className={styles.primary} onClick={() => useDraftStore.getState().restore()}>Restore {drafts.length === 1 ? 'draft' : `${drafts.length} drafts`}</button><button type="button" onClick={() => useDraftStore.getState().discard()}>Discard</button></>}>
      {drafts.map(draft => draft.name).join(', ')} {drafts.length === 1 ? 'was' : 'were'} not saved last time. Restoring opens {drafts.length === 1 ? 'it' : 'them'} as unsaved documents.
    </Prompt>}
    {update && !dismissedUpdate && <Prompt icon={<RefreshCw size={18} />} title="Update ready" onClose={() => setDismissedUpdate(true)}
      actions={<><button type="button" className={styles.primary} onClick={() => void refresh()}>Update now</button><button type="button" onClick={() => setDismissedUpdate(true)}>Later</button></>}>
      A new version of Ultimate Markdown has been downloaded. It applies after a reload.
    </Prompt>}
    {ios && <Prompt icon={<DownloadCloud size={18} />} title="Install on this device" onClose={dismissIos}
      actions={<button type="button" onClick={dismissIos}>Got it</button>}>
      In Safari, tap <Share size={14} aria-label="Share" className={styles.inline} /> Share, then <strong>Add to Home Screen</strong> to open Ultimate Markdown like an app.
    </Prompt>}
  </div>
}
