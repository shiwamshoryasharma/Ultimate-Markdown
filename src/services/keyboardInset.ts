// Flags <html data-keyboard="open"> while an on-screen keyboard covers part of the page, so fixed bottom
// navigation can step aside instead of floating above the keyboard (Android resizes the layout; iOS shrinks the visual viewport).
const editable = (element: Element | null) => !!element && (element.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), textarea, select, [contenteditable=""], [contenteditable="true"]'))
const viewport = window.visualViewport
if (viewport) {
  let tallest = Math.max(window.innerHeight, viewport.height)
  const update = () => {
    const height = Math.min(window.innerHeight, viewport.height)
    // A resize without a focused field is an orientation or browser-bar change, not a keyboard.
    if (!editable(document.activeElement)) tallest = Math.max(tallest, height, window.innerHeight)
    document.documentElement.dataset.keyboard = editable(document.activeElement) && tallest - height > 150 ? 'open' : 'closed'
  }
  viewport.addEventListener('resize', update)
  window.addEventListener('orientationchange', () => { tallest = 0; window.setTimeout(() => { tallest = Math.max(window.innerHeight, viewport.height); update() }, 300) })
  document.addEventListener('focusin', () => window.setTimeout(update, 50))
  document.addEventListener('focusout', () => window.setTimeout(update, 50))
}
