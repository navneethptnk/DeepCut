import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Loader2, SearchX } from 'lucide-react'
import { AddTitleModal } from './components/AddTitleModal'
import { ArchiveCard } from './components/ArchiveCard'
import { AuthScreen } from './components/AuthScreen'
import { BucketListSection } from './components/BucketListSection'
import { CarouselRow } from './components/CarouselRow'
import { CategoriesView } from './components/CategoriesView'
import { DetailModal } from './components/DetailModal'
import { EmptyState } from './components/EmptyState'
import { HeroBillboard } from './components/HeroBillboard'
import { MobileBottomNav } from './components/MobileBottomNav'
import { Navbar } from './components/Navbar'
import { OnboardingWalkthrough } from './components/OnboardingWalkthrough'
import { RapidBackfillModal } from './components/RapidBackfillModal'
import { SettingsModal } from './components/SettingsModal'
import { ShareModal } from './components/ShareModal'
import { SharedRecommendationModal } from './components/SharedRecommendationModal'
import { TouchActionSheet } from './components/TouchActionSheet'
import {
  clearVault,
  deleteVaultItem,
  exportFullBackupPayload,
  fetchAllUserVaults,
  fetchUserSettings,
  hasCompletedOnboarding,
  hasSeenRapidBackfillKickstart,
  markRapidBackfillKickstartSeen,
  normalizeItem,
  parseBackupPayload,
  pinVaultHero,
  readLegacyLocalBackup,
  saveUserSettings,
  upsertVaultBatch,
  upsertVaultItem,
} from './services/archiveRepository'
import { enrichGameMetadata } from './services/gameApi'
import { enrichTitleMetadata } from './services/mediaApi'
import { isSupabaseConfigured, supabase } from './services/supabaseClient'
import { deriveItemCategories } from './utils/categorizer'
import { getComfortLabel, getRatingTier } from './utils/ratings'
import { decodeShareToken, readShareItemFromUrl } from './utils/shareLink'

const EASE = [0.22, 1, 0.36, 1]
const PENDING_SHARE_STORAGE_KEY = 'deepcut.pending_share'

