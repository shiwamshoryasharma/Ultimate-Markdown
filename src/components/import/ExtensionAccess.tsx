import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Globe, Puzzle } from 'lucide-react'
import { authorizeExtension, checkExtension, getExtensionStatus, revokeExtension, subscribeExtension } from '@/services/import/extension'
import { useSettingsStore } from '@/stores/settingsStore'
import styles from './Import.module.css'

/** URL import works without installing anything; the companion extension is an optional upgrade for sites that block other routes. */
export function ExtensionAccess() {
  const { installed, approved, checking } = useSyncExternalStore(subscribeExtension, getExtensionStatus)
  const relay = useSettingsStore(state => state.storage.webRelay)
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => { void checkExtension() }, [])
  const change = async () => {
    setBusy(true); setError('')
    try { if (approved) await revokeExtension(); else await authorizeExtension() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not connect the extension.') }
    finally { setBusy(false) }
  }
  return <aside className={styles.extensionAccess} aria-label="URL import connection">
    <span className={styles.accessIcon} aria-hidden="true">{installed ? <Puzzle size={18} /> : <Globe size={18} />}</span>
    <div className={styles.accessText}><strong>{approved ? 'Companion extension connected for this visit' : 'Web pages convert without installing anything'}</strong>
      <p>{approved ? 'Pages are downloaded on your device by the extension. Refreshing or leaving the app ends this session.'
        : relay ? 'Pages are fetched directly, or through a public web relay when a site blocks direct access (the page address is sent to the relay). Turn the relay off in Settings → Storage.'
        : 'Pages are fetched directly from the site. Some sites block this; the optional companion extension can fetch those.'}</p></div>
    <div className={styles.extensionActions}>
      {installed && <button type="button" disabled={busy || checking} onClick={() => void change()}>{busy ? 'Waiting for extension…' : approved ? 'End URL session' : 'Enable URL imports'}</button>}
      <a href={`${import.meta.env.BASE_URL}ultimate-markdown-extension.zip`} download>Download extension</a>
      {!relay && <Link to="/settings">Settings</Link>}
    </div>
    {!installed && !checking && <details className={styles.accessSteps}><summary>Optional: install the companion extension</summary><ol>
      <li>Download the extension ZIP and extract it to a folder you will keep.</li>
      <li>Open <code>chrome://extensions</code> or <code>edge://extensions</code>, turn on Developer mode, then choose <strong>Load unpacked</strong> and select the extracted folder containing <code>manifest.json</code>.</li>
      <li>Save any unsaved work, reload this app, and paste a URL. Select <strong>Allow for this visit</strong> in the extension window.</li>
    </ol><p>The extension is distributed as an unpacked package. Local HTML and Word imports never need it.</p></details>}
    {error && <p role="alert">{error}</p>}
  </aside>
}
