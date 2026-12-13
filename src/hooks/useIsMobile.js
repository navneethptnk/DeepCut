import { useSyncExternalStore } from 'react'

const MOBILE_QUERY = '(max-width: 767px)'
const TOUCH_QUERY = '(hover: none), (pointer: coarse)'

function createMediaStore(query) {
  return {
    subscribe(callback) {
      const mql = window.matchMedia(query)
      mql.addEventListener('change', callback)
      return () => mql.removeEventListener('change', callback)
    },
    getSnapshot() {
      return window.matchMedia(query).matches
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
