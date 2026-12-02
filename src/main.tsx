import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './services/install'
import './services/keyboardInset'
import { startDraftRecovery } from './stores/draftStore'
import App from './app/App.tsx'

startDraftRecovery()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
