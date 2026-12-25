import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArrowRight, SearchX } from 'lucide-react'
import { ArchiveCard } from './components/ArchiveCard'
import { BucketListSection } from './components/BucketListSection'
import { CarouselRow } from './components/CarouselRow'
import { DeepCutLoader } from './components/DeepCutLoader'
import { EmptyState } from './components/EmptyState'
import { HeroBillboard } from './components/HeroBillboard'
import { MobileBottomNav } from './components/MobileBottomNav'
import { Navbar } from './components/Navbar'

const AddTitleModal = lazy(() =>
  import('./components/AddTitleModal').then((m) => ({ default: m.AddTitleModal }))
)
const ArchiveSpaceView = lazy(() =>
  import('./components/ArchiveSpaceView').then((m) => ({ default: m.ArchiveSpaceView }))
)
const AuthScreen = lazy(() =>
  import('./components/AuthScreen').then((m) => ({ default: m.AuthScreen }))
)
const CategoriesView = lazy(() =>
  import('./components/CategoriesView').then((m) => ({ default: m.CategoriesView }))
)
const DetailModal = lazy(() =>
  import('./components/DetailModal').then((m) => ({ default: m.DetailModal }))
)
const MigrationModal = lazy(() =>
  import('./components/MigrationModal').then((m) => ({ default: m.MigrationModal }))
)
const OnboardingWalkthrough = lazy(() =>
  import('./components/OnboardingWalkthrough').then((m) => ({ default: m.OnboardingWalkthrough }))
)
const RapidBackfillModal = lazy(() =>
  import('./components/RapidBackfillModal').then((m) => ({ default: m.RapidBackfillModal }))
)
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
)
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((m) => ({ default: m.ShareModal }))
)
const SharedListView = lazy(() =>
  import('./components/SharedListView').then((m) => ({ default: m.SharedListView }))
)
const SharedRecommendationModal = lazy(() =>
  import('./components/SharedRecommendationModal').then((m) => ({
    default: m.SharedRecommendationModal,
  }))
)
const TouchActionSheet = lazy(() =>
  import('./components/TouchActionSheet').then((m) => ({ default: m.TouchActionSheet }))
)
import {
  clearVault,
  createSharedList,
  createUserPlaylist,
  DEFAULT_LANDING_SHELVES,
  deleteUserPlaylist,
  deleteVaultItem,
  exportFullBackupPayload,
  fetchInitialUserVaults,
  fetchRemainingUserVaults,
  fetchUserPlaylists,
  fetchUserSettings,
  hasCompletedOnboarding,
  hasSeenRapidBackfillKickstart,
  markRapidBackfillKickstartSeen,
  normalizeItem,
  normalizeLandingShelves,
  parseBackupPayload,
  pinVaultHero,
  readLegacyLocalBackup,
  saveUserSettings,
  updateUserPlaylist,
  upsertVaultBatch,
  upsertVaultItem,
} from './services/archiveRepository'
import { enrichGameMetadata } from './services/gameApi'
import { enrichTitleMetadata } from './services/mediaApi'
import { isSupabaseConfigured, supabase } from './services/supabaseClient'
import { executeVaultMigration } from './services/vaultMigration'
import {
  buildCategoryGroups,
  deriveItemCategories,
  isAnyStudioCategory,
  isFranchiseCategory,
} from './utils/categorizer'
import { isIndustryCategory } from './utils/languages'
import { isCrossMediaCorruptedUrl, isLikelyPortraitUrl } from './utils/mediaAspect'
import { getRatingTier } from './utils/ratings'
import { decodeShareToken, readShareItemFromUrl } from './utils/shareLink'
import { useBackHandler } from './hooks/useBackHandler'
import {
  navigateToSectionHistory,
  replaceHistoryUrlPreservingState,
  subscribeRoutePop,
} from './utils/backNavigation'

const EASE = [0.22, 1, 0.36, 1]
const PENDING_SHARE_STORAGE_KEY = 'deepcut.pending_share'

const EMPTY_SETTINGS = {
  tmdbApiKey: '',
  omdbApiKey: '',
  rawgApiKey: '',
  providerMode: 'auto',
  bucketListHidden: false,
  preferredLanguages: [],
  preferredGenres: [],
  landingShelves: DEFAULT_LANDING_SHELVES,
}

function getInitialSection() {
  if (typeof window === 'undefined') return 'cinema'
  return window.location.pathname.startsWith('/games') ? 'games' : 'cinema'
}

function stripAuthParamsFromUrl() {
  if (typeof window === 'undefined') return
  const search = new URLSearchParams(window.location.search)
  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash
  const hash = new URLSearchParams(hashRaw)

  const hasAuthParam =
    search.has('code') ||
    hash.has('access_token') ||
    hash.has('refresh_token') ||
    hash.has('provider_token')

  if (hasAuthParam) {
    search.delete('code')
    const nextSearch = search.toString()
    const nextPath =
      window.location.pathname === '/s' && !search.has('share') ? '/' : window.location.pathname
    replaceHistoryUrlPreservingState(`${nextPath}${nextSearch ? `?${nextSearch}` : ''}`)
  } else if (
    window.location.pathname === '/s' &&
    !search.has('share') &&
    !search.has('list') &&
    !search.has('error') &&
    !search.has('error_description')
  ) {
    const nextSearch = search.toString()
    replaceHistoryUrlPreservingState(`/${nextSearch ? `?${nextSearch}` : ''}`)
  }
}

function readInitialSharedItem() {
  const fromUrl = readShareItemFromUrl()
  if (fromUrl) return fromUrl
  if (typeof window === 'undefined') return null
  try {
    const pendingToken = window.sessionStorage.getItem(PENDING_SHARE_STORAGE_KEY)
    return pendingToken ? decodeShareToken(pendingToken) : null
  } catch {
    return null
  }
}

function readSharedListSlugFromUrl() {
  if (typeof window === 'undefined') return ''
  return new URLSearchParams(window.location.search).get('list')?.trim() || ''
}

function applyUpsertToList(current, item, defaultMediaType, enforceSingleHero = true) {
  const normalized = normalizeItem(item, defaultMediaType)
  const idx = current.findIndex((entry) => entry.id === normalized.id)
  let next =
    idx >= 0
      ? current.map((entry, i) => (i === idx ? normalized : entry))
      : [normalized, ...current]

  if (enforceSingleHero && normalized.isPinnedHero) {
    next = next.map((entry) => ({
      ...entry,
      isPinnedHero: entry.id === normalized.id,
    }))
  }
  return next
}

function applyBatchToList(current, incoming, defaultMediaType, enforceSingleHero = true) {
  let next = [...current]
  for (const item of incoming) {
    next = applyUpsertToList(next, item, defaultMediaType, enforceSingleHero)
  }
  return next
}

