import { useSyncExternalStore } from 'react'

const MOBILE_QUERY = '(max-width: 767px)'
const TOUCH_QUERY = '(hover: none), (pointer: coarse)'

function createMediaStore(query) {
  let mql = null
  let currentMatches = false
  const listeners = new Set()

  const ensureInit = () => {
    if (typeof window === 'undefined' || mql) return
    mql = window.matchMedia(query)
    currentMatches = mql.matches
    mql.addEventListener('change', (event) => {
      currentMatches = event.matches
      listeners.forEach((cb) => cb())
    })
  }

  return {
    subscribe(callback) {
      ensureInit()
      listeners.add(callback)
      return () => {
        listeners.delete(callback)
      }
    },
    getSnapshot() {
      ensureInit()
      return currentMatches
    },
    getServerSnapshot() {
      return false
    },
  }
}

const mobileStore = createMediaStore(MOBILE_QUERY)
const touchStore = createMediaStore(TOUCH_QUERY)

export function useIsMobile() {
  return useSyncExternalStore(
    mobileStore.subscribe,
    mobileStore.getSnapshot,
    mobileStore.getServerSnapshot
  )
}

export function useIsTouchDevice() {
  return useSyncExternalStore(
    touchStore.subscribe,
    touchStore.getSnapshot,
    touchStore.getServerSnapshot
  )
}
