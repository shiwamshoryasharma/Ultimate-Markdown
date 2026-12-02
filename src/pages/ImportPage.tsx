import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { TopAppBar } from '@/components/layout/TopAppBar'
import { ImportSource } from '@/components/import/ImportSource'
import { ImportReview } from '@/components/import/ImportReview'
import { ConversionHistory } from '@/components/import/ConversionHistory'
import { sourceById } from '@/components/import/sourceList'
import { useImportStore } from '@/stores/importStore'
import styles from '@/components/import/Import.module.css'

/** The Markdown conversion workbench. Under /converter?source=pdf it shows only that one conversion; /import keeps every source in one place. */
export function ImportPage() {
  const session=useImportStore(s=>s.session)
  const location=useLocation(), [params]=useSearchParams()
  const focused=location.pathname.startsWith('/converter')?sourceById(params.get('source')):undefined
  return <AppShell topBar={<TopAppBar/>}><main className={styles.page}><div className={styles.container}>
    {focused&&<Link className={styles.back} to="/converter"><ArrowLeft size={15}/>All conversions</Link>}
    {!session&&<header className={styles.heading}><span className={styles.eyebrow}>{focused?'CONVERT TO MARKDOWN':'IMPORT & CONVERT'}</span><h1>{focused?focused.title:'Import to Markdown'}</h1><p>{focused?focused.detail+' Preview, copy or download in one place.':'Turn a webpage or document into clean Markdown. Preview, copy or download in one place.'}</p></header>}
    {session?<details className={styles.newImport}><summary>{focused?`Convert another ${focused.name.toLowerCase()}`:'Import another source'}</summary><ImportSource only={focused?.id}/></details>:<><ImportSource only={focused?.id}/>{!focused&&<ConversionHistory/>}</>}
    {session&&<ImportReview key={session.id}/>}
  </div></main></AppShell>
}
