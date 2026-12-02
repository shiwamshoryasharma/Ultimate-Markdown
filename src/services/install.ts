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
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {})
  })
}
