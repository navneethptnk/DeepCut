function getSectionFromPath() {
  if (typeof window === 'undefined') return 'cinema'
  return window.location.pathname.startsWith('/games') ? 'games' : 'cinema'
}

let initialized = false
let layerSeq = 0
let layers = []
let pushedDepth = 0
let currentSection = 'cinema'
let syncScheduled = false
let pendingPopTargetDepth = null
let pendingSectionNav = null
const routeListeners = new Set()

function notifyRouteListeners(payload) {
  for (const listener of routeListeners) {
    listener(payload)
  }
}

function flushSectionNav() {
  if (!pendingSectionNav || pendingPopTargetDepth !== null) return false
  const { section, path } = pendingSectionNav
  pendingSectionNav = null
  currentSection = section
  window.history.pushState(
    { ...(window.history.state || {}), __dcDepth: 0, __dcSection: section },
    '',
    path
  )
  pushedDepth = 0
  return true
}

function syncHistory() {
  syncScheduled = false
  if (typeof window === 'undefined') return
  if (pendingPopTargetDepth !== null) return

  const desiredDepth = layers.length

  if (desiredDepth > pushedDepth) {
    for (let d = pushedDepth + 1; d <= desiredDepth; d += 1) {
      window.history.pushState(
        { ...(window.history.state || {}), __dcDepth: d, __dcSection: currentSection },
        ''
      )
    }
    pushedDepth = desiredDepth
    return
  }

  if (desiredDepth < pushedDepth) {
    const delta = pushedDepth - desiredDepth
    pushedDepth = desiredDepth
    pendingPopTargetDepth = desiredDepth
    window.history.go(-delta)
    return
  }

  flushSectionNav()
}

function scheduleSync() {
  if (typeof window === 'undefined' || syncScheduled) return
  syncScheduled = true
  queueMicrotask(syncHistory)
}

function handlePopState(event) {
  const eventDepth = Number(event.state?.__dcDepth ?? 0)
  const nextSection = getSectionFromPath()

  if (pendingPopTargetDepth !== null) {
    pendingPopTargetDepth = null
    const navigated = flushSectionNav()
    if (!navigated && nextSection !== currentSection) {
      currentSection = nextSection
      notifyRouteListeners({ section: nextSection, fromLayerPop: false })
    }
    scheduleSync()
    return
  }

  if (eventDepth < pushedDepth) {
    const popCount = Math.min(layers.length, pushedDepth - eventDepth)
    pushedDepth = eventDepth
    if (popCount > 0) {
      const ordered = [...layers].sort((a, b) => a.priority - b.priority || a.id - b.id)
      const toClose = ordered.slice(-popCount).reverse()
      const closeIds = new Set(toClose.map((entry) => entry.id))
      layers = layers.filter((entry) => !closeIds.has(entry.id))
      for (const entry of toClose) {
        entry.onCloseRef.current?.()
      }
    }
    if (nextSection !== currentSection) {
      currentSection = nextSection
      notifyRouteListeners({ section: nextSection, fromLayerPop: true })
    }
    scheduleSync()
    return
  }

  if (eventDepth > layers.length) {
    pushedDepth = layers.length
    window.history.replaceState(
      { ...(event.state || {}), __dcDepth: layers.length, __dcSection: nextSection },
      ''
    )
    if (nextSection !== currentSection) {
      currentSection = nextSection
      notifyRouteListeners({ section: nextSection, fromLayerPop: false })
    }
    return
  }

  pushedDepth = eventDepth
  currentSection = nextSection
  notifyRouteListeners({ section: nextSection, fromLayerPop: false })
}

function initBackNavigation() {
  if (typeof window === 'undefined' || initialized) return
  initialized = true
  currentSection = getSectionFromPath()
  pushedDepth = 0
  window.history.replaceState(
    { ...(window.history.state || {}), __dcDepth: 0, __dcSection: currentSection },
    ''
  )
  window.addEventListener('popstate', handlePopState)
}

export function subscribeRoutePop(listener) {
  initBackNavigation()
  routeListeners.add(listener)
  return () => {
    routeListeners.delete(listener)
  }
}

export function registerBackLayer(priority, onCloseRef) {
  initBackNavigation()
  const id = ++layerSeq
  layers.push({ id, priority, onCloseRef })
  scheduleSync()

  return () => {
    const beforeLen = layers.length
    layers = layers.filter((entry) => entry.id !== id)
    if (layers.length !== beforeLen) {
      scheduleSync()
    }
  }
}

export function navigateToSectionHistory(nextSection, targetPath) {
  initBackNavigation()
  if (pushedDepth === 0 && layers.length === 0 && pendingPopTargetDepth === null) {
    currentSection = nextSection
    window.history.pushState(
      { ...(window.history.state || {}), __dcDepth: 0, __dcSection: nextSection },
      '',
      targetPath
    )
    return
  }
  pendingSectionNav = { section: nextSection, path: targetPath }
  scheduleSync()
}

export function replaceHistoryUrlPreservingState(nextUrl) {
  if (typeof window === 'undefined') return
  window.history.replaceState(
    {
      ...(window.history.state || {}),
      __dcDepth: pushedDepth,
      __dcSection: currentSection,
    },
    '',
    nextUrl
  )
}
