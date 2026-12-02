import { checkExtension, downloadWithExtension, getExtensionStatus } from './extension'
import { MAX_IMPORT_BYTES } from './limits'
import { useSettingsStore } from '@/stores/settingsStore'

/** Public CORS relays used only when the page cannot be fetched directly or through this site's own function. */
const RELAYS = [
  (url: string) => `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
  (url: string) => `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
]
// null = not probed yet; false = this host has no /api/fetch function (static hosting).
let ownFunction: boolean | null = null
const isHtmlType = (type: string) => /^(text\/html|application\/xhtml\+xml)(;|$)/i.test(type)

async function request(endpoint: string, signal: AbortSignal, finalUrl: (response: Response) => string, requireMarker = false) {
  const response = await fetch(endpoint, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]) })
  if (!response.ok) throw new Error('HTTP ' + response.status)
  if (requireMarker && response.headers.get('x-um-proxy') !== '1') throw new Error('Not the page function')
  const blob = await response.blob()
  if (!blob.size || blob.size > MAX_IMPORT_BYTES) throw new Error('Unusable size')
  const type = response.headers.get('content-type') || blob.type
  // Relays sometimes drop the content type; sniff the start of the document instead.
  if (!isHtmlType(type) && !/^\s*(<!doctype html|<html|<head|<body|<\?xml)/i.test(await blob.slice(0, 512).text())) throw new Error('Not an HTML page')
  return { url: finalUrl(response), blob: new Blob([blob], { type: isHtmlType(type) ? type : 'text/html; charset=utf-8' }) }
}

/**
 * Downloads a public web page without requiring any install. Order: the companion extension if present (unchanged
 * behaviour), a direct request (works when the site allows cross-origin reads), this site's own `/api/fetch`
 * function where deployed, and finally a public relay (can be switched off in Settings). No credentials are sent.
 */
export async function fetchPage(url: string, signal: AbortSignal): Promise<{ url: string; blob: Blob }> {
  let reported: Error | undefined
  const note = (error: unknown) => { if (signal.aborted) throw new Error('Import stopped.'); reported ??= error instanceof Error ? error : undefined }
  const status = getExtensionStatus().checking ? await checkExtension() : getExtensionStatus()
  if (status.installed) {
    try { return await downloadWithExtension(url, 'page', signal) }
    catch (error) { if (error instanceof Error && /permission was not granted|Import stopped/.test(error.message)) throw error; note(error) }
  }
  try { return await request(url, signal, response => response.url || url) } catch (error) { if (signal.aborted) throw new Error('Import stopped.'); void error }
  if (ownFunction !== false) {
    try {
      const result = await request(new URL(`${import.meta.env.BASE_URL}api/fetch?url=${encodeURIComponent(url)}`, document.baseURI).href, signal, response => response.headers.get('x-final-url') || url, true)
      ownFunction = true
      return result
    } catch (error) { if (signal.aborted) throw new Error('Import stopped.'); if (ownFunction === null) ownFunction = false; void error }
  }
  if (useSettingsStore.getState().storage.webRelay) {
    for (const relay of RELAYS) {
      try { return await request(relay(url), signal, () => url) } catch (error) { if (signal.aborted) throw new Error('Import stopped.'); void error }
    }
  }
  throw reported ?? new Error('Could not download this page. The site may block automated access or require login. You can install the optional companion extension, or use Import saved or pasted HTML.')
}
