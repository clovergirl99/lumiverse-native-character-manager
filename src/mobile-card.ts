/** Touch cards open on tap; holding reveals notes without synthesizing a second action. */
export function bindMobileCard(node: HTMLElement, activate: () => void, notes: () => void): () => void {
  let press: { id: number; x: number; y: number; held: boolean } | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let suppressUntil = 0
  let lastTouch = 0
  const control = (target: EventTarget | null) => target instanceof Element && !!target.closest('button,a,input,select,textarea,[data-ncm-card-control],.stp-card-tags')
  const clear = () => { clearTimeout(timer); timer = undefined }
  const down = (event: PointerEvent) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return
    clear(); press = null
    if (!event.isPrimary || event.button !== 0 || control(event.target)) return
    lastTouch = Date.now()
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, held: false }
    timer = setTimeout(() => {
      if (!press || !node.isConnected) return
      press.held = true; suppressUntil = Date.now() + 1200
      notes()
    }, 500)
  }
  const move = (event: PointerEvent) => {
    if (!press || press.id !== event.pointerId) return
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 12) { clear(); press = null; suppressUntil = Date.now() + 800 }
  }
  const up = (event: PointerEvent) => {
    if (!press || press.id !== event.pointerId) return
    clear()
    const held = press.held; press = null; suppressUntil = Date.now() + 800
    event.preventDefault(); event.stopImmediatePropagation()
    if (!held) activate()
  }
  const cancel = () => { clear(); if (press) suppressUntil = Date.now() + 800; press = null }
  const click = (event: MouseEvent) => {
    if (Date.now() < suppressUntil && !control(event.target)) { event.preventDefault(); event.stopImmediatePropagation() }
  }
  const menu = (event: MouseEvent) => {
    if (Date.now() - lastTouch < 1500 && !control(event.target)) { event.preventDefault(); event.stopImmediatePropagation() }
  }
  node.addEventListener('pointerdown', down, { capture: true, passive: true })
  node.addEventListener('pointermove', move, { capture: true, passive: true })
  node.addEventListener('pointerup', up, true)
  node.addEventListener('pointercancel', cancel, true)
  node.addEventListener('click', click, true)
  node.addEventListener('contextmenu', menu, true)
  return () => {
    clear(); press = null
    node.removeEventListener('pointerdown', down, true); node.removeEventListener('pointermove', move, true)
    node.removeEventListener('pointerup', up, true); node.removeEventListener('pointercancel', cancel, true)
    node.removeEventListener('click', click, true); node.removeEventListener('contextmenu', menu, true)
  }
}
