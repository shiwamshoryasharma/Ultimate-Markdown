import { prepareImport } from '@/services/import/prepare'
import { useConfirmation } from '@/hooks/useConfirmation'
import { ExtensionAccess } from './ExtensionAccess'
import { authorizeExtension, getExtensionStatus } from '@/services/import/extension'
import { resolveImportAssets } from '@/services/import/assets'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileCode2, FileText, Globe, Network, BookOpen, Sheet, AlignLeft } from 'lucide-react'
import { parseHtml, canonicalUrl, MAX_HTML_BYTES } from '@/services/import/html'
import { LOCAL_EXTENSIONS } from '@/services/import/fileKinds'
import { convertFiles } from '@/services/import/convertFiles'
import { usePendingImportStore } from '@/stores/pendingImportStore'
import { useHistoryStore } from '@/stores/historyStore'
import { discoverPages, retrievePage } from '@/services/import/remote'
import { useImportStore } from '@/stores/importStore'
import { DEFAULT_DOCX_MAPPINGS, type CrawlOptions, type DiscoveredPage } from '@/types/import'
import styles from './Import.module.css'

const sources = [
  {id:'url',name:'Web Page',detail:'Extract an article or documentation page.',icon:Globe},
  {id:'site',name:'Documentation Site',detail:'Discover connected pages and choose what to import.',icon:Network},
  {id:'docx',name:'Word Document',detail:'Import DOCX structure, styles and images, or text from legacy DOC.',icon:FileText},
  {id:'html',name:'HTML',detail:'Paste HTML or open a saved page.',icon:FileCode2},
  {id:'pdf',name:'PDF',detail:'Headings, lists and links; scanned pages use on-device OCR.',icon:BookOpen},
  {id:'xlsx',name:'Excel workbook',detail:'Convert worksheet values to Markdown tables.',icon:Sheet},
  {id:'txt',name:'Plain text',detail:'Keep paragraphs and line breaks.',icon:AlignLeft},
] as const
export function ImportSource() {
  const confirm=useConfirmation()
  const [params]=useSearchParams()
  // The landing page deep-links to a source, e.g. /import?source=pdf
  const [kind,setKind]=useState<typeof sources[number]['id']>(()=>sources.find(item=>item.id===params.get('source'))?.id??'url')
  const [url,setUrl]=useState(''), [html,setHtml]=useState(''), [files,setFiles]=useState<File[]>([]), [dragging,setDragging]=useState(false)
  const file=files[0]??null
  const [images,setImages]=useState<File[]>([]), [busy,setBusy]=useState(false), [error,setError]=useState('')
  const [progress,setProgress]=useState(''), [fraction,setFraction]=useState<number|null>(null)
  const [pages,setPages]=useState<DiscoveredPage[]>([])
  const [options,setOptions]=useState<CrawlOptions>({samePath:true,maxDepth:1,maxPages:10,includeImages:true,followLinks:true})
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>controller.current?.abort(),[])
  // Files or a URL handed over from the landing page convert as soon as this page opens.
  const autoStart=useRef(false)
  useEffect(()=>{
    const pending=usePendingImportStore.getState().take()
    if(!pending) return
    if(pending.kind) setKind(pending.kind)
    if(pending.files.length) setFiles(pending.files)
    if(pending.url) setUrl(pending.url)
    autoStart.current=true
  },[])

  const run=async(action:(signal:AbortSignal)=>Promise<void>)=>{
    controller.current?.abort(); const current=new AbortController();controller.current=current
    setBusy(true);setError('');setProgress('Working…');setFraction(null)
    try { await action(current.signal) } catch(reason) {setError(reason instanceof Error?reason.message:'Import failed.')}
    finally {setBusy(false);setFraction(null)}
  }
  const attachLocalImages=async(doc:ReturnType<typeof parseHtml>)=>{
    const data=new Map<string,string>()
    let total=0
    for(const image of images) {
      if(!/^image\/(png|jpeg|gif|webp)$/.test(image.type)) continue
      total+=image.size
      if(total>8*1024*1024) throw new Error('Local image attachments exceed 8 MB.')
      const value=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Cannot read '+image.name));reader.readAsDataURL(image)})
      data.set(image.webkitRelativePath || image.name,value)
    }
    for(const block of doc.blocks) {
      for(const match of block.markdown.matchAll(/!\[[^\]]*\]\(([^\s)]+)\)/g)) {
        if(/^(https?:|data:)/.test(match[1])) continue
        let path=match[1];try {path=decodeURIComponent(path)} catch { /* retain source */ }
        const normalized=path.replace(/^\.\//,'')
        const candidates=[...data].filter(([name])=>name===normalized || name.endsWith('/'+normalized) || name.split('/').at(-1)===normalized.split('/').at(-1))
        if(candidates.length===1) {
          block.markdown=block.markdown.replaceAll(match[1],candidates[0][1])
          block.warnings=block.warnings.filter(w=>!w.startsWith('Unresolved local image: '+match[1]))
        }
      }
    }
    return doc
  }
  const replaceSession=()=>!useImportStore.getState().session || confirm({title:'Replace this import review?',description:'Importing another document will replace your current review, including unsaved block changes.',confirmLabel:'Replace review',cancelLabel:'Keep reviewing'})
  const requestOnPaste = (value: string) => {
    // Only the optional extension asks for per-visit approval; without it pages download directly or through the relay.
    if (kind !== 'url' && kind !== 'site' || !getExtensionStatus().installed || getExtensionStatus().approved) return
    try { canonicalUrl(value.trim()) } catch { return }
    void authorizeExtension().catch(reason => setError(reason instanceof Error ? reason.message : 'Could not connect the extension.'))
  }
  const parse=async(signal:AbortSignal)=>{
    if(!await replaceSession() || signal.aborted) return
    if (kind === 'pdf' || kind === 'xlsx' || kind === 'txt' || kind === 'docx') {
      if (!files.length) throw new Error('Choose at least one file first.')
      const { documents, failures, styles: found } = await convertFiles(files, { signal, progress: setProgress, step: index => setFraction(files.length > 1 ? index / files.length : null), includeImages: options.includeImages, fallback: 'docx', force: kind === 'docx' ? undefined : kind })
      if (signal.aborted) return
      if (!documents.length) throw new Error(failures.join('\n'))
      documents[0].warnings.unshift(...failures.map(message => 'Skipped ' + message))
      const single = documents.length === 1 && files.length === 1 && kind === 'docx' && !/\.doc$/i.test(file!.name)
      useImportStore.getState().setDocx(single ? file : null, DEFAULT_DOCX_MAPPINGS, single ? found : [], options.includeImages)
      useImportStore.getState().setDocuments(documents)
      useHistoryStore.getState().record(documents)
      return
    }
    if(kind==='html') {
      if(file && file.size>MAX_HTML_BYTES) throw new Error('HTML file exceeds 200 MiB.')
      const content=(await prepareImport({kind:'html',file:file??new Blob([html],{type:'text/html'})},signal)).html
      if(!content.trim()) throw new Error('Paste HTML or choose an HTML file first.')
      const doc=parseHtml(content,{type:'html',name:file?.name || 'Pasted HTML',url:url.trim()?canonicalUrl(url):undefined},{includeImages:options.includeImages})
      if(options.includeImages) await attachLocalImages(doc)
      if(signal.aborted) return
      useImportStore.getState().setDocx(null,DEFAULT_DOCX_MAPPINGS,[])
      useImportStore.getState().setDocuments([doc]);useHistoryStore.getState().record([doc]);return
    }
    const selected=kind==='site'?pages.filter(p=>p.selected&&!p.error):[]
    if(kind==='site'&&!selected.length) throw new Error('Discover pages, then select at least one readable page.')
    setProgress('Retrieving page…')
    const fetched=kind==='site'?selected: [await retrievePage(url,signal)]
    setProgress('Preparing preview…')
    const documents=fetched.map(page=>parseHtml(page.html||'',{type:'url',name:new URL(page.url).pathname,url:page.url},{includeImages:kind==='url'||options.includeImages}))
    setProgress('Resolving images…')
    if(kind==='url'||options.includeImages) await resolveImportAssets(documents,signal)
    if(signal.aborted) return
    useImportStore.getState().setDocx(null,DEFAULT_DOCX_MAPPINGS,[])
    useImportStore.getState().setDocuments(documents)
    useHistoryStore.getState().record(documents)
  }
  const extensionOf=(item:File)=>LOCAL_EXTENSIONS[item.name.split('.').pop()?.toLowerCase()??'']
  const drop=(event:React.DragEvent)=>{
    event.preventDefault();setDragging(false)
    if(busy) return
    const dropped=Array.from(event.dataTransfer.files),first=dropped[0]&&extensionOf(dropped[0])
    if(!first){setError('Drop a PDF, Word (.doc or .docx), HTML, Excel (.xlsx) or plain text (.txt) file.');return}
    const target=first==='doc'?'docx':first
    setKind(target);setPages([]);setError('')
    setFiles(target==='html'?[dropped[0]]:dropped.filter(item=>{const mapped=extensionOf(item);return (mapped==='doc'?'docx':mapped)===target}))
  }
  useEffect(()=>{
    if(autoStart.current && (files.length||url.trim()) && !busy) { autoStart.current=false; void run(parse) }
  })
  return <section className={styles.source} aria-label="Import sources" data-dragging={dragging} onDragOver={e=>{if(e.dataTransfer.types.includes('Files')){e.preventDefault();setDragging(true)}}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDragging(false)}} onDrop={drop}>
    <div className={styles.sourceCards}>{sources.map(({id,name,detail,icon:Icon})=><button key={id} type="button" aria-pressed={kind===id} disabled={busy} onClick={()=>{setKind(id);setFiles([]);setError('');setPages([])}}><Icon size={23}/><strong>{name}</strong><small>{detail}</small></button>)}</div>
    {(kind==='url'||kind==='site')&&<ExtensionAccess/>}
    <div className={styles.form} data-kind={kind}>
      {(kind==='url'||kind==='site'||kind==='html')&&<label>{kind==='html'?'Source URL (optional, resolves relative links)':'Page URL'}<input type="url" value={url} placeholder="https://docs.example.com/guide/" onPaste={e=>requestOnPaste(e.clipboardData.getData('text'))} onChange={e=>{setUrl(e.target.value);setPages([])}} disabled={busy}/></label>}
      {kind==='html'&&<><label>Paste HTML<textarea value={html} onChange={e=>{setHtml(e.target.value);setFiles([])}} rows={6} placeholder="<article><h1>Your document</h1>…</article>" disabled={busy}/></label><label>Or choose HTML (up to 200 MiB)<input type="file" accept=".html,.htm,text/html" disabled={busy} onChange={e=>setFiles(Array.from(e.target.files??[]).slice(0,1))}/></label><label>Image files (optional)<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple disabled={busy} onChange={e=>setImages(Array.from(e.target.files??[]))}/><small>Use matching relative filenames. Ambiguous/missing paths are marked for review.</small></label></>}
      {kind==='docx'&&<label>Choose DOCX or DOC files<input type="file" multiple accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={busy} onChange={e=>setFiles(Array.from(e.target.files??[]))}/><small>Up to 200 MiB each. DOCX keeps styles and images; legacy DOC keeps text, tables and links.</small></label>}
      {(kind==='pdf'||kind==='txt'||kind==='xlsx')&&<label>Choose {kind.toUpperCase()}<input type="file" multiple accept={kind==='pdf'?'.pdf,application/pdf':kind==='txt'?'.txt,.text,text/plain':'.xlsx,.xlsm'} disabled={busy} onChange={e=>setFiles(Array.from(e.target.files??[]))}/></label>}
      {(kind==='pdf'||kind==='txt'||kind==='xlsx'||kind==='docx'||kind==='html')&&<p className={styles.dropHint}>{files.length?<><strong>{files.length===1?files[0].name:files.length+' files selected'}</strong>{files.length>1&&<span>{files.map(item=>item.name).join(', ')}</span>}</>:(kind==='pdf'?'Pages without selectable text are read with on-device English OCR; nothing is uploaded. ':'')+'You can also drop files anywhere on this page. Select several files to convert them as one batch.'}</p>}
      {(kind==='docx'||kind==='html'||kind==='site')&&<label className={styles.check}><input type="checkbox" checked={options.includeImages} disabled={busy} onChange={e=>setOptions({...options,includeImages:e.target.checked})}/>Include images</label>}

      {kind==='site'&&<><div className={styles.crawl}><label className={styles.check}><input type="checkbox" checked disabled/>Same domain only · never follow external pages</label><label className={styles.check}><input type="checkbox" checked={options.samePath} disabled={busy} onChange={e=>{setOptions({...options,samePath:e.target.checked});setPages([])}}/>Same documentation path only</label><label className={styles.check}><input type="checkbox" checked={options.followLinks} disabled={busy} onChange={e=>{setOptions({...options,followLinks:e.target.checked});setPages([])}}/>Follow internal links</label><label>Maximum crawl depth<input type="number" min={0} max={3} value={options.maxDepth} disabled={busy} onChange={e=>{setOptions({...options,maxDepth:Math.max(0,Math.min(3,Number(e.target.value)))});setPages([])}}/></label><label>Maximum page count<input type="number" min={1} max={30} value={options.maxPages} disabled={busy} onChange={e=>{setOptions({...options,maxPages:Math.max(1,Math.min(30,Number(e.target.value)))});setPages([])}}/></label></div><button type="button" disabled={busy} onClick={()=>void run(async signal=>{setPages([]);setPages(await discoverPages(url,options,signal,setPages))})}>Discover pages</button><p className={styles.note}>Discovery reads page HTML to find titles and links. Only selected pages enter the review. Duplicate URLs and query variants are skipped.</p>{pages.length>0&&<fieldset className={styles.pageList}><legend>Choose documentation pages ({pages.length})</legend>{pages.map((page,i)=><label key={page.url} style={{paddingLeft:12+page.depth*18}}><input type="checkbox" disabled={busy||!!page.error} checked={page.selected} onChange={e=>setPages(pages.map((p,n)=>n===i?{...p,selected:e.target.checked}:p))}/><span><strong>{page.title}</strong><small>{page.url}</small>{page.error&&<small role="status">{page.error}</small>}</span></label>)}</fieldset>}</>}
      {error&&<div role="alert" className={styles.error}>{error.split('\n').map((line,i)=><p key={i}>{line}</p>)}{(kind==='url'||kind==='site')&&<button type="button" onClick={()=>{setKind('html');setFiles([]);setError('')}}>Import saved or pasted HTML</button>}</div>}
      {busy&&<div className={styles.progress} role="status" aria-live="polite"><div className={styles.track} data-indeterminate={fraction===null}><span className={styles.fill} style={fraction===null?undefined:{'--um-progress':Math.round(fraction*100)+'%'} as React.CSSProperties}/></div><small>{progress}</small></div>}
      <div className={styles.actions}><button className={styles.primary} type="button" disabled={busy} onClick={()=>void run(parse)}>{busy?progress:kind==='site'?'Review selected pages':kind==='url'?'Convert to Markdown':'Parse & review'}</button>{busy&&<button type="button" onClick={()=>controller.current?.abort()}>Stop import</button>}</div>
    </div>
  </section>
}