export function App() {
  const [authSession, setAuthSession] = useState(() => (isSupabaseConfigured ? undefined : null))
  const [hydratedUserId, setHydratedUserId] = useState(null)

  const [section, setSection] = useState(getInitialSection)
  const [archive, setArchive] = useState([])
  const [gamesArchive, setGamesArchive] = useState([])
  const [bucketList, setBucketList] = useState([])
  const [gamesBucketList, setGamesBucketList] = useState([])
  const [playlists, setPlaylists] = useState([])
  const [settings, setSettings] = useState(EMPTY_SETTINGS)

  const [activeTab, setActiveTab] = useState('all')
  const [categoriesInitialFocus, setCategoriesInitialFocus] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchVisibleCount, setSearchVisibleCount] = useState(36)
  const [heroOverrideId, setHeroOverrideId] = useState(null)

  const [detailState, setDetailState] = useState(null)
  const [touchSheetItemId, setTouchSheetItemId] = useState(null)
  const [addState, setAddState] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [migrationOpen, setMigrationOpen] = useState(false)
  const [isRapidBackfillOpen, setIsRapidBackfillOpen] = useState(false)
  const [isRapidBackfillKickstart, setIsRapidBackfillKickstart] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [sharedItem, setSharedItem] = useState(() => readInitialSharedItem())
  const [sharedListSlug, setSharedListSlug] = useState(() => readSharedListSlugFromUrl())
  const [sharedSaved, setSharedSaved] = useState(false)
  const [hideSharedForAuth, setHideSharedForAuth] = useState(false)
  const [shareSheetItem, setShareSheetItem] = useState(null)
  const [toast, setToast] = useState(null)
  const [enrichTick, setEnrichTick] = useState(0)

  const attemptedEnrichRef = useRef(new Set())
  const enrichInFlightRef = useRef(false)
  const toastTimerRef = useRef(null)
  const hasPendingShareRef = useRef(Boolean(sharedItem))
  useEffect(() => {
    hasPendingShareRef.current = Boolean(sharedItem)
  }, [sharedItem])

  const user = authSession?.user || null
  const userId = user?.id || null
  const activeUserIdRef = useRef(userId)
  const archiveRef = useRef(archive)
  const gamesArchiveRef = useRef(gamesArchive)
  const sectionRef = useRef(section)
  const heroOverrideIdRef = useRef(heroOverrideId)
  useEffect(() => {
    activeUserIdRef.current = userId
  }, [userId])
  useEffect(() => {
    archiveRef.current = archive
  }, [archive])
  useEffect(() => {
    gamesArchiveRef.current = gamesArchive
  }, [gamesArchive])
  useEffect(() => {
    sectionRef.current = section
  }, [section])
  useEffect(() => {
    heroOverrideIdRef.current = heroOverrideId
  }, [heroOverrideId])

  useEffect(() => {
    if (!userId || hydratedUserId !== userId || typeof window === 'undefined') return undefined
    const prefetch = () => {
      import('./components/DetailModal').catch(() => {})
      import('./components/AddTitleModal').catch(() => {})
      import('./components/CategoriesView').catch(() => {})
      import('./components/TouchActionSheet').catch(() => {})
    }
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(prefetch, { timeout: 2500 })
      return () => window.cancelIdleCallback(id)
    }
    const timer = window.setTimeout(prefetch, 1200)
    return () => window.clearTimeout(timer)
  }, [userId, hydratedUserId])
  const isGames = section === 'games'
  const activeItems = isGames ? gamesArchive : archive
  const setActiveItems = isGames ? setGamesArchive : setArchive
  const activeBucketItems = isGames ? gamesBucketList : bucketList
  const setActiveBucketItems = isGames ? setGamesBucketList : setBucketList

  const showToast = useCallback((message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(message)
    toastTimerRef.current = setTimeout(() => {
      setToast((current) => (current === message ? null : current))
      toastTimerRef.current = null
    }, 2600)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const resetAllInMemoryState = useCallback(() => {
    setArchive([])
    setGamesArchive([])
    setBucketList([])
    setGamesBucketList([])
    setPlaylists([])
    setSettings(EMPTY_SETTINGS)
    setActiveTab('all')
    setCategoriesInitialFocus(null)
    setSearchQuery('')
    setSearchVisibleCount(36)
    setHeroOverrideId(null)
    setDetailState(null)
    setTouchSheetItemId(null)
    setAddState(null)
    setSettingsOpen(false)
    setMigrationOpen(false)
    setIsRapidBackfillOpen(false)
    setIsRapidBackfillKickstart(false)
    setOnboardingOpen(false)
    setShareSheetItem(null)
    setSharedSaved(false)
    attemptedEnrichRef.current.clear()
    enrichInFlightRef.current = false
    setEnrichTick(0)
    setHydratedUserId(null)
  }, [])

  useEffect(() => {
    if (!supabase) return undefined

    let active = true

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return
        const session = data?.session ?? null
        setAuthSession(session)
        if (session?.user) {
          stripAuthParamsFromUrl()
          setHideSharedForAuth(false)
          setSharedItem((prev) => prev || readInitialSharedItem())
        }
      })
      .catch(() => {
        if (active) setAuthSession(null)
      })

    const { data: subscriptionData } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return
      setAuthSession(nextSession ?? null)
      if (nextSession?.user) {
        stripAuthParamsFromUrl()
        setHideSharedForAuth(false)
        setSharedItem((prev) => prev || readInitialSharedItem())
      } else {
        resetAllInMemoryState()
      }
    })

    return () => {
      active = false
      subscriptionData?.subscription?.unsubscribe()
    }
  }, [resetAllInMemoryState])

  useEffect(() => {
    if (!userId || hydratedUserId === userId) return undefined

    let cancelled = false

    Promise.all([
      fetchInitialUserVaults(userId),
      fetchUserSettings(userId),
      fetchUserPlaylists(userId).catch(() => []),
    ])
      .then(([vaults, remoteSettings, remotePlaylists]) => {
        if (cancelled) return
        attemptedEnrichRef.current.clear()
        setArchive(vaults.archive)
        setGamesArchive(vaults.gamesArchive)
        setBucketList(vaults.bucketList)
        setGamesBucketList(vaults.gamesBucketList)
        setPlaylists(Array.isArray(remotePlaylists) ? remotePlaylists : [])
        setSettings(remoteSettings)
        setHydratedUserId(userId)

        const totalVaultCount =
          vaults.archive.length +
          vaults.gamesArchive.length +
          vaults.bucketList.length +
          vaults.gamesBucketList.length
        const hasPreferredLanguages =
          Array.isArray(remoteSettings.preferredLanguages) &&
          remoteSettings.preferredLanguages.length > 0
        const isFirstTimeUser =
          totalVaultCount === 0 &&
          !hasPreferredLanguages &&
          !hasSeenRapidBackfillKickstart(userId)

        if (isFirstTimeUser && !hasPendingShareRef.current) {
          setIsRapidBackfillKickstart(true)
          setIsRapidBackfillOpen(true)
        } else if (!hasCompletedOnboarding()) {
          setOnboardingOpen(true)
        }
        try {
          localStorage.setItem(
            'deepcut.bucketlist.hidden.v1',
            String(Boolean(remoteSettings.bucketListHidden))
          )
        } catch {
          // Ignore storage errors
        }

        const hasRemaining =
          vaults.hasMore.archive ||
          vaults.hasMore.gamesArchive ||
          vaults.hasMore.bucketList ||
          vaults.hasMore.gamesBucketList

        if (hasRemaining) {
          fetchRemainingUserVaults(userId, vaults.hasMore, vaults.initialPageSize)
            .then((rest) => {
              if (activeUserIdRef.current !== userId) return
              if (rest.archive.length) {
                setArchive((prev) => applyBatchToList(prev, rest.archive, 'movie', false))
              }
              if (rest.gamesArchive.length) {
                setGamesArchive((prev) => applyBatchToList(prev, rest.gamesArchive, 'game', false))
              }
              if (rest.bucketList.length) {
                setBucketList((prev) => applyBatchToList(prev, rest.bucketList, 'movie', false))
              }
              if (rest.gamesBucketList.length) {
                setGamesBucketList((prev) =>
                  applyBatchToList(prev, rest.gamesBucketList, 'game', false)
                )
              }
            })
            .catch(() => {})
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHydratedUserId(userId)
          showToast('Could not sync cloud vault. Please try reloading.')
        }
      })

    return () => {
      cancelled = true
    }
  }, [userId, hydratedUserId, showToast])

  useEffect(() => {
    return subscribeRoutePop(({ section: nextSection, fromLayerPop }) => {
      setSection(nextSection)
      setSharedItem(readShareItemFromUrl())
      setSharedListSlug(readSharedListSlugFromUrl())
      if (!fromLayerPop) {
        setActiveTab('all')
        setCategoriesInitialFocus(null)
        setSearchQuery('')
        setHeroOverrideId(null)
        setDetailState(null)
        setTouchSheetItemId(null)
      }
    })
  }, [])

  useEffect(() => {
    if (sharedListSlug) return
    document.title = isGames
      ? 'DeepCut Games — Personal Game Archive'
      : 'DeepCut — Personal Cinema & TV Archive'
  }, [isGames, sharedListSlug])

  const handleSectionChange = useCallback(
    (nextSection) => {
      if (nextSection === section) return
      const targetPath = nextSection === 'games' ? '/games' : '/'
      setSection(nextSection)
      setActiveTab('all')
      setCategoriesInitialFocus(null)
      setSearchQuery('')
      setSearchVisibleCount(36)
      setHeroOverrideId(null)
      setDetailState(null)
      setTouchSheetItemId(null)
      navigateToSectionHistory(nextSection, targetPath)
      window.scrollTo({ top: 0, behavior: 'auto' })
    },
    [section]
  )

  useEffect(() => {
    if (!userId || hydratedUserId !== userId || enrichInFlightRef.current) return

    const corruptedFirst = []
    const visiblePriority = []
    const restMissing = []
    for (const item of activeItems) {
      if (attemptedEnrichRef.current.has(item.id)) continue
      if (item.source === 'manual' || String(item.id || '').startsWith('manual:')) continue
      const hasCorruptedArt = [item.posterUrl, item.backdropCardUrl, item.backdropHeroUrl].some(
        (url) => isCrossMediaCorruptedUrl(url, isGames ? 'games' : 'cinema')
      )
      const needsLandscapeBackdrop =
        !item.backdropHeroUrl ||
        !item.backdropCardUrl ||
        item.backdropHeroUrl === item.posterUrl ||
        item.backdropCardUrl === item.posterUrl ||
        (!isGames &&
          (isLikelyPortraitUrl(item.backdropHeroUrl) ||
            isLikelyPortraitUrl(item.backdropCardUrl)))
      const needsMetadata =
        !item.posterUrl ||
        !item.certification ||
        (isGames
          ? !item.overview ||
            item.overview === 'PC video game on Steam.' ||
            !item.releaseYear ||
            !item.genres?.length ||
            !item.platforms?.length
          : !item.runtimeDisplay || !item.originalLanguage)

      if (hasCorruptedArt) {
        corruptedFirst.push(item)
      } else if (
        (needsLandscapeBackdrop || needsMetadata) &&
        (item.isPinnedHero || item.isComfort || item.isFavorite || item.ratingTier === 'perfect')
      ) {
        visiblePriority.push(item)
      } else if (needsLandscapeBackdrop || needsMetadata) {
        restMissing.push(item)
      }
    }
    const missingMedia = [...corruptedFirst, ...visiblePriority, ...restMissing]
    const missingBucket =
      missingMedia.length === 0
        ? activeBucketItems.filter(
            (item) =>
              !attemptedEnrichRef.current.has(`bucket:${item.id}`) &&
              item.source !== 'manual' &&
              !String(item.id || '').startsWith('manual:') &&
              !item.posterUrl
          )
        : []

    if (missingMedia.length === 0 && missingBucket.length === 0) return

    const enrichingBucket = missingMedia.length === 0
    const targetListType = enrichingBucket ? 'bucket_list' : 'archive'
    const sourceItems = enrichingBucket ? activeBucketItems : activeItems
    const poolToEnrich = enrichingBucket ? missingBucket : missingMedia

    enrichInFlightRef.current = true
    const enricher = isGames ? enrichGameMetadata : enrichTitleMetadata
    const targetSection = section
    const runUserId = userId
    const setter = enrichingBucket
      ? isGames
        ? setGamesBucketList
        : setBucketList
      : isGames
        ? setGamesArchive
        : setArchive
    const batch = poolToEnrich.slice(0, enrichingBucket ? 25 : 50)

    ;(async () => {
      try {
        const updates = await Promise.all(
          batch.map(async (item) => {
            const enriched = await enricher(item, settings)
            return { id: item.id, enriched }
          })
        )
        if (activeUserIdRef.current !== runUserId) return
        batch.forEach((item) =>
          attemptedEnrichRef.current.add(enrichingBucket ? `bucket:${item.id}` : item.id)
        )

        const updatesById = new Map(updates.map((u) => [u.id, u.enriched]))
        const toSync = []
        const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'

        for (const entry of sourceItems) {
          if (entry.source === 'manual' || String(entry.id || '').startsWith('manual:')) continue
          const match = updatesById.get(entry.id)
          if (
            match &&
            (match.posterUrl !== entry.posterUrl ||
              match.backdropCardUrl !== entry.backdropCardUrl ||
              match.backdropHeroUrl !== entry.backdropHeroUrl ||
              match.certification !== entry.certification ||
              match.runtimeDisplay !== entry.runtimeDisplay ||
              match.originalLanguage !== entry.originalLanguage ||
              match.overview !== entry.overview ||
              match.source !== entry.source ||
              (entry.genres?.length === 0 && match.genres?.length > 0))
          ) {
            toSync.push(normalizeItem({ ...entry, ...match }, defaultMediaType))
          }
        }

        if (toSync.length > 0) {
          const syncedById = new Map(toSync.map((c) => [c.id, c]))
          setter((current) => current.map((entry) => syncedById.get(entry.id) || entry))
          await upsertVaultBatch(targetSection, targetListType, runUserId, toSync).catch(() => {})
        }
      } finally {
        enrichInFlightRef.current = false
        if (activeUserIdRef.current === runUserId && poolToEnrich.length > batch.length) {
          setEnrichTick((n) => n + 1)
        }
      }
    })()
  }, [activeItems, activeBucketItems, isGames, section, settings, userId, hydratedUserId, enrichTick])

  const existingIds = useMemo(() => new Set(activeItems.map((item) => item.id)), [activeItems])
  const existingBucketIds = useMemo(
    () => new Set(activeBucketItems.map((item) => item.id)),
    [activeBucketItems]
  )

  const isGamePick = (item) =>
    item.isComfort ||
    item.isFavorite ||
    item.ratingTier === 'perfect' ||
    item.ratingTier === 'go_for_it'

  const tabFiltered = useMemo(() => {
    if (!isGames) {
      if (activeTab === 'movie') return activeItems.filter((item) => item.mediaType === 'movie')
      if (activeTab === 'tv') return activeItems.filter((item) => item.mediaType === 'tv')
      if (activeTab === 'suggestions') return activeItems.filter((item) => Boolean(item.isComfort))
    } else if (activeTab === 'suggestions') {
      return activeItems.filter(isGamePick)
    }
    return activeItems
  }, [activeItems, activeTab, isGames])

  const searchHaystackMap = useMemo(() => {
    const map = new Map()
    for (const item of tabFiltered) {
      map.set(
        item.id,
        [
          item.title,
          item.releaseYear,
          item.overview,
          item.memoryNote,
          getRatingTier(item.ratingTier).label,
          ...deriveItemCategories(item),
          ...(item.platforms || []),
          ...item.genres,
          ...item.cast,
          ...item.customTags,
        ]
          .join(' ')
          .toLowerCase()
      )
    }
    return map
  }, [tabFiltered])

  const searchFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return tabFiltered
    return tabFiltered.filter((item) => (searchHaystackMap.get(item.id) || '').includes(q))
  }, [tabFiltered, searchQuery, searchHaystackMap])

  const heroPool = tabFiltered.length > 0 ? tabFiltered : activeItems

  const featuredHero = useMemo(() => {
    if (heroPool.length === 0) return null
    if (heroOverrideId) {
      const found = heroPool.find((item) => item.id === heroOverrideId)
      if (found) return found
    }
    const pinned = heroPool.find((item) => item.isPinnedHero)
    if (pinned) return pinned
    return [...heroPool].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))[0]
  }, [heroPool, heroOverrideId])

  const availableSpotlightCategories = useMemo(() => {
    if (activeItems.length === 0) return []
    const groups = buildCategoryGroups(
      activeItems,
      isGames ? [] : settings.preferredLanguages,
      'added'
    )
    return groups.map((group) => group.name)
  }, [activeItems, isGames, settings.preferredLanguages])

  const landingRows = useMemo(() => {
    if (activeTab !== 'all' || activeItems.length === 0) return []

    const sortedAll = [...activeItems].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    const configuredShelves = normalizeLandingShelves(settings.landingShelves)
      .filter((shelf) => shelf.enabled)
      .slice(0, 3)

    const openCategories = (focus) => {
      setCategoriesInitialFocus(focus)
      setActiveTab('categories')
      window.scrollTo({ top: 0, behavior: 'auto' })
    }

    return configuredShelves.map((shelf) => {
      if (shelf.id === 'comfort') {
        const comfortItems = sortedAll.filter((item) => Boolean(item.isComfort))
        return {
          id: 'comfort',
          title: isGames ? 'Comfort & Replayables' : 'Comfort Space',
          items: comfortItems,
          maxItems: 15,
          alwaysShowViewMore: comfortItems.length > 0,
          emptyMessage:
            'No comfort picks yet — mark any title from its card menu or Detail view to pin it here.',
          onViewMore: () => openCategories({ quickFilter: 'comfort', allSort: 'recent' }),
        }
      }

      if (shelf.id === 'hall_of_fame') {
        const favorites = sortedAll.filter((item) => Boolean(item.isFavorite))
        const hofItems =
          shelf.mode === 'manual_favorites'
            ? favorites
            : [
                ...favorites,
                ...sortedAll.filter((item) => !item.isFavorite && item.ratingTier === 'perfect'),
              ]
        return {
          id: 'hall_of_fame',
          title: 'Hall of Fame',
          items: hofItems,
          maxItems: 15,
          alwaysShowViewMore: hofItems.length > 0,
          emptyMessage:
            shelf.mode === 'manual_favorites'
              ? 'No Hall of Fame picks yet — star any favorite title from its card menu or Detail view.'
              : 'No Hall of Fame titles yet — mark favorites or rate titles Perfect to feature them here.',
          onViewMore: () => openCategories({ quickFilter: 'hall_of_fame', allSort: 'recent' }),
        }
      }

      if (shelf.spotlightCategory && availableSpotlightCategories.includes(shelf.spotlightCategory)) {
        const categoryName = shelf.spotlightCategory
        const preferredLangs = isGames ? [] : settings.preferredLanguages
        const categoryItems = sortedAll.filter((item) =>
          deriveItemCategories(item, preferredLangs).includes(categoryName)
        )
        const focusType = isIndustryCategory(categoryName)
          ? 'industry'
          : isAnyStudioCategory(categoryName)
            ? 'studio'
            : isFranchiseCategory(categoryName)
              ? 'franchise'
              : 'genre'

        return {
          id: `spotlight-${categoryName}`,
          title: categoryName,
          items: categoryItems,
          maxItems: 15,
          alwaysShowViewMore: categoryItems.length > 0,
          emptyMessage: `No "${categoryName}" titles in your archive yet.`,
          onViewMore: () => openCategories({ type: focusType, name: categoryName }),
        }
      }

      return {
        id: 'recent',
        title: isGames ? 'Recently Played' : 'Recently Logged',
        items: sortedAll,
        maxItems: 15,
        alwaysShowViewMore: sortedAll.length > 0,
        onViewMore: () => openCategories({ quickFilter: 'all', allSort: 'recent' }),
      }
    })
  }, [
    activeItems,
    activeTab,
    availableSpotlightCategories,
    isGames,
    settings.landingShelves,
    settings.preferredLanguages,
  ])

  const handleOpenDetails = useCallback((item, editMode = false, targetSection = null) => {
    setDetailState({ id: item.id, editMode, section: targetSection })
  }, [])

  const handleOpenCardDetails = useCallback((item) => {
    setDetailState({ id: item.id, editMode: false, section: null })
  }, [])

  const handleOpenCardNote = useCallback((item) => {
    setDetailState({ id: item.id, editMode: true, section: null })
  }, [])

  const handleLongPressCard = useCallback((item) => {
    setTouchSheetItemId(item.id)
  }, [])

  const resolveVaultEntry = useCallback(
    (id) => {
      if (!id) return null
      const archiveMatch = archive.find((entry) => entry.id === id)
      if (archiveMatch) {
        return {
          item: archiveMatch,
          targetSection: 'cinema',
          listType: 'archive',
          setter: setArchive,
          defaultMediaType: 'movie',
        }
      }
      const gamesMatch = gamesArchive.find((entry) => entry.id === id)
      if (gamesMatch) {
        return {
          item: gamesMatch,
          targetSection: 'games',
          listType: 'archive',
          setter: setGamesArchive,
          defaultMediaType: 'game',
        }
      }
      const bucketMatch = bucketList.find((entry) => entry.id === id)
      if (bucketMatch) {
        return {
          item: bucketMatch,
          targetSection: 'cinema',
          listType: 'bucket_list',
          setter: setBucketList,
          defaultMediaType: 'movie',
        }
      }
      const gamesBucketMatch = gamesBucketList.find((entry) => entry.id === id)
      if (gamesBucketMatch) {
        return {
          item: gamesBucketMatch,
          targetSection: 'games',
          listType: 'bucket_list',
          setter: setGamesBucketList,
          defaultMediaType: 'game',
        }
      }
      return null
    },
    [archive, gamesArchive, bucketList, gamesBucketList]
  )

  const activeDetailMeta = useMemo(() => {
    if (!detailState?.id) return null
    return resolveVaultEntry(detailState.id)
  }, [detailState, resolveVaultEntry])
  const activeDetailItem = activeDetailMeta?.item || null

  const activeTouchSheetItem = useMemo(() => {
    if (!touchSheetItemId) return null
    return activeItems.find((item) => item.id === touchSheetItemId) || null
  }, [activeItems, touchSheetItemId])

  const handleSaveTitle = (newItem) => {
    if (!userId) return
    const defaultMediaType = isGames ? 'game' : 'movie'
    const normalized = normalizeItem(newItem, defaultMediaType)
    setActiveItems((prev) => {
      const next = applyUpsertToList(prev, normalized, defaultMediaType, true)
      if (!normalized.isPinnedHero) return next
      return next.map((entry) =>
        entry.id === normalized.id ? entry : { ...entry, isPinnedHero: false }
      )
    })
    if (normalized.isPinnedHero) setHeroOverrideId(normalized.id)

    const normTitle = normalized.title.trim().toLowerCase()
    const normYear = String(normalized.releaseYear || '').trim()
    const bucketMatches = activeBucketItems.filter(
      (entry) =>
        entry.id === normalized.id ||
        (entry.title.trim().toLowerCase() === normTitle &&
          entry.mediaType === normalized.mediaType &&
          (!normYear || !entry.releaseYear || String(entry.releaseYear).trim() === normYear))
    )
    if (bucketMatches.length > 0) {
      const matchIds = new Set(bucketMatches.map((entry) => entry.id))
      setActiveBucketItems((prev) => prev.filter((entry) => !matchIds.has(entry.id)))
      for (const matchedEntry of bucketMatches) {
        deleteVaultItem(section, 'bucket_list', userId, matchedEntry.id).catch(() => {})
      }
    }

    showToast(`Saved "${normalized.title}" to your ${isGames ? 'games archive' : 'archive'}.`)

    upsertVaultItem(section, 'archive', userId, normalized)
      .then(() => {
        if (normalized.isPinnedHero) {
          return pinVaultHero(section, normalized.id)
        }
        return undefined
      })
      .catch(() => {
        showToast('Cloud sync failed for that entry.')
      })
  }

  const handleUpdateTitle = (id, patch) => {
    if (!userId) return
    const resolved = resolveVaultEntry(id)
    if (!resolved) return
    const { item: target, targetSection, listType, setter, defaultMediaType } = resolved
    const updated = normalizeItem(
      {
        ...target,
        ...patch,
        isPinnedHero: listType === 'archive' ? (patch.isPinnedHero ?? target.isPinnedHero) : false,
      },
      defaultMediaType
    )
    setter((prev) => applyUpsertToList(prev, updated, defaultMediaType, listType === 'archive'))

    const patchKeys = Object.keys(patch)
    if (patchKeys.length === 1 && 'memoryNote' in patch) {
      showToast(updated.memoryNote ? 'Note saved.' : 'Note cleared.')
    } else if (patchKeys.length === 1 && 'isComfort' in patch) {
      showToast(
        updated.isComfort
          ? `Added "${updated.title}" to ${targetSection === 'games' ? 'Comfort & Replayables' : 'Comfort Space'}.`
          : `Removed "${updated.title}" from ${targetSection === 'games' ? 'Comfort & Replayables' : 'Comfort Space'}.`
      )
    } else if (patchKeys.length === 1 && 'isFavorite' in patch) {
      showToast(
        updated.isFavorite
          ? `Featured "${updated.title}" in Hall of Fame.`
          : `Removed "${updated.title}" from Hall of Fame.`
      )
    } else {
      showToast('Entry updated.')
    }

    upsertVaultItem(targetSection, listType, userId, updated).catch(() => {
      showToast('Could not sync entry update.')
    })
  }

  const handleRemoveTitle = (id) => {
    if (!userId) return
    const resolved = resolveVaultEntry(id)
    if (!resolved) return
    const { item: target, targetSection, listType, setter } = resolved
    setter((prev) => prev.filter((entry) => entry.id !== id))
    setDetailState(null)
    if (heroOverrideId === id) setHeroOverrideId(null)
    if (target) {
      showToast(
        listType === 'bucket_list'
          ? `Removed "${target.title}" from Bucket List.`
          : `Deleted "${target.title}".`
      )
    }

    deleteVaultItem(targetSection, listType, userId, id).catch(() => {
      showToast('Could not delete entry from cloud.')
    })

    if (listType === 'archive') {
      const affected = playlists.filter(
        (pl) => pl.section === targetSection && pl.itemIds.includes(id)
      )
      if (affected.length > 0) {
        setPlaylists((prev) =>
          prev.map((pl) =>
            pl.section === targetSection && pl.itemIds.includes(id)
              ? { ...pl, itemIds: pl.itemIds.filter((entryId) => entryId !== id) }
              : pl
          )
        )
        affected.forEach((pl) => {
          updateUserPlaylist(userId, pl.id, {
            itemIds: pl.itemIds.filter((entryId) => entryId !== id),
          }).catch(() => {})
        })
      }
    }
  }

  const handleCreatePlaylist = async ({ section: targetSec, name, itemIds }) => {
    if (!userId) throw new Error('Sign in required.')
    const created = await createUserPlaylist(userId, {
      section: targetSec || section,
      name,
      itemIds,
    })
    setPlaylists((prev) => [created, ...prev])
    showToast(`Created playlist "${created.name}".`)
    return created
  }

  const handleUpdatePlaylist = async (playlistId, { name, itemIds }) => {
    if (!userId) throw new Error('Sign in required.')
    const updated = await updateUserPlaylist(userId, playlistId, { name, itemIds })
    setPlaylists((prev) => prev.map((pl) => (pl.id === updated.id ? updated : pl)))
    showToast(`Updated playlist "${updated.name}".`)
    return updated
  }

  const handleDeletePlaylist = async (playlistId) => {
    if (!userId) throw new Error('Sign in required.')
    const target = playlists.find((pl) => pl.id === playlistId)
    await deleteUserPlaylist(userId, playlistId)
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId))
    if (target) showToast(`Deleted playlist "${target.name}".`)
  }

  const handleTogglePlaylistItem = async (playlistId, itemId) => {
    if (!userId) return
    const target = playlists.find((pl) => pl.id === playlistId)
    if (!target) return
    const exists = target.itemIds.includes(itemId)
    const nextItemIds = exists
      ? target.itemIds.filter((entryId) => entryId !== itemId)
      : [...target.itemIds, itemId]
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? { ...pl, itemIds: nextItemIds } : pl))
    )
    try {
      const updated = await updateUserPlaylist(userId, playlistId, { itemIds: nextItemIds })
      setPlaylists((prev) => prev.map((pl) => (pl.id === updated.id ? updated : pl)))
      showToast(
        exists ? `Removed from "${target.name}".` : `Added to "${target.name}".`
      )
    } catch {
      setPlaylists((prev) => prev.map((pl) => (pl.id === playlistId ? target : pl)))
      showToast('Could not update playlist.')
    }
  }

  const handleCreateShareList = async ({ section: targetSec, title, items }) => {
    if (!userId) throw new Error('Sign in required to create a shared link.')
    return createSharedList(userId, {
      section: targetSec || section,
      title,
      items,
    })
  }

  const handleExitSharedList = useCallback(() => {
    setSharedListSlug('')
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (params.has('list')) {
        params.delete('list')
        const nextSearch = params.toString()
        replaceHistoryUrlPreservingState(
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
        )
      }
    }
  }, [])

  const handleSaveListItemToBucket = useCallback(
    (rawItem, targetSec) => {
      if (!userId) return
      const safeSection = targetSec === 'games' ? 'games' : 'cinema'
      const defaultMediaType = safeSection === 'games' ? 'game' : 'movie'
      const setter = safeSection === 'games' ? setGamesBucketList : setBucketList
      const targetArchive = safeSection === 'games' ? gamesArchiveRef.current : archiveRef.current
      const targetBucket = safeSection === 'games' ? gamesBucketList : bucketList
      const candTitle = String(rawItem.title || '').trim().toLowerCase()
      const candYear = String(rawItem.releaseYear || '').trim()
      const isDuplicate = (entry) => {
        if (
          rawItem.externalId &&
          entry.externalId &&
          rawItem.source &&
          entry.source === rawItem.source &&
          String(entry.externalId) === String(rawItem.externalId)
        ) {
          return true
        }
        const existTitle = String(entry.title || '').trim().toLowerCase()
        if (!candTitle || candTitle !== existTitle) return false
        if (rawItem.mediaType && entry.mediaType && rawItem.mediaType !== entry.mediaType) {
          return false
        }
        const existYear = String(entry.releaseYear || '').trim()
        if (candYear && existYear && candYear !== existYear) return false
        return true
      }

      if (targetArchive.some(isDuplicate)) {
        showToast(`"${rawItem.title}" is already in your Archive.`)
        return
      }
      if (targetBucket.some(isDuplicate)) {
        showToast(`"${rawItem.title}" is already in your Bucket List.`)
        return
      }

      const entry = normalizeItem(
        {
          title: rawItem.title,
          releaseYear: rawItem.releaseYear || '',
          mediaType: rawItem.mediaType || defaultMediaType,
          posterUrl: rawItem.posterUrl || null,
          backdropCardUrl: rawItem.backdropCardUrl || rawItem.posterUrl || null,
          backdropHeroUrl: rawItem.backdropCardUrl || rawItem.posterUrl || null,
          ratingTier: rawItem.ratingTier || 'go_for_it',
          externalId: rawItem.externalId || '',
          source: rawItem.source || 'shared',
          platforms: Array.isArray(rawItem.platforms) ? rawItem.platforms : [],
          id: `shared-list-${defaultMediaType}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          isPinnedHero: false,
          memoryNote: '',
          dateWatched: '',
          addedAt: Date.now(),
        },
        defaultMediaType
      )

      setter((prev) => applyUpsertToList(prev, entry, defaultMediaType, false))
      showToast(`Added "${entry.title}" to your Bucket List.`)

      upsertVaultItem(safeSection, 'bucket_list', userId, entry).catch(() => {
        showToast('Could not sync Bucket List item.')
      })
    },
    [userId, bucketList, gamesBucketList, showToast]
  )

  const handleRefreshMetadata = async (item) => {
    if (!userId || !item || item.source === 'manual') return
    const resolved = resolveVaultEntry(item.id)
    const targetSection = resolved?.targetSection || (item.mediaType === 'game' ? 'games' : 'cinema')
    const listType = resolved?.listType || 'archive'
    const defaultMediaType = resolved?.defaultMediaType || (targetSection === 'games' ? 'game' : 'movie')
    const setter = resolved?.setter || (targetSection === 'games' ? setGamesArchive : setArchive)
    const enricher = targetSection === 'games' ? enrichGameMetadata : enrichTitleMetadata

    const refreshed = await enricher(item, settings, { force: true })
    const normalized = normalizeItem(
      { ...refreshed, isPinnedHero: listType === 'archive' ? refreshed.isPinnedHero : false },
      defaultMediaType
    )
    setter((prev) => applyUpsertToList(prev, normalized, defaultMediaType, listType === 'archive'))
    showToast(`Refreshed artwork & metadata for "${normalized.title}".`)

    await upsertVaultItem(targetSection, listType, userId, normalized).catch(() => {
      showToast('Could not sync refreshed metadata.')
    })
  }

  const handlePinToHero = useCallback(
    (item) => {
      const currentUserId = activeUserIdRef.current
      if (!currentUserId) return
      const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
      const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
      const setter = targetSection === 'games' ? setGamesArchive : setArchive
      const nextPinned = !item.isPinnedHero

      setter((prev) =>
        prev.map((entry) => ({
          ...entry,
          isPinnedHero: nextPinned ? entry.id === item.id : false,
        }))
      )

      if (nextPinned) {
        if (targetSection === sectionRef.current) setHeroOverrideId(item.id)
        showToast(`Pinned "${item.title}" to Hero.`)
        pinVaultHero(targetSection, item.id).catch(() => {
          showToast('Could not sync pinned hero.')
        })
      } else {
        if (heroOverrideIdRef.current === item.id) setHeroOverrideId(null)
        showToast(`Unpinned "${item.title}" from Hero.`)
        const updated = normalizeItem({ ...item, isPinnedHero: false }, defaultMediaType)
        upsertVaultItem(targetSection, 'archive', currentUserId, updated).catch(() => {
          showToast('Could not unpin hero.')
        })
      }
    },
    [showToast]
  )

  const handleRapidBackfillSaveArchive = useCallback(
    (rawItem, ratingTier, targetSection) => {
      if (!userId) return null
      const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
      const setter = targetSection === 'games' ? setGamesArchive : setArchive
      const enricher = targetSection === 'games' ? enrichGameMetadata : enrichTitleMetadata

      const normalized = normalizeItem(
        {
          ...rawItem,
          id: rawItem.uid || rawItem.id || `rbf-${defaultMediaType}-${Date.now()}`,
          ratingTier,
          isPinnedHero: false,
          addedAt: Date.now(),
        },
        defaultMediaType
      )

      attemptedEnrichRef.current.add(normalized.id)
      setter((prev) => applyUpsertToList(prev, normalized, defaultMediaType, true))

      upsertVaultItem(targetSection, 'archive', userId, normalized).catch(() => {
        showToast('Cloud sync failed for that entry.')
      })

      enricher(normalized, settings)
        .then((enriched) => {
          if (!enriched || activeUserIdRef.current !== userId) return
          const merged = normalizeItem({ ...normalized, ...enriched }, defaultMediaType)
          const liveList = targetSection === 'games' ? gamesArchiveRef.current : archiveRef.current
          const liveEntry = liveList.find((entry) => entry.id === normalized.id)
          const syncedEntry = liveEntry
            ? normalizeItem(
                {
                  ...liveEntry,
                  ...merged,
                  ratingTier: liveEntry.ratingTier,
                  userRating: liveEntry.userRating,
                  memoryNote: liveEntry.memoryNote,
                  customTags: liveEntry.customTags,
                  dateWatched: liveEntry.dateWatched,
                  isComfort: liveEntry.isComfort,
                  isFavorite: liveEntry.isFavorite,
                  isPinnedHero: liveEntry.isPinnedHero,
                },
                defaultMediaType
              )
            : merged
          setter((prev) =>
            prev.map((entry) => (entry.id === normalized.id ? syncedEntry : entry))
          )
          upsertVaultItem(targetSection, 'archive', userId, syncedEntry).catch(() => {})
        })
        .catch(() => {})

      return normalized
    },
    [userId, settings, showToast]
  )

  const handleRapidBackfillSaveBucket = useCallback(
    (rawItem, targetSection) => {
      if (!userId) return null
      const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
      const setter = targetSection === 'games' ? setGamesBucketList : setBucketList
      const enricher = targetSection === 'games' ? enrichGameMetadata : enrichTitleMetadata

      const normalized = normalizeItem(
        {
          ...rawItem,
          id: rawItem.uid || rawItem.id || `rbf-bucket-${defaultMediaType}-${Date.now()}`,
          ratingTier: 'go_for_it',
          isPinnedHero: false,
          addedAt: Date.now(),
        },
        defaultMediaType
      )

      setter((prev) => applyUpsertToList(prev, normalized, defaultMediaType, false))

      upsertVaultItem(targetSection, 'bucket_list', userId, normalized).catch(() => {
        showToast('Could not sync Bucket List item.')
      })

      enricher(normalized, settings)
        .then((enriched) => {
          if (!enriched || activeUserIdRef.current !== userId) return
          const merged = normalizeItem({ ...normalized, ...enriched, isPinnedHero: false }, defaultMediaType)
          setter((prev) =>
            prev.map((entry) => (entry.id === normalized.id ? { ...entry, ...merged } : entry))
          )
          upsertVaultItem(targetSection, 'bucket_list', userId, merged).catch(() => {})
        })
        .catch(() => {})

      return normalized
    },
    [userId, settings, showToast]
  )

  const handleToggleFavorite = useCallback(
    (item) => {
      const currentUserId = activeUserIdRef.current
      if (!currentUserId) return
      const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
      const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
      const setter = targetSection === 'games' ? setGamesArchive : setArchive
      const nextValue = !item.isFavorite
      const updated = normalizeItem({ ...item, isFavorite: nextValue }, defaultMediaType)
      setter((prev) => applyUpsertToList(prev, updated, defaultMediaType, false))
      showToast(
        nextValue
          ? `Featured "${item.title}" in Hall of Fame.`
          : `Removed "${item.title}" from Hall of Fame.`
      )

      upsertVaultItem(targetSection, 'archive', currentUserId, updated).catch(() => {
        showToast('Could not sync Hall of Fame toggle.')
      })
    },
    [showToast]
  )

  const handleToggleComfort = useCallback(
    (item) => {
      const currentUserId = activeUserIdRef.current
      if (!currentUserId) return
      const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
      const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
      const setter = targetSection === 'games' ? setGamesArchive : setArchive
      const nextValue = !item.isComfort
      const updated = normalizeItem({ ...item, isComfort: nextValue }, defaultMediaType)
      setter((prev) => applyUpsertToList(prev, updated, defaultMediaType, false))
      showToast(
        nextValue
          ? `Added "${item.title}" to ${targetSection === 'games' ? 'Comfort & Replayables' : 'Comfort Space'}.`
          : `Removed "${item.title}" from ${targetSection === 'games' ? 'Comfort & Replayables' : 'Comfort Space'}.`
      )

      upsertVaultItem(targetSection, 'archive', currentUserId, updated).catch(() => {
        showToast('Could not sync comfort toggle.')
      })
    },
    [showToast]
  )

  const handleSaveBucketList = (newItem) => {
    if (!userId) return
    const defaultMediaType = isGames ? 'game' : 'movie'
    const normalized = normalizeItem({ ...newItem, isPinnedHero: false }, defaultMediaType)
    setActiveBucketItems((prev) => applyUpsertToList(prev, normalized, defaultMediaType, false))
    showToast(`Added "${normalized.title}" to Bucket List.`)

    upsertVaultItem(section, 'bucket_list', userId, normalized).catch(() => {
      showToast('Could not sync Bucket List item.')
    })
  }

  const handlePromoteBucketItem = (item) => {
    if (!userId) return
    const defaultMediaType = isGames ? 'game' : 'movie'
    const promoted = normalizeItem(
      {
        ...item,
        addedAt: Date.now(),
      },
      defaultMediaType
    )

    setActiveBucketItems((prev) => prev.filter((entry) => entry.id !== item.id))
    setActiveItems((prev) => applyUpsertToList(prev, promoted, defaultMediaType, true))
    setDetailState({ id: promoted.id, editMode: false })
    showToast(`Moved "${item.title}" to your archive.`)

    Promise.all([
      deleteVaultItem(section, 'bucket_list', userId, item.id),
      upsertVaultItem(section, 'archive', userId, promoted),
    ]).catch(() => {
      showToast('Could not sync promotion to cloud.')
    })
  }

  const handleRemoveBucketItem = (id) => {
    if (!userId) return
    const target = activeBucketItems.find((item) => item.id === id)
    setActiveBucketItems((prev) => prev.filter((entry) => entry.id !== id))
    if (target) showToast(`Removed "${target.title}" from Bucket List.`)

    deleteVaultItem(section, 'bucket_list', userId, id).catch(() => {
      showToast('Could not remove item from cloud.')
    })
  }

  const handleCycleHero = (direction) => {
    if (heroPool.length <= 1 || !featuredHero) return
    const currentIndex = heroPool.findIndex((entry) => entry.id === featuredHero.id)
    const nextIndex = (currentIndex + direction + heroPool.length) % heroPool.length
    setHeroOverrideId(heroPool[nextIndex].id)
  }

  const handleShuffleHero = () => {
    if (heroPool.length <= 1 || !featuredHero) return
    const candidates = heroPool.filter((entry) => entry.id !== featuredHero.id)
    const randomPick = candidates[Math.floor(Math.random() * candidates.length)]
    if (randomPick) setHeroOverrideId(randomPick.id)
  }

  const handleClearArchive = async () => {
    if (!userId) return
    await clearVault(section, 'archive', userId)
    setActiveItems([])
    setHeroOverrideId(null)
    setCategoriesInitialFocus(null)
    setActiveTab('all')
    enrichInFlightRef.current = false

    const affectedPlaylists = playlists.filter(
      (pl) => pl.section === section && pl.itemIds.length > 0
    )
    if (affectedPlaylists.length > 0) {
      setPlaylists((prev) =>
        prev.map((pl) => (pl.section === section ? { ...pl, itemIds: [] } : pl))
      )
      await Promise.all(
        affectedPlaylists.map((pl) =>
          updateUserPlaylist(userId, pl.id, { itemIds: [] }).catch(() => {})
        )
      )
    }

    showToast(isGames ? 'Games archive cleared.' : 'Cinema archive cleared.')
  }

  const handleSaveSettings = async (nextSettings) => {
    if (!userId) return
    const saved = await saveUserSettings(userId, nextSettings)
    setSettings(saved)
  }

  const handleToggleBucketHidden = (nextHidden) => {
    if (!userId) return
    const nextSettings = { ...settings, bucketListHidden: nextHidden }
    setSettings(nextSettings)
    saveUserSettings(userId, nextSettings).catch(() => {
      showToast('Could not sync Bucket List preference.')
    })
  }

  const handleExportBackup = () => {
    const payload = exportFullBackupPayload({
      items: archive,
      games: gamesArchive,
      bucketList,
      gamesBucketList,
    })
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `deepcut-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleImportBackup = async (rawJson) => {
    if (!userId) throw new Error('You must be signed in to import to cloud.')
    const parsed = parseBackupPayload(rawJson)

    const [savedCinema, savedGames, savedBucket, savedGamesBucket] = await Promise.all([
      parsed.cinema
        ? upsertVaultBatch('cinema', 'archive', userId, parsed.cinema)
        : Promise.resolve([]),
      parsed.games
        ? upsertVaultBatch('games', 'archive', userId, parsed.games)
        : Promise.resolve([]),
      parsed.bucketList
        ? upsertVaultBatch('cinema', 'bucket_list', userId, parsed.bucketList)
        : Promise.resolve([]),
      parsed.gamesBucketList
        ? upsertVaultBatch('games', 'bucket_list', userId, parsed.gamesBucketList)
        : Promise.resolve([]),
    ])

    if (savedCinema.length) setArchive((prev) => applyBatchToList(prev, savedCinema, 'movie', true))
    if (savedGames.length)
      setGamesArchive((prev) => applyBatchToList(prev, savedGames, 'game', true))
    if (savedBucket.length)
      setBucketList((prev) => applyBatchToList(prev, savedBucket, 'movie', false))
    if (savedGamesBucket.length)
      setGamesBucketList((prev) => applyBatchToList(prev, savedGamesBucket, 'game', false))

    setHeroOverrideId(null)
    return {
      cinema: savedCinema.length,
      games: savedGames.length,
      bucketList: savedBucket.length + savedGamesBucket.length,
    }
  }

  const handleMigrateLegacyBackup = async () => {
    if (!userId) throw new Error('You must be signed in to migrate data.')
    const legacy = readLegacyLocalBackup()
    if (!legacy.hasData) {
      return { cinema: 0, games: 0, bucketList: 0 }
    }

    const [savedCinema, savedGames, savedBucket, savedGamesBucket] = await Promise.all([
      legacy.archive.length
        ? upsertVaultBatch('cinema', 'archive', userId, legacy.archive)
        : Promise.resolve([]),
      legacy.gamesArchive.length
        ? upsertVaultBatch('games', 'archive', userId, legacy.gamesArchive)
        : Promise.resolve([]),
      legacy.bucketList.length
        ? upsertVaultBatch('cinema', 'bucket_list', userId, legacy.bucketList)
        : Promise.resolve([]),
      legacy.gamesBucketList.length
        ? upsertVaultBatch('games', 'bucket_list', userId, legacy.gamesBucketList)
        : Promise.resolve([]),
    ])

    if (savedCinema.length) setArchive((prev) => applyBatchToList(prev, savedCinema, 'movie', true))
    if (savedGames.length)
      setGamesArchive((prev) => applyBatchToList(prev, savedGames, 'game', true))
    if (savedBucket.length)
      setBucketList((prev) => applyBatchToList(prev, savedBucket, 'movie', false))
    if (savedGamesBucket.length)
      setGamesBucketList((prev) => applyBatchToList(prev, savedGamesBucket, 'game', false))

    if (legacy.settings) {
      const mergedSettings = {
        ...settings,
        tmdbApiKey: settings.tmdbApiKey || legacy.settings.tmdbApiKey || '',
        omdbApiKey: settings.omdbApiKey || legacy.settings.omdbApiKey || '',
        rawgApiKey: settings.rawgApiKey || legacy.settings.rawgApiKey || '',
        providerMode:
          settings.providerMode !== 'auto'
            ? settings.providerMode
            : legacy.settings.providerMode || 'auto',
        bucketListHidden: settings.bucketListHidden || Boolean(legacy.settings.bucketListHidden),
      }
      const savedSettings = await saveUserSettings(userId, mergedSettings)
      setSettings(savedSettings)
    }

    return {
      cinema: savedCinema.length,
      games: savedGames.length,
      bucketList: savedBucket.length + savedGamesBucket.length,
    }
  }

  const handleExecuteMigration = async ({
    parsed,
    partitioned,
    duplicateMode,
    selectedPlaylistIds,
    onProgress,
  }) => {
    if (!userId) throw new Error('You must be signed in to migrate your vault.')
    const res = await executeVaultMigration({
      userId,
      parsed,
      partitioned,
      existingItems: {
        archive,
        gamesArchive,
        bucketList,
        gamesBucketList,
      },
      duplicateMode,
      selectedPlaylistIds,
      onProgress,
    })

    if (res.savedCinema.length) {
      setArchive((prev) => applyBatchToList(prev, res.savedCinema, 'movie', false))
    }
    if (res.savedGames.length) {
      setGamesArchive((prev) => applyBatchToList(prev, res.savedGames, 'game', false))
    }
    if (res.savedCinemaBucket.length) {
      setBucketList((prev) => applyBatchToList(prev, res.savedCinemaBucket, 'movie', false))
    }
    if (res.savedGamesBucket.length) {
      setGamesBucketList((prev) => applyBatchToList(prev, res.savedGamesBucket, 'game', false))
    }
    if (res.createdPlaylists.length) {
      setPlaylists((prev) => [...res.createdPlaylists, ...prev])
    }
    setHeroOverrideId(null)
    setEnrichTick((n) => n + 1)
    return res
  }

  const handleSignOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  const handleShareItem = (item) => {
    setShareSheetItem(item)
  }

  const handleDismissShared = useCallback(() => {
    setSharedItem(null)
    setSharedSaved(false)
    setHideSharedForAuth(false)
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(PENDING_SHARE_STORAGE_KEY)
      } catch {}
      const params = new URLSearchParams(window.location.search)
      if (params.has('share') || window.location.pathname === '/s') {
        params.delete('share')
        const nextSearch = params.toString()
        const nextPath = window.location.pathname === '/s' ? '/' : window.location.pathname
        replaceHistoryUrlPreservingState(`${nextPath}${nextSearch ? `?${nextSearch}` : ''}`)
      }
    }
  }, [])

  const handleSignInToSave = useCallback(() => {
    if (typeof window !== 'undefined') {
      const token = new URLSearchParams(window.location.search).get('share')
      if (token) {
        try {
          window.sessionStorage.setItem(PENDING_SHARE_STORAGE_KEY, token)
        } catch {}
      }
    }
    setHideSharedForAuth(true)
  }, [])

  const isSharedAlreadyInArchive = useMemo(() => {
    if (!sharedItem) return false
    const targetArchive = sharedItem.mediaType === 'game' ? gamesArchive : archive
    const normTitle = sharedItem.title.trim().toLowerCase()
    const normYear = String(sharedItem.releaseYear || '').trim()
    return targetArchive.some(
      (entry) =>
        entry.title.trim().toLowerCase() === normTitle &&
        entry.mediaType === sharedItem.mediaType &&
        (!normYear || !entry.releaseYear || entry.releaseYear === normYear)
    )
  }, [sharedItem, archive, gamesArchive])

  const isSharedAlreadyInBucket = useMemo(() => {
    if (!sharedItem) return false
    if (sharedSaved) return true
    const targetBucket = sharedItem.mediaType === 'game' ? gamesBucketList : bucketList
    const normTitle = sharedItem.title.trim().toLowerCase()
    const normYear = String(sharedItem.releaseYear || '').trim()
    return targetBucket.some(
      (entry) =>
        entry.title.trim().toLowerCase() === normTitle &&
        entry.mediaType === sharedItem.mediaType &&
        (!normYear || !entry.releaseYear || entry.releaseYear === normYear)
    )
  }, [sharedItem, sharedSaved, bucketList, gamesBucketList])

  const handleSaveSharedToBucket = (item) => {
    if (!userId || isSharedAlreadyInBucket || isSharedAlreadyInArchive) return
    const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
    const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
    const setter = targetSection === 'games' ? setGamesBucketList : setBucketList
    const entry = normalizeItem(
      {
        ...item,
        id: `shared-${defaultMediaType}-${Date.now()}`,
        isPinnedHero: false,
        dateWatched: '',
        addedAt: Date.now(),
      },
      defaultMediaType
    )

    setter((prev) => applyUpsertToList(prev, entry, defaultMediaType, false))
    setSharedSaved(true)
    showToast(`Added "${entry.title}" to your Bucket List.`)

    upsertVaultItem(targetSection, 'bucket_list', userId, entry).catch(() => {
      showToast('Could not sync Bucket List item.')
    })

    window.setTimeout(() => {
      handleDismissShared()
    }, 650)
  }

  const handleCloseRapidBackfill = useCallback(() => {
    if (isRapidBackfillKickstart && userId) {
      markRapidBackfillKickstartSeen(userId)
    }
    setIsRapidBackfillOpen(false)
    setIsRapidBackfillKickstart(false)
  }, [isRapidBackfillKickstart, userId])

  const isAuthenticatedReady = Boolean(authSession && hydratedUserId === userId)

  useBackHandler(
    isAuthenticatedReady && !sharedListSlug && activeTab !== 'all',
    () => {
      setActiveTab('all')
      setCategoriesInitialFocus(null)
      setHeroOverrideId(null)
    },
    10
  )
  useBackHandler(isAuthenticatedReady && Boolean(addState), () => setAddState(null), 30)
  useBackHandler(isAuthenticatedReady && settingsOpen, () => setSettingsOpen(false), 30)
  useBackHandler(isAuthenticatedReady && migrationOpen, () => setMigrationOpen(false), 30)
  useBackHandler(isAuthenticatedReady && isRapidBackfillOpen, handleCloseRapidBackfill, 30)
  useBackHandler(
    isAuthenticatedReady && Boolean(activeTouchSheetItem),
    () => setTouchSheetItemId(null),
    40
  )
  useBackHandler(
    isAuthenticatedReady && Boolean(activeDetailItem),
    () => setDetailState(null),
    40
  )
  useBackHandler(isAuthenticatedReady && onboardingOpen, () => setOnboardingOpen(false), 50)
  useBackHandler(isAuthenticatedReady && Boolean(shareSheetItem), () => setShareSheetItem(null), 60)
  useBackHandler(
    Boolean(sharedItem && (Boolean(authSession) || !hideSharedForAuth)),
    handleDismissShared,
    70
  )
  useBackHandler(Boolean(sharedListSlug), handleExitSharedList, 80)

  if (sharedListSlug) {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={<DeepCutLoader fullscreen size={56} label="DEEPCUT" />}>
          <SharedListView
            key={sharedListSlug}
            slug={sharedListSlug}
            isAuthenticated={Boolean(user)}
            vaultReady={Boolean(!user || hydratedUserId === userId)}
            archive={archive}
            gamesArchive={gamesArchive}
            bucketList={bucketList}
            gamesBucketList={gamesBucketList}
            onSaveToBucket={handleSaveListItemToBucket}
            onExitList={handleExitSharedList}
          />
        </Suspense>
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] left-4 z-50 border border-[#FF2A2A] bg-[#000000] px-4 py-2.5 text-center text-xs font-medium text-white sm:left-auto sm:text-left lg:right-5 lg:bottom-5 lg:text-sm"
            >
              {toast}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionConfig>
    )
  }

  if (authSession === undefined) {
    return <DeepCutLoader fullscreen size={56} label="DEEPCUT" />
  }

  if (!authSession) {
    return (
      <MotionConfig reducedMotion="user">
        <Suspense fallback={<DeepCutLoader fullscreen size={56} label="DEEPCUT" />}>
          <AuthScreen />
        </Suspense>
        <Suspense fallback={null}>
          <AnimatePresence>
            {sharedItem && !hideSharedForAuth && (
              <SharedRecommendationModal
                item={sharedItem}
                isAuthenticated={false}
                onSaveToBucket={() => {}}
                onSignInToSave={handleSignInToSave}
                onDismiss={handleDismissShared}
              />
            )}
          </AnimatePresence>
        </Suspense>
      </MotionConfig>
    )
  }

  if (hydratedUserId !== userId) {
    return <DeepCutLoader fullscreen size={56} label="LOADING VAULT" />
  }

  const isFiltering = searchQuery.trim().length > 0

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#000000] text-white">
      <Navbar
        section={section}
        onSectionChange={handleSectionChange}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setCategoriesInitialFocus(null)
          setHeroOverrideId(null)
        }}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q)
          setSearchVisibleCount(36)
        }}
        onOpenAdd={() => setAddState({ bucket: false })}
        onOpenSettings={() => setSettingsOpen(true)}
        archiveCount={activeItems.length}
      />

      {activeItems.length === 0 ? (
        <div className="pb-[calc(env(safe-area-inset-bottom)+6.5rem)] lg:pb-20">
          <EmptyState
            section={section}
            onAddFirst={() => setAddState({ bucket: false })}
            onOpenMigration={() => setMigrationOpen(true)}
          />
          <BucketListSection
            items={activeBucketItems}
            section={section}
            isHidden={settings.bucketListHidden}
            onToggleHidden={handleToggleBucketHidden}
            onAddBucket={() => setAddState({ bucket: true })}
            onPromoteItem={handlePromoteBucketItem}
            onRemoveItem={handleRemoveBucketItem}
          />
        </div>
      ) : (
        <main className="pb-[calc(env(safe-area-inset-bottom)+6.5rem)] lg:pb-24">
          {!isFiltering && activeTab === 'all' && featuredHero && (
            <HeroBillboard
              item={featuredHero}
              totalFeatured={heroPool.length}
              onOpenDetails={handleOpenCardDetails}
              onEditNote={handleOpenCardNote}
              onCycleHero={handleCycleHero}
              onShuffleHero={handleShuffleHero}
            />
          )}

          {isFiltering ? (
            <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+5rem)] sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+6.5rem)] lg:px-12">
              <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                  Matches for “{searchQuery}”
                </h2>
                <span className="text-xs text-[#666666]">
                  {searchFiltered.length} {searchFiltered.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              {searchFiltered.length === 0 ? (
                <div className="flex flex-col items-center justify-center border border-[#1A1A1A] bg-[#000000] py-16 text-center">
                  <SearchX className="mb-3 h-10 w-10 text-[#666666]" />
                  <p className="text-base font-semibold text-white">No matching entries found</p>
                  <p className="mt-1 text-xs text-[#888888]">
                    Try another title, verdict, platform, or clear the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-4 border border-[#2A2A2A] bg-[#000000] px-4 py-2 text-xs font-semibold text-white transition-colors duration-200 hover:border-[#FF2A2A]"
                  >
                    Clear Filter
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                    {searchFiltered.slice(0, searchVisibleCount).map((item) => (
                      <ArchiveCard
                        key={item.id}
                        item={item}
                        gridMode
                        onOpenDetails={handleOpenCardDetails}
                        onEditNote={handleOpenCardNote}
                        onPinToHero={handlePinToHero}
                        onToggleFavorite={handleToggleFavorite}
                        onToggleComfort={handleToggleComfort}
                        onLongPress={handleLongPressCard}
                      />
                    ))}
                  </div>
                  {searchVisibleCount < searchFiltered.length && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setSearchVisibleCount((prev) => prev + 36)}
                        className="border border-[#242424] bg-[#000000] px-5 py-2.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                      >
                        Load More ({searchFiltered.length - searchVisibleCount} remaining)
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          ) : activeTab === 'categories' ? (
            <Suspense
              fallback={
                <div className="flex min-h-[60dvh] items-center justify-center pt-20">
                  <DeepCutLoader size={44} label="LOADING CATEGORIES" />
                </div>
              }
            >
              <CategoriesView
                key={`${section}-${categoriesInitialFocus?.quickFilter || 'none'}-${categoriesInitialFocus?.type || 'all'}-${categoriesInitialFocus?.name || 'none'}`}
                section={section}
                items={activeItems}
                preferredLanguages={settings.preferredLanguages}
                hallOfFameMode={
                  normalizeLandingShelves(settings.landingShelves).find(
                    (s) => s.id === 'hall_of_fame'
                  )?.mode || 'favorites_or_perfect'
                }
                initialFocus={categoriesInitialFocus}
                playlists={playlists}
                onCreatePlaylist={handleCreatePlaylist}
                onUpdatePlaylist={handleUpdatePlaylist}
                onDeletePlaylist={handleDeletePlaylist}
                onCreateShareList={handleCreateShareList}
                onToast={showToast}
                onOpenDetails={handleOpenCardDetails}
                onEditNote={handleOpenCardNote}
                onPinToHero={handlePinToHero}
                onToggleFavorite={handleToggleFavorite}
                onToggleComfort={handleToggleComfort}
                onLongPress={handleLongPressCard}
                onOpenAdd={() => setAddState({ bucket: false })}
              />
            </Suspense>
          ) : activeTab === 'movie' ||
            activeTab === 'tv' ||
            activeTab === 'suggestions' ? (
            tabFiltered.length === 0 ? (
              <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+6rem)] text-center sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+7rem)] lg:px-12">
                <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
                  <p className="font-display text-lg font-bold text-white">
                    {!isGames && activeTab === 'suggestions'
                      ? 'No comfort titles yet'
                      : 'No entries in this view yet'}
                  </p>
                  <p className="mt-2 text-xs text-[#888888]">
                    {!isGames && activeTab === 'suggestions'
                      ? 'Mark any movie or show for Comfort Space from its card or Detail view to feature it here.'
                      : 'Switch back or add an entry to populate this view.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('all')}
                    className="mt-5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                  >
                    View All
                  </button>
                </div>
              </section>
            ) : (
              <Suspense
                fallback={
                  <div className="flex min-h-[60dvh] items-center justify-center pt-20">
                    <DeepCutLoader size={44} label="LOADING" />
                  </div>
                }
              >
                <ArchiveSpaceView
                  key={`${section}-${activeTab}`}
                  section={section}
                  title={
                    activeTab === 'movie'
                      ? 'My Movies'
                      : activeTab === 'tv'
                        ? 'My TV Shows'
                        : isGames
                          ? 'Recommended Games'
                          : 'Comfort Space'
                  }
                  subtitle={
                    activeTab === 'suggestions' && !isGames
                      ? 'Your comfort movies and shows for instant rewatches'
                      : undefined
                  }
                  items={tabFiltered}
                  onOpenDetails={handleOpenCardDetails}
                  onEditNote={handleOpenCardNote}
                  onPinToHero={handlePinToHero}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleComfort={handleToggleComfort}
                  onLongPress={handleLongPressCard}
                  onOpenAdd={() => setAddState({ bucket: false })}
                />
              </Suspense>
            )
          ) : (
            <motion.div
              key={`${section}-${activeTab}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: EASE }}
              className="mt-8 space-y-10 sm:mt-10 sm:space-y-12"
            >
              {landingRows.map((row) => (
                <CarouselRow
                  key={row.id}
                  title={row.title}
                  items={row.items}
                  maxItems={row.maxItems}
                  alwaysShowViewMore={row.alwaysShowViewMore}
                  emptyMessage={row.emptyMessage}
                  onViewMore={row.onViewMore}
                  onOpenDetails={handleOpenCardDetails}
                  onEditNote={handleOpenCardNote}
                  onPinToHero={handlePinToHero}
                  onToggleFavorite={handleToggleFavorite}
                  onToggleComfort={handleToggleComfort}
                  onLongPress={handleLongPressCard}
                />
              ))}

              <BucketListSection
                items={activeBucketItems}
                section={section}
                isHidden={settings.bucketListHidden}
                onToggleHidden={handleToggleBucketHidden}
                onAddBucket={() => setAddState({ bucket: true })}
                onPromoteItem={handlePromoteBucketItem}
                onRemoveItem={handleRemoveBucketItem}
              />

              <section className="mx-auto max-w-[1680px] px-4 sm:px-8 lg:px-12">
                <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1A1A1A] bg-[#000000] px-4 py-3.5 sm:px-5">
                  <span className="font-mono text-[11px] font-semibold tracking-wider text-[#888888] uppercase">
                    FULL ARCHIVE · {activeItems.length}{' '}
                    {activeItems.length === 1 ? 'TITLE' : 'TITLES'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCategoriesInitialFocus({ quickFilter: 'all', allSort: 'recent' })
                      setActiveTab('categories')
                      window.scrollTo({ top: 0, behavior: 'auto' })
                    }}
                    className="inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
                  >
                    <span>Browse All</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </section>
            </motion.div>
          )}
        </main>
      )}

      <MobileBottomNav
        section={section}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setCategoriesInitialFocus(null)
          setHeroOverrideId(null)
        }}
        onOpenAdd={() => setAddState({ bucket: false })}
        archiveCount={activeItems.length}
      />

      <Suspense fallback={null}>
        <AnimatePresence>
          {activeTouchSheetItem && (
            <TouchActionSheet
              item={activeTouchSheetItem}
              onClose={() => setTouchSheetItemId(null)}
              onOpenDetails={handleOpenCardDetails}
              onEditNote={handleOpenCardNote}
              onPinToHero={handlePinToHero}
              onToggleFavorite={handleToggleFavorite}
              onToggleComfort={handleToggleComfort}
              onShare={handleShareItem}
              onChangeVerdict={(item, nextTier) =>
                handleUpdateTitle(item.id, { ratingTier: nextTier })
              }
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {activeDetailItem && (
            <DetailModal
              key={`${activeDetailItem.id}-${detailState?.editMode ? 'edit' : 'view'}`}
              item={activeDetailItem}
              listType={activeDetailMeta?.listType || 'archive'}
              initialEditMode={detailState?.editMode}
              playlists={playlists.filter(
                (pl) => pl.section === (activeDetailMeta?.targetSection || section)
              )}
              onTogglePlaylistItem={handleTogglePlaylistItem}
              onClose={() => setDetailState(null)}
              onUpdate={handleUpdateTitle}
              onRemove={handleRemoveTitle}
              onPinToHero={handlePinToHero}
              onShare={handleShareItem}
              onRefreshMetadata={handleRefreshMetadata}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {shareSheetItem && (
            <ShareModal
              item={shareSheetItem}
              onClose={() => setShareSheetItem(null)}
              onToast={showToast}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {addState && (
            <AddTitleModal
              key={`${section}-${addState.bucket ? 'bucket' : 'archive'}`}
              section={section}
              initialBucketMode={addState.bucket}
              settings={settings}
              existingIds={existingIds}
              existingBucketIds={existingBucketIds}
              onClose={() => setAddState(null)}
              onSaveTitle={handleSaveTitle}
              onSaveBucketList={handleSaveBucketList}
              onOpenSettings={() => {
                setAddState(null)
                setSettingsOpen(true)
              }}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {settingsOpen && (
            <SettingsModal
              section={section}
              user={user}
              settings={settings}
              archiveCount={archive.length}
              gamesCount={gamesArchive.length}
              bucketCount={bucketList.length + gamesBucketList.length}
              availableSpotlightCategories={availableSpotlightCategories}
              onSaveSettings={handleSaveSettings}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onMigrateLegacyBackup={handleMigrateLegacyBackup}
              onClearArchive={handleClearArchive}
              onRestartOnboarding={() => {
                setActiveTab('all')
                setSearchQuery('')
                setOnboardingOpen(true)
              }}
              onLaunchRapidBackfill={() => {
                setIsRapidBackfillKickstart(false)
                setIsRapidBackfillOpen(true)
              }}
              onOpenMigration={() => setMigrationOpen(true)}
              onSignOut={handleSignOut}
              onClose={() => setSettingsOpen(false)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {migrationOpen && (
            <MigrationModal
              userId={userId}
              archive={archive}
              gamesArchive={gamesArchive}
              bucketList={bucketList}
              gamesBucketList={gamesBucketList}
              onExecuteMigration={handleExecuteMigration}
              onClose={() => setMigrationOpen(false)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <Suspense fallback={null}>
        <AnimatePresence>
          {isRapidBackfillOpen && (
            <RapidBackfillModal
              initialSection={section}
              isFirstTimeKickstart={isRapidBackfillKickstart}
              settings={settings}
              archive={archive}
              gamesArchive={gamesArchive}
              bucketList={bucketList}
              gamesBucketList={gamesBucketList}
              isDetailOpen={Boolean(activeDetailItem)}
              onSaveSettings={handleSaveSettings}
              onQuickSaveArchive={handleRapidBackfillSaveArchive}
              onQuickSaveBucket={handleRapidBackfillSaveBucket}
              onOpenSavedDetails={(savedItem, targetSection) =>
                handleOpenDetails(savedItem, true, targetSection)
              }
              onClose={handleCloseRapidBackfill}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {onboardingOpen && (
        <Suspense fallback={null}>
          <OnboardingWalkthrough
            open={onboardingOpen}
            onClose={() => setOnboardingOpen(false)}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <AnimatePresence>
          {sharedItem && (
            <SharedRecommendationModal
              item={sharedItem}
              isAuthenticated
              alreadySaved={isSharedAlreadyInBucket}
              alreadyInArchive={isSharedAlreadyInArchive}
              onSaveToBucket={handleSaveSharedToBucket}
              onDismiss={handleDismissShared}
            />
          )}
        </AnimatePresence>
      </Suspense>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] left-4 z-50 border border-[#FF2A2A] bg-[#000000] px-4 py-2.5 text-center text-xs font-medium text-white sm:left-auto sm:text-left lg:right-5 lg:bottom-5 lg:text-sm"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  )
}

export default App