const EMPTY_SETTINGS = {
  tmdbApiKey: '',
  omdbApiKey: '',
  rawgApiKey: '',
  providerMode: 'auto',
  bucketListHidden: false,
  preferredLanguages: [],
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
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
    )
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
  const [settings, setSettings] = useState(EMPTY_SETTINGS)

  const [activeTab, setActiveTab] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [heroOverrideId, setHeroOverrideId] = useState(null)

  const [detailState, setDetailState] = useState(null)
  const [touchSheetItemId, setTouchSheetItemId] = useState(null)
  const [addState, setAddState] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [isRapidBackfillOpen, setIsRapidBackfillOpen] = useState(false)
  const [isRapidBackfillKickstart, setIsRapidBackfillKickstart] = useState(false)
  const [onboardingOpen, setOnboardingOpen] = useState(false)
  const [sharedItem, setSharedItem] = useState(() => readInitialSharedItem())
  const [sharedSaved, setSharedSaved] = useState(false)
  const [hideSharedForAuth, setHideSharedForAuth] = useState(false)
  const [shareSheetItem, setShareSheetItem] = useState(null)
  const [toast, setToast] = useState(null)

  const attemptedEnrichRef = useRef(new Set())
  const hasPendingShareRef = useRef(Boolean(sharedItem))
  useEffect(() => {
    hasPendingShareRef.current = Boolean(sharedItem)
  }, [sharedItem])

  const user = authSession?.user || null
  const userId = user?.id || null
  const isGames = section === 'games'
  const activeItems = isGames ? gamesArchive : archive
  const setActiveItems = isGames ? setGamesArchive : setArchive
  const activeBucketItems = isGames ? gamesBucketList : bucketList
  const setActiveBucketItems = isGames ? setGamesBucketList : setBucketList

  const showToast = useCallback((message) => {
    setToast(message)
    setTimeout(() => {
      setToast((current) => (current === message ? null : current))
    }, 2600)
  }, [])

  const resetAllInMemoryState = useCallback(() => {
    setArchive([])
    setGamesArchive([])
    setBucketList([])
    setGamesBucketList([])
    setSettings(EMPTY_SETTINGS)
    setActiveTab('all')
    setSearchQuery('')
    setHeroOverrideId(null)
    setDetailState(null)
    setTouchSheetItemId(null)
    setAddState(null)
    setSettingsOpen(false)
    setIsRapidBackfillOpen(false)
    setIsRapidBackfillKickstart(false)
    setOnboardingOpen(false)
    setShareSheetItem(null)
    setSharedSaved(false)
    attemptedEnrichRef.current.clear()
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

    Promise.all([fetchAllUserVaults(userId), fetchUserSettings(userId)])
      .then(([vaults, remoteSettings]) => {
        if (cancelled) return
        attemptedEnrichRef.current.clear()
        setArchive(vaults.archive)
        setGamesArchive(vaults.gamesArchive)
        setBucketList(vaults.bucketList)
        setGamesBucketList(vaults.gamesBucketList)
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
    const onPopState = () => {
      setSection(getInitialSection())
      setSharedItem(readShareItemFromUrl())
      setActiveTab('all')
      setSearchQuery('')
      setHeroOverrideId(null)
      setDetailState(null)
      setTouchSheetItemId(null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (!userId) return
    document.title = isGames
      ? 'DeepCut Games — Personal Game Archive'
      : 'DeepCut — Personal Cinema & TV Archive'
  }, [isGames, userId])

  const handleSectionChange = useCallback(
    (nextSection) => {
      if (nextSection === section) return
      const targetPath = nextSection === 'games' ? '/games' : '/'
      window.history.pushState({}, '', targetPath)
      setSection(nextSection)
      setActiveTab('all')
      setSearchQuery('')
      setHeroOverrideId(null)
      setDetailState(null)
      setTouchSheetItemId(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [section]
  )

  useEffect(() => {
    if (!userId || hydratedUserId !== userId) return

    const missingMedia = activeItems.filter(
      (item) =>
        (!item.posterUrl ||
          !item.certification ||
          (!isGames && (!item.runtimeDisplay || !item.originalLanguage))) &&
        !attemptedEnrichRef.current.has(item.id)
    )
    if (missingMedia.length === 0) return

    let cancelled = false
    const enricher = isGames ? enrichGameMetadata : enrichTitleMetadata
    const targetSection = section
    const setter = isGames ? setGamesArchive : setArchive

    ;(async () => {
      const updates = await Promise.all(
        missingMedia.map(async (item) => {
          const enriched = await enricher(item, settings)
          return { id: item.id, enriched }
        })
      )
      if (cancelled) return
      missingMedia.forEach((item) => attemptedEnrichRef.current.add(item.id))

      const changedEntries = []
      setter((current) =>
        current.map((entry) => {
          const match = updates.find((u) => u.id === entry.id)?.enriched
          if (
            match &&
            (match.posterUrl !== entry.posterUrl ||
              match.backdropCardUrl !== entry.backdropCardUrl ||
              match.backdropHeroUrl !== entry.backdropHeroUrl ||
              match.certification !== entry.certification ||
              match.runtimeDisplay !== entry.runtimeDisplay ||
              match.originalLanguage !== entry.originalLanguage ||
              (entry.genres?.length === 0 && match.genres?.length > 0))
          ) {
            const nextEntry = normalizeItem(
              { ...entry, ...match },
              targetSection === 'games' ? 'game' : 'movie'
            )
            changedEntries.push(nextEntry)
            return nextEntry
          }
          return entry
        })
      )

      if (changedEntries.length > 0) {
        upsertVaultBatch(targetSection, 'archive', userId, changedEntries).catch(() => {})
      }
    })()

    return () => {
      cancelled = true
    }
  }, [activeItems, isGames, section, settings, userId, hydratedUserId])

  const existingIds = useMemo(() => new Set(activeItems.map((item) => item.id)), [activeItems])

  const isGamePick = (item) =>
    item.isFavorite || item.ratingTier === 'perfect' || item.ratingTier === 'go_for_it'

  const tabFiltered = useMemo(() => {
    if (!isGames) {
      if (activeTab === 'movie') return activeItems.filter((item) => item.mediaType === 'movie')
      if (activeTab === 'tv') return activeItems.filter((item) => item.mediaType === 'tv')
      if (activeTab === 'suggestions') return activeItems.filter((item) => Boolean(item.isFavorite))
    } else if (activeTab === 'suggestions') {
      return activeItems.filter(isGamePick)
    }
    return activeItems
  }, [activeItems, activeTab, isGames])

  const searchFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return tabFiltered
    return tabFiltered.filter((item) => {
      const haystack = [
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
      return haystack.includes(q)
    })
  }, [tabFiltered, searchQuery])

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

  const simpleRows = useMemo(() => {
    if (tabFiltered.length === 0) return []

    const sortedPersonal = [...tabFiltered].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    const rows = [
      {
        id: 'my-archive',
        title: isGames
          ? activeTab === 'suggestions'
            ? 'Recommended Games'
            : 'My Games'
          : activeTab === 'movie'
            ? 'My Movies'
            : activeTab === 'tv'
              ? 'My TV Shows'
              : activeTab === 'suggestions'
                ? 'My Comfort Space'
                : 'My Archive',
        items: sortedPersonal,
      },
    ]

    if (activeTab !== 'suggestions') {
      const comfortOrPicks = sortedPersonal.filter((item) =>
        isGames ? isGamePick(item) : Boolean(item.isFavorite)
      )
      if (comfortOrPicks.length > 0 && comfortOrPicks.length < sortedPersonal.length) {
        rows.push({
          id: 'my-suggestions',
          title: isGames ? 'Recommended Games' : 'My Comfort Space',
          items: comfortOrPicks,
        })
      }
    }

    return rows
  }, [tabFiltered, activeTab, isGames])

  const handleOpenDetails = useCallback((item, editMode = false, targetSection = null) => {
    setDetailState({ id: item.id, editMode, section: targetSection })
  }, [])

  const detailSection = detailState?.section || section
  const activeDetailItem = useMemo(() => {
    if (!detailState) return null
    const pool = detailSection === 'games' ? gamesArchive : archive
    return pool.find((item) => item.id === detailState.id) || null
  }, [archive, gamesArchive, detailSection, detailState])

  const activeTouchSheetItem = useMemo(() => {
    if (!touchSheetItemId) return null
    return activeItems.find((item) => item.id === touchSheetItemId) || null
  }, [activeItems, touchSheetItemId])

  const handleSaveTitle = (newItem) => {
    if (!userId) return
    const defaultMediaType = isGames ? 'game' : 'movie'
    const normalized = normalizeItem(newItem, defaultMediaType)
    setActiveItems((prev) => applyUpsertToList(prev, normalized, defaultMediaType, true))
    if (normalized.isPinnedHero) setHeroOverrideId(normalized.id)
    showToast(`Saved "${normalized.title}" to your ${isGames ? 'games archive' : 'archive'}.`)

    upsertVaultItem(section, 'archive', userId, normalized).catch(() => {
      showToast('Cloud sync failed for that entry.')
    })
  }

  const handleUpdateTitle = (id, patch) => {
    if (!userId) return
    const inGames = gamesArchive.some((entry) => entry.id === id)
    const targetSection = inGames ? 'games' : archive.some((entry) => entry.id === id) ? 'cinema' : section
    const defaultMediaType = targetSection === 'games' ? 'game' : 'movie'
    const sourceList = targetSection === 'games' ? gamesArchive : archive
    const setter = targetSection === 'games' ? setGamesArchive : setArchive
    const target = sourceList.find((entry) => entry.id === id)
    if (!target) return
    const updated = normalizeItem({ ...target, ...patch }, defaultMediaType)
    setter((prev) => applyUpsertToList(prev, updated, defaultMediaType, true))
    if (Object.keys(patch).length === 1 && 'isFavorite' in patch) {
      const label = getComfortLabel(updated.mediaType)
      showToast(
        updated.isFavorite
          ? `Marked "${updated.title}" as ${label}.`
          : `Removed "${updated.title}" from ${targetSection === 'games' ? 'Picks' : 'My Comfort Space'}.`
      )
    } else {
      showToast('Entry updated.')
    }

    upsertVaultItem(targetSection, 'archive', userId, updated).catch(() => {
      showToast('Could not sync entry update.')
    })
  }

  const handleRemoveTitle = (id) => {
    if (!userId) return
    const inGames = gamesArchive.some((entry) => entry.id === id)
    const targetSection = inGames ? 'games' : archive.some((entry) => entry.id === id) ? 'cinema' : section
    const sourceList = targetSection === 'games' ? gamesArchive : archive
    const setter = targetSection === 'games' ? setGamesArchive : setArchive
    const target = sourceList.find((item) => item.id === id)
    setter((prev) => prev.filter((entry) => entry.id !== id))
    setDetailState(null)
    if (heroOverrideId === id) setHeroOverrideId(null)
    if (target) showToast(`Removed "${target.title}".`)

    deleteVaultItem(targetSection, 'archive', userId, id).catch(() => {
      showToast('Could not delete entry from cloud.')
    })
  }

  const handlePinToHero = (item) => {
    if (!userId) return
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
      if (targetSection === section) setHeroOverrideId(item.id)
      showToast(`Pinned "${item.title}" to Hero.`)
      pinVaultHero(targetSection, item.id).catch(() => {
        showToast('Could not sync pinned hero.')
      })
    } else {
      if (heroOverrideId === item.id) setHeroOverrideId(null)
      showToast(`Unpinned "${item.title}" from Hero.`)
      const updated = normalizeItem({ ...item, isPinnedHero: false }, defaultMediaType)
      upsertVaultItem(targetSection, 'archive', userId, updated).catch(() => {
        showToast('Could not unpin hero.')
      })
    }
  }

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
          if (!enriched) return
          const merged = normalizeItem({ ...normalized, ...enriched }, defaultMediaType)
          setter((prev) =>
            prev.map((entry) =>
              entry.id === normalized.id
                ? normalizeItem({ ...entry, ...merged, ratingTier: entry.ratingTier, memoryNote: entry.memoryNote, customTags: entry.customTags, dateWatched: entry.dateWatched }, defaultMediaType)
                : entry
            )
          )
          upsertVaultItem(targetSection, 'archive', userId, merged).catch(() => {})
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
          if (!enriched) return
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

  const handleToggleFavorite = (item) => {
    if (!userId) return
    const nextValue = !item.isFavorite
    const defaultMediaType = isGames ? 'game' : 'movie'
    const updated = normalizeItem({ ...item, isFavorite: nextValue }, defaultMediaType)
    const label = getComfortLabel(updated.mediaType)
    setActiveItems((prev) => applyUpsertToList(prev, updated, defaultMediaType, false))
    showToast(
      nextValue
        ? `Marked "${item.title}" as ${label}.`
        : `Removed "${item.title}" from ${isGames ? 'Picks' : 'My Comfort Space'}.`
    )

    upsertVaultItem(section, 'archive', userId, updated).catch(() => {
      showToast('Could not sync favorite toggle.')
    })
  }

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
      if (params.has('share')) {
        params.delete('share')
        const nextSearch = params.toString()
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`
        )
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
    if (!userId || isSharedAlreadyInBucket) return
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

  if (authSession === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#000000] text-white">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/deepcut-logo.png"
            alt="DeepCut"
            className="h-7 w-auto object-contain opacity-90"
          />
          <Loader2 className="h-5 w-5 animate-spin text-[#FF2A2A]" />
        </div>
      </div>
    )
  }

  if (!authSession) {
    return (
      <>
        <AuthScreen />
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
      </>
    )
  }

  if (hydratedUserId !== userId) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#000000] text-white">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/deepcut-logo.png"
            alt="DeepCut"
            className="h-7 w-auto object-contain opacity-90"
          />
          <Loader2 className="h-5 w-5 animate-spin text-[#FF2A2A]" />
        </div>
      </div>
    )
  }

  const isFiltering = searchQuery.trim().length > 0

  return (
    <div className="min-h-dvh bg-[#000000] text-white">
      <Navbar
        section={section}
        onSectionChange={handleSectionChange}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setHeroOverrideId(null)
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenAdd={() => setAddState({ bucket: false })}
        onOpenSettings={() => setSettingsOpen(true)}
        archiveCount={activeItems.length}
      />

      {activeItems.length === 0 ? (
        <div className="pb-28 lg:pb-20">
          <EmptyState
            section={section}
            onAddFirst={() => setAddState({ bucket: false })}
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
        <main className="pb-28 lg:pb-24">
          {!isFiltering && activeTab !== 'categories' && featuredHero && (
            <HeroBillboard
              item={featuredHero}
              totalFeatured={heroPool.length}
              onOpenDetails={(item) => handleOpenDetails(item, false)}
              onEditNote={(item) => handleOpenDetails(item, true)}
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
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                  {searchFiltered.map((item) => (
                    <ArchiveCard
                      key={item.id}
                      item={item}
                      gridMode
                      onOpenDetails={(entry) => handleOpenDetails(entry, false)}
                      onEditNote={(entry) => handleOpenDetails(entry, true)}
                      onPinToHero={handlePinToHero}
                      onToggleFavorite={handleToggleFavorite}
                      onLongPress={(entry) => setTouchSheetItemId(entry.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : activeTab === 'categories' ? (
            <CategoriesView
              key={section}
              section={section}
              items={activeItems}
              preferredLanguages={settings.preferredLanguages}
              onOpenDetails={(item) => handleOpenDetails(item, false)}
              onEditNote={(item) => handleOpenDetails(item, true)}
              onPinToHero={handlePinToHero}
              onToggleFavorite={handleToggleFavorite}
              onLongPress={(item) => setTouchSheetItemId(item.id)}
              onOpenAdd={() => setAddState({ bucket: false })}
            />
          ) : tabFiltered.length === 0 ? (
            <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+6rem)] text-center sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+7rem)] lg:px-12">
              <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
                <p className="font-display text-lg font-bold text-white">
                  {!isGames && activeTab === 'suggestions'
                    ? 'No comfort titles yet'
                    : 'No entries in this view yet'}
                </p>
                <p className="mt-2 text-xs text-[#888888]">
                  {!isGames && activeTab === 'suggestions'
                    ? 'Mark any movie or show as My Comfort Movie or My Comfort Show from its card to feature it here.'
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
            <motion.div
              key={`${section}-${activeTab}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE }}
              className="mt-8 space-y-10 sm:mt-10 sm:space-y-12"
            >
              {simpleRows.map((row) => (
                <CarouselRow
                  key={row.id}
                  title={row.title}
                  items={row.items}
                  onOpenDetails={(item) => handleOpenDetails(item, false)}
                  onEditNote={(item) => handleOpenDetails(item, true)}
                  onPinToHero={handlePinToHero}
                  onToggleFavorite={handleToggleFavorite}
                  onLongPress={(item) => setTouchSheetItemId(item.id)}
                />
              ))}

              {activeTab === 'all' && (
                <BucketListSection
                  items={activeBucketItems}
                  section={section}
                  isHidden={settings.bucketListHidden}
                  onToggleHidden={handleToggleBucketHidden}
                  onAddBucket={() => setAddState({ bucket: true })}
                  onPromoteItem={handlePromoteBucketItem}
                  onRemoveItem={handleRemoveBucketItem}
                />
              )}
            </motion.div>
          )}
        </main>
      )}

      <MobileBottomNav
        section={section}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setHeroOverrideId(null)
        }}
        onOpenAdd={() => setAddState({ bucket: false })}
        archiveCount={activeItems.length}
      />

      <AnimatePresence>
        {activeTouchSheetItem && (
          <TouchActionSheet
            item={activeTouchSheetItem}
            onClose={() => setTouchSheetItemId(null)}
            onOpenDetails={(item) => handleOpenDetails(item, false)}
            onEditNote={(item) => handleOpenDetails(item, true)}
            onPinToHero={handlePinToHero}
            onToggleFavorite={handleToggleFavorite}
            onShare={handleShareItem}
            onChangeVerdict={(item, nextTier) =>
              handleUpdateTitle(item.id, { ratingTier: nextTier })
            }
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeDetailItem && (
          <DetailModal
            key={`${activeDetailItem.id}-${detailState?.editMode ? 'edit' : 'view'}`}
            item={activeDetailItem}
            initialEditMode={detailState?.editMode}
            onClose={() => setDetailState(null)}
            onUpdate={handleUpdateTitle}
            onRemove={handleRemoveTitle}
            onPinToHero={handlePinToHero}
            onShare={handleShareItem}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shareSheetItem && (
          <ShareModal
            item={shareSheetItem}
            onClose={() => setShareSheetItem(null)}
            onToast={showToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addState && (
          <AddTitleModal
            section={section}
            initialBucketMode={addState.bucket}
            settings={settings}
            existingIds={existingIds}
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

      <AnimatePresence>
        {settingsOpen && (
          <SettingsModal
            section={section}
            user={user}
            settings={settings}
            archiveCount={archive.length}
            gamesCount={gamesArchive.length}
            bucketCount={bucketList.length + gamesBucketList.length}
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
            onSignOut={handleSignOut}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>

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
            onClose={() => {
              if (isRapidBackfillKickstart && userId) {
                markRapidBackfillKickstartSeen(userId)
              }
              setIsRapidBackfillOpen(false)
              setIsRapidBackfillKickstart(false)
            }}
          />
        )}
      </AnimatePresence>

      <OnboardingWalkthrough
        open={onboardingOpen}
        onClose={() => setOnboardingOpen(false)}
      />

      <AnimatePresence>
        {sharedItem && (
          <SharedRecommendationModal
            item={sharedItem}
            isAuthenticated
            alreadySaved={isSharedAlreadyInBucket}
            onSaveToBucket={handleSaveSharedToBucket}
            onDismiss={handleDismissShared}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="fixed right-4 bottom-20 z-50 border border-[#FF2A2A] bg-[#000000] px-4 py-2.5 text-xs font-medium text-white lg:right-5 lg:bottom-5 lg:text-sm"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
