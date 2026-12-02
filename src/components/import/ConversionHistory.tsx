import { useNavigate } from 'react-router-dom'
import { Download, History, Pencil, Trash2 } from 'lucide-react'
import { useHistoryStore } from '@/stores/historyStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { addUnsavedDocument } from '@/stores/documentStore'
import { downloadTextFile } from '@/utils/downloadFile'
import { useConfirmation } from '@/hooks/useConfirmation'
import styles from './Import.module.css'

const fileName = (title: string) => (title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 70) || 'document') + '.md'

/** Recent conversions kept on this device only when the user opts in. */
export function ConversionHistory() {
  const { entries, remove, clear } = useHistoryStore()
  const keep = useSettingsStore(state => state.storage.keepHistory)
  const update = useSettingsStore(state => state.updateStorageSettings)
  const navigate = useNavigate(), confirm = useConfirmation()
  if (!keep) {
    return <section className={styles.history} aria-label="Conversion history">
      <header><h2><History size={16} />Recent conversions</h2></header>
      <p>History is off. Turn it on to keep your last conversions on this device, ready to download again. Nothing leaves your browser, and you can clear it any time in Settings.</p>
      <button type="button" className={`${styles.quietButton} ${styles.historyEnable}`} onClick={() => update({ keepHistory: true })}>Keep history on this device</button>
    </section>
  }
  return <section className={styles.history} aria-label="Conversion history">
    <header><h2><History size={16} />Recent conversions</h2>{entries.length > 0 && <button type="button" className={styles.quietButton} onClick={async () => { if (await confirm({ title: 'Clear conversion history?', description: 'The Markdown kept on this device for recent conversions will be deleted.', confirmLabel: 'Clear history', cancelLabel: 'Keep' })) clear() }}>Clear all</button>}</header>
    {!entries.length ? <p>Converted documents appear here. They stay on this device.</p> : <ul>{entries.map(entry => <li key={entry.id}>
      <div><strong>{entry.title}</strong><small>{entry.format.toUpperCase()} · {entry.words.toLocaleString()} words · {new Date(entry.at).toLocaleString()}</small></div>
      <div className={styles.historyActions}>
        <button type="button" className={styles.quietButton} aria-label={`Download ${entry.title}`} title="Download .md" onClick={() => downloadTextFile(entry.markdown, fileName(entry.title), 'text/markdown;charset=utf-8')}><Download size={15} /></button>
        <button type="button" className={styles.quietButton} aria-label={`Open ${entry.title} in editor`} title="Open in editor" onClick={() => { addUnsavedDocument(fileName(entry.title), entry.markdown); navigate('/workspace') }}><Pencil size={15} /></button>
        <button type="button" className={styles.quietButton} aria-label={`Remove ${entry.title} from history`} title="Remove" onClick={() => remove(entry.id)}><Trash2 size={15} /></button>
      </div>
    </li>)}</ul>}
  </section>
}
