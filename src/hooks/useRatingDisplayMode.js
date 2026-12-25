import { useSyncExternalStore } from 'react'
import { getRatingDisplayPreference, RATING_DISPLAY_EVENT } from '../utils/ratings'

let currentMode = getRatingDisplayPreference()
const listeners = new Set()
let initialized = false

function ensureListener() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  window.addEventListener(RATING_DISPLAY_EVENT, (event) => {
    const next = event?.detail === 'ten' ? 'ten' : getRatingDisplayPreference()
    if (next !== currentMode) {
      currentMode = next
      listeners.forEach((cb) => cb())
    }
  })
}

function subscribe(callback) {
  ensureListener()
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

function getSnapshot() {
  ensureListener()
  return currentMode
}

function getServerSnapshot() {
  return 'stars'
}

export function useRatingDisplayMode() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
