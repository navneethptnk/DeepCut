let activeScrollLockCount = 0
let previousOverflow = ''

/**
 * Reference-counted body scroll lock so stacked modals/drawers never
 * prematurely unlock scrolling when an underlying layer finishes unmounting.
 */
export function acquireBodyScrollLock() {
  if (typeof document === 'undefined') return () => {}
  if (activeScrollLockCount === 0) {
    previousOverflow = document.body.style.overflow || ''
    document.body.style.overflow = 'hidden'
  }
  activeScrollLockCount += 1
  let released = false

  return () => {
    if (released) return
    released = true
    activeScrollLockCount = Math.max(0, activeScrollLockCount - 1)
    if (activeScrollLockCount === 0) {
      document.body.style.overflow = previousOverflow
    }
  }
}
