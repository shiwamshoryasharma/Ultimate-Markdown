import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { canPrompt, installApp } from '@/services/install'

export function InstallApp() {
  const [available,setAvailable] = useState(canPrompt)
  const [installed,setInstalled] = useState(() => matchMedia('(display-mode: standalone)').matches)
  useEffect(() => {
    const update = () => setAvailable(canPrompt()), done = () => setInstalled(true)
    window.addEventListener('um-install-state',update); window.addEventListener('appinstalled',done)
    return () => { window.removeEventListener('um-install-state',update); window.removeEventListener('appinstalled',done) }
  },[])
  if (installed) return <p>Ultimate Markdown is installed.</p>
  return available ? <button type="button" onClick={() => void installApp()}><Download size={16}/> Install app</button> :
    <details><summary>Install Ultimate Markdown</summary><p>On iPhone or iPad, open this page in Safari, tap Share and choose Add to Home Screen. In Chrome or Edge, choose Install app from the browser menu when available.</p></details>
}
