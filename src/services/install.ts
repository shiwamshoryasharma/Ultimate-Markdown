interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{outcome:'accepted'|'dismissed'}>
}
let prompt: InstallEvent | null = null
const changed = () => window.dispatchEvent(new Event('um-install-state'))
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault(); prompt = event as InstallEvent; changed()
})
window.addEventListener('appinstalled', () => { prompt = null; changed() })
export const canPrompt = () => !!prompt
export async function installApp() {
  const event = prompt
  if (!event) return
  prompt = null; changed()
  await event.prompt()
  await event.userChoice
}

/** True when the app already runs as an installed app (all platforms, including iOS "Add to Home Screen"). */
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
/** iPhone and iPad (iPadOS reports itself as a touch-capable Mac) have no install prompt; Safari's Share sheet is the only route. */
export const needsHomeScreenGuide = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

// A new build is downloaded in the background and waits; the page decides when to switch so open documents are never replaced silently.
let waiting: ServiceWorker | null = null
let applying = false
export const updateReady = () => !!waiting
export function applyUpdate() {
  if (!waiting) return
  applying = true
  waiting.postMessage({ type: 'SKIP_WAITING' })
}
const announce = (worker: ServiceWorker | null) => { waiting = worker; window.dispatchEvent(new Event('um-update-state')) }

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (applying) location.reload() })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').then(registration => {
      const watch = (worker: ServiceWorker | null) => worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) announce(worker)
      })
      if (registration.waiting && navigator.serviceWorker.controller) announce(registration.waiting)
      registration.addEventListener('updatefound', () => watch(registration.installing))
      const check = () => { void registration.update().catch(() => {}) }
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
      window.setInterval(check, 60 * 60 * 1000)
    }).catch(() => {})
  })
}
