import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Film, Globe, Plus, RotateCcw, Sparkles, X } from 'lucide-react'
import {
  buildExclusionIndex,
  createTasteSession,
  fetchBackfillBatch,
  getBackfillFilters,
  getDismissedCount,
  isItemExcluded,
  recordBackfillInteraction,
  resetDismissedBackfillTitles,
  resetSessionFilterFeed,
} from '../services/rapidBackfillEngine'
import { BACKFILL_GENRES, normalizePreferredGenres } from '../utils/backfillGenres'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { LANGUAGE_OPTIONS, normalizeLanguageCode } from '../utils/languages'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { RATING_TIERS } from '../utils/ratings'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

const VERDICT_BUTTON_STYLES = {
  skip: {
    dot: '#E11D48',
    hoverClass: 'hover:bg-[#E11D48] hover:text-white hover:border-[#E11D48]',
  },
  timepass: {
    dot: '#F59E0B',
    hoverClass: 'hover:bg-[#F59E0B] hover:text-black hover:border-[#F59E0B]',
  },
  go_for_it: {
    dot: '#10B981',
    hoverClass: 'hover:bg-[#10B981] hover:text-black hover:border-[#10B981]',
  },
  perfect: {
    dot: '#9333EA',
    hoverClass: 'hover:bg-[#9333EA] hover:text-white hover:border-[#9333EA]',
  },
}

function getMediaTypeLabel(item) {
  if (item.mediaType === 'game') return 'Game'
  if (item.isAnime || item.source === 'anilist' || (item.genres || []).includes('Anime')) {
    return 'Anime'
  }
  return item.mediaType === 'tv' ? 'Series' : 'Film'
}

export function RapidBackfillModal({
  initialSection = 'cinema',
  isFirstTimeKickstart = false,
  settings,
  archive,
  gamesArchive,
  bucketList,
  gamesBucketList,
  isDetailOpen = false,
  onSaveSettings,
  onQuickSaveArchive,
  onQuickSaveBucket,
  onOpenSavedDetails,
  onClose,
}) {
  const rawPreferredLanguages = settings?.preferredLanguages
  const preferredLanguages = useMemo(
    () =>
      Array.isArray(rawPreferredLanguages)
        ? rawPreferredLanguages.map(normalizeLanguageCode).filter(Boolean)
        : [],
    [rawPreferredLanguages]
  )
  const preferredLanguagesKey = preferredLanguages.join(',')

  const rawPreferredGenres = settings?.preferredGenres
  const preferredGenres = useMemo(
    () => normalizePreferredGenres(rawPreferredGenres),
    [rawPreferredGenres]
  )
  const preferredGenresKey = preferredGenres.join(',')

  const [activeSection, setActiveSection] = useState(
    initialSection === 'games' ? 'games' : 'cinema'
  )
  const [activeFilter, setActiveFilter] = useState('For You')
  const [cards, setCards] = useState([])
  const [loadingInitial, setLoadingInitial] = useState(
    () => initialSection === 'games' || preferredLanguages.length > 0
  )
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [sessionAddedCount, setSessionAddedCount] = useState(0)
  const [dismissedCount, setDismissedCount] = useState(() => getDismissedCount())

  const [editingLanguages, setEditingLanguages] = useState(false)
  const [editingGenres, setEditingGenres] = useState(false)
  const [draftLanguages, setDraftLanguages] = useState(() =>
    preferredLanguages.length > 0 ? preferredLanguages : ['en']
  )
  const [draftGenres, setDraftGenres] = useState(() => preferredGenres)
  const [savingLanguages, setSavingLanguages] = useState(false)
  const [savingGenres, setSavingGenres] = useState(false)
  const [languageError, setLanguageError] = useState('')
  const [genreError, setGenreError] = useState('')
  const [actionToast, setActionToast] = useState(null)

  const sessionRef = useRef(createTasteSession())
  const scrollContainerRef = useRef(null)
  const sentinelRef = useRef(null)
  const toastTimerRef = useRef(null)
  const fetchGenerationRef = useRef(0)
  const isFetchingMoreRef = useRef(false)
  const consecutiveEmptyRef = useRef(0)

  const showLanguageGate =
    activeSection === 'cinema' && (preferredLanguages.length === 0 || editingLanguages)
  const showGenrePanel = activeSection === 'cinema' && !showLanguageGate && editingGenres
  const showPreferencesSheet = showLanguageGate || showGenrePanel

  const filters = useMemo(
    () => getBackfillFilters(activeSection, preferredLanguages, preferredGenres),
    [activeSection, preferredLanguages, preferredGenres]
  )

  const exclusionIndex = useMemo(
    () =>
      buildExclusionIndex({
        archive,
        gamesArchive,
        bucketList,
        gamesBucketList,
      }),
    [archive, gamesArchive, bucketList, gamesBucketList]
  )

  const exclusionRef = useRef(exclusionIndex)
  useEffect(() => {
    exclusionRef.current = exclusionIndex
  }, [exclusionIndex])

  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => acquireBodyScrollLock(), [])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isDetailOpen) {
        if (editingGenres) {
          setEditingGenres(false)
        } else if (editingLanguages && preferredLanguages.length > 0) {
          setEditingLanguages(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [onClose, isDetailOpen, editingGenres, editingLanguages, preferredLanguages.length])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  const triggerToast = useCallback((payload) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setActionToast(payload)
    toastTimerRef.current = setTimeout(() => {
      setActionToast((curr) => (curr?.id === payload.id ? null : curr))
    }, 4500)
  }, [])

  const loadBatch = useCallback(
    async ({ reset = false, targetSection = activeSection, targetFilter = activeFilter } = {}) => {
      if (targetSection === 'cinema' && preferredLanguages.length === 0) {
        setCards([])
        setHasMore(false)
        setLoadingInitial(false)
        setLoadingMore(false)
        isFetchingMoreRef.current = false
        return
      }

      if (!reset && isFetchingMoreRef.current) return
      if (!reset) {
        isFetchingMoreRef.current = true
      }

      const gen = reset ? ++fetchGenerationRef.current : fetchGenerationRef.current
      if (reset) {
        consecutiveEmptyRef.current = 0
        isFetchingMoreRef.current = false
        setLoadingInitial(true)
        setCards([])
        setHasMore(true)
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = 0
        }
      } else {
        setLoadingMore(true)
      }

      try {
        const result = await fetchBackfillBatch({
          section: targetSection,
          filter: targetFilter,
          settings: settingsRef.current,
          preferredLanguages,
          preferredGenres,
          exclusionIndex: exclusionRef.current,
          session: sessionRef.current,
          batchSize: 18,
        })

        if (gen !== fetchGenerationRef.current) return

        let appendedCount = 0
        setCards((prev) => {
          if (reset) {
            appendedCount = result.items.length
            return result.items
          }
          const existingUids = new Set(prev.map((c) => c.uid))
          const appended = result.items.filter(
            (item) => !existingUids.has(item.uid) && !isItemExcluded(item, exclusionRef.current)
          )
          appendedCount = appended.length
          return [...prev, ...appended]
        })

        if (appendedCount > 0) {
          consecutiveEmptyRef.current = 0
          setHasMore(result.hasMore)
        } else if (result.hasMore) {
          consecutiveEmptyRef.current += 1
          setHasMore(consecutiveEmptyRef.current < 4)
        } else {
          setHasMore(false)
        }
      } finally {
        if (!reset) {
          isFetchingMoreRef.current = false
        }
        if (gen === fetchGenerationRef.current) {
          setLoadingInitial(false)
          setLoadingMore(false)
        }
      }
    },
    [activeSection, activeFilter, preferredLanguages, preferredGenres]
  )

  useEffect(() => {
    if (showPreferencesSheet) return undefined
    let cancelled = false
    const gen = ++fetchGenerationRef.current
    isFetchingMoreRef.current = false
    consecutiveEmptyRef.current = 0
    resetSessionFilterFeed(sessionRef.current)

    fetchBackfillBatch({
      section: activeSection,
      filter: activeFilter,
      settings: settingsRef.current,
      preferredLanguages,
      preferredGenres,
      exclusionIndex: exclusionRef.current,
      session: sessionRef.current,
      batchSize: 18,
    })
      .then((result) => {
        if (cancelled || gen !== fetchGenerationRef.current) return
        setCards(result.items)
        if (result.items.length > 0) {
          consecutiveEmptyRef.current = 0
          setHasMore(result.hasMore)
        } else if (result.hasMore) {
          consecutiveEmptyRef.current = 1
          setHasMore(true)
        } else {
          setHasMore(false)
        }
      })
      .finally(() => {
        if (!cancelled && gen === fetchGenerationRef.current) {
          setLoadingInitial(false)
          setLoadingMore(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [
    activeSection,
    activeFilter,
    showPreferencesSheet,
    preferredLanguagesKey,
    preferredLanguages,
    preferredGenresKey,
    preferredGenres,
  ])

  // Proactively replenish when cards run low (rapid tapping or sparse filtered batch)
  useEffect(() => {
    if (showPreferencesSheet || loadingInitial || loadingMore || !hasMore) return undefined
    if (cards.length > 8) return undefined
    const timer = setTimeout(() => {
      loadBatch({ reset: false })
    }, 0)
    return () => clearTimeout(timer)
  }, [showPreferencesSheet, loadingInitial, loadingMore, hasMore, cards.length, loadBatch])

  // Infinite scroll sentinel appends strictly below existing cards
  useEffect(() => {
    if (showPreferencesSheet || loadingInitial || loadingMore || !hasMore) return undefined
    const el = sentinelRef.current
    const root = scrollContainerRef.current
    if (!el || !root) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loadingMore && !loadingInitial && hasMore) {
          loadBatch({ reset: false })
        }
      },
      { root, rootMargin: '420px' }
    )

    observer.observe(el)
    return () => observer.disconnect()
  }, [showPreferencesSheet, loadingInitial, loadingMore, hasMore, loadBatch])

  const handleSectionSwitch = (nextSection) => {
    if (nextSection === activeSection) return
    setEditingLanguages(false)
    setEditingGenres(false)
    setCards([])
    setHasMore(true)
    setLoadingInitial(nextSection === 'games' || preferredLanguages.length > 0)
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
    setActiveSection(nextSection)
    setActiveFilter('For You')
  }

  const handleFilterSelect = (filterId) => {
    if (filterId === activeFilter) return
    setCards([])
    setHasMore(true)
    setLoadingInitial(true)
    if (scrollContainerRef.current) scrollContainerRef.current.scrollTop = 0
    setActiveFilter(filterId)
  }

  const handleToggleDraftLanguage = (code) => {
    setLanguageError('')
    setDraftLanguages((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    )
  }

  const handleToggleDraftGenre = (slug) => {
    setGenreError('')
    setDraftGenres((prev) =>
      prev.includes(slug) ? prev.filter((g) => g !== slug) : [...prev, slug]
    )
  }

  const handleSaveLanguages = async (e) => {
    e.preventDefault()
    if (draftLanguages.length === 0) {
      setLanguageError('Select at least one cinema language to tailor your feed.')
      return
    }
    setSavingLanguages(true)
    setLanguageError('')
    try {
      await onSaveSettings({
        ...settings,
        preferredLanguages: draftLanguages,
        preferredGenres: draftGenres,
      })
      // Reset cursor & filter if an industry filter was active for a removed language
      sessionRef.current.cursors = {}
      const validFilters = new Set(
        getBackfillFilters('cinema', draftLanguages, draftGenres).map((f) => f.id)
      )
      if (!validFilters.has(activeFilter)) {
        setActiveFilter('For You')
      }
      setCards([])
      setHasMore(true)
      setLoadingInitial(true)
      setEditingLanguages(false)
    } catch (err) {
      setLanguageError(err?.message || 'Could not save language preferences.')
    } finally {
      setSavingLanguages(false)
    }
  }

  const handleSaveGenres = async (e) => {
    e.preventDefault()
    setSavingGenres(true)
    setGenreError('')
    try {
      await onSaveSettings({
        ...settings,
        preferredGenres: draftGenres,
      })
      resetSessionFilterFeed(sessionRef.current)
      setCards([])
      setHasMore(true)
      setLoadingInitial(true)
      setEditingGenres(false)
    } catch (err) {
      setGenreError(err?.message || 'Could not save genre preferences.')
    } finally {
      setSavingGenres(false)
    }
  }

  const handleVerdictTap = (item, tier) => {
    const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
    setCards((prev) => prev.filter((c) => c.uid !== item.uid))
    setSessionAddedCount((prev) => prev + 1)

    recordBackfillInteraction({
      session: sessionRef.current,
      item,
      action: tier.id,
      settings,
      section: targetSection,
      preferredLanguages,
      preferredGenres,
    })

    const saved = onQuickSaveArchive(item, tier.id, targetSection)
    if (saved) {
      triggerToast({
        id: `${saved.id}-${Date.now()}`,
        text: `Saved "${item.title}" as ${tier.label}`,
        savedItem: saved,
        targetSection,
      })
    }
  }

  const handleBucketTap = (item) => {
    const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
    setCards((prev) => prev.filter((c) => c.uid !== item.uid))
    setSessionAddedCount((prev) => prev + 1)

    recordBackfillInteraction({
      session: sessionRef.current,
      item,
      action: 'go_for_it',
      settings,
      section: targetSection,
      preferredLanguages,
      preferredGenres,
    })

    onQuickSaveBucket(item, targetSection)
    triggerToast({
      id: `bucket-${item.uid}-${Date.now()}`,
      text: `Added "${item.title}" to Bucket List`,
      savedItem: null,
      targetSection,
    })
  }

  const handleDismissTap = (item) => {
    const targetSection = item.mediaType === 'game' ? 'games' : 'cinema'
    setCards((prev) => prev.filter((c) => c.uid !== item.uid))
    recordBackfillInteraction({
      session: sessionRef.current,
      item,
      action: 'dismiss',
      settings,
      section: targetSection,
      preferredLanguages,
      preferredGenres,
    })
    setDismissedCount(getDismissedCount())
  }

  const handleResetDismissed = () => {
    resetDismissedBackfillTitles()
    setDismissedCount(0)
    resetSessionFilterFeed(sessionRef.current)
    loadBatch({ reset: true })
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      role="dialog"
      aria-modal="true"
      aria-label="Rapid Backfill"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#000000] text-white"
    >
      {/* Sticky Top Bar */}
      <header className="shrink-0 border-b border-[#1A1A1A] bg-[#000000] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-8 lg:px-12">
          <div className="flex items-center gap-3 sm:gap-4">
            <h1 className="font-display text-sm font-extrabold tracking-wider text-white uppercase sm:text-base">
              RAPID BACKFILL
            </h1>

            <div className="flex border border-[#1A1A1A] bg-[#000000]">
              {[
                { id: 'cinema', label: 'Cinema' },
                { id: 'games', label: 'Games' },
              ].map((opt) => {
                const active = activeSection === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSectionSwitch(opt.id)}
                    className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#FF2A2A] text-white'
                        : 'bg-[#000000] text-[#888888] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {activeSection === 'cinema' && preferredLanguages.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setEditingGenres(false)
                    setDraftLanguages(preferredLanguages)
                    setDraftGenres(preferredGenres)
                    setLanguageError('')
                    setEditingLanguages((prev) => !prev)
                  }}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    editingLanguages
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5 text-[#FF2A2A]" />
                  <span>Languages ({preferredLanguages.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditingLanguages(false)
                    setDraftGenres(preferredGenres)
                    setGenreError('')
                    setEditingGenres((prev) => !prev)
                  }}
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    editingGenres
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                  }`}
                >
                  <Film className="h-3.5 w-3.5 text-[#FF2A2A]" />
                  <span>
                    Genres ({preferredGenres.length > 0 ? preferredGenres.length : 'All'})
                  </span>
                </button>
              </>
            )}

            <span className="border border-[#1A1A1A] bg-[#050505] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#CCCCCC]">
              {sessionAddedCount} added
            </span>

            {dismissedCount > 0 && !showPreferencesSheet && (
              <button
                type="button"
                onClick={handleResetDismissed}
                className="hidden items-center gap-1 text-[11px] font-medium text-[#666666] transition-colors hover:text-white sm:inline-flex"
                title="Reset dismissed titles"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Dismissed</span>
              </button>
            )}

            {isFirstTimeKickstart && sessionAddedCount > 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Done</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Rapid Backfill"
                className="flex h-8 w-8 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Vibe / Era / Dynamic Industry / Popular Genre Filter Strip */}
        {!showPreferencesSheet && (
          <div className="border-t border-[#141414] bg-[#000000]">
            <div className="no-scrollbar mx-auto flex max-w-[1680px] items-center gap-2 overflow-x-auto px-4 py-2.5 sm:px-8 lg:px-12">
              {filters.map((filter) => {
                const active = activeFilter === filter.id
                return (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={() => handleFilterSelect(filter.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : filter.preferred
                          ? 'border-[#2A2A2A] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                    }`}
                  >
                    {filter.preferred && !active && (
                      <span className="h-1.5 w-1.5 shrink-0 bg-[#FF2A2A]" aria-hidden="true" />
                    )}
                    <span>{filter.label}</span>
                  </button>
                )
              })}

              {dismissedCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetDismissed}
                  className="ml-auto shrink-0 border border-[#1A1A1A] px-2.5 py-1.5 text-[11px] font-medium text-[#666666] hover:text-white sm:hidden"
                >
                  Reset Dismissed
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Scrollable Workspace */}
      <div
        ref={scrollContainerRef}
        className="no-scrollbar flex-1 overflow-x-hidden overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+5rem)]"
      >
        {showLanguageGate ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-4 py-8 sm:px-8">
            <form onSubmit={handleSaveLanguages} className="border border-[#1A1A1A] bg-[#000000] p-5 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold tracking-wider text-[#FF2A2A] uppercase">
                    Cinema Preferences
                  </p>
                  <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white sm:text-3xl">
                    Which cinema languages do you watch?
                  </h2>
                  <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#888888] sm:text-sm">
                    Rapid Backfill suggestions and Industry categories tailor strictly to your
                    selected languages so irrelevant regional titles never clutter your feed.
                  </p>
                </div>
              </div>

              {languageError && (
                <div className="mt-4 border border-rose-500 bg-[#000000] px-3.5 py-2 text-xs text-rose-300">
                  {languageError}
                </div>
              )}

              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = draftLanguages.includes(opt.code)
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => handleToggleDraftLanguage(opt.code)}
                      aria-pressed={selected}
                      className={`flex items-center justify-between border px-4 py-3 text-left transition-colors ${
                        selected
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#AAAAAA] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      <span className="text-xs font-semibold sm:text-sm">
                        {opt.language} <span className="text-[#666666]">·</span>{' '}
                        <span className={selected ? 'text-white' : 'text-[#888888]'}>
                          {opt.industry}
                        </span>
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
                          selected
                            ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
                            : 'border-[#2A2A2A] bg-[#000000] text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-6 border-t border-[#1A1A1A] pt-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-bold text-white">Preferred Genres (Optional)</p>
                  <span className="text-[11px] text-[#666666]">
                    {draftGenres.length === 0 ? 'All Genres' : `${draftGenres.length} selected`}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    aria-pressed={draftGenres.length === 0}
                    onClick={() => setDraftGenres([])}
                    className={`border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      draftGenres.length === 0
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                    }`}
                  >
                    All
                  </button>
                  {BACKFILL_GENRES.map((genre) => {
                    const selected = draftGenres.includes(genre.id)
                    return (
                      <button
                        key={genre.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => handleToggleDraftGenre(genre.id)}
                        className={`border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                        }`}
                      >
                        {genre.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1A1A] pt-5">
                {editingLanguages && preferredLanguages.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setEditingLanguages(false)}
                    className="border border-[#242424] px-4 py-2.5 text-xs font-semibold text-[#888888] hover:text-white"
                  >
                    Cancel
                  </button>
                ) : (
                <span className="text-[11px] text-[#666666]">
                  {draftLanguages.length} {draftLanguages.length === 1 ? 'language' : 'languages'}{' '}
                  selected · Editable anytime
                </span>
                )}

                <button
                  type="submit"
                  disabled={savingLanguages}
                  className="inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
                >
                  {savingLanguages ? (
                    <DeepCutLoader size={14} />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {editingLanguages && preferredLanguages.length > 0
                      ? 'Save Preferences'
                      : 'Save & Start Backfill'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        ) : showGenrePanel ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-4 py-8 sm:px-8">
            <form onSubmit={handleSaveGenres} className="border border-[#1A1A1A] bg-[#000000] p-5 sm:p-8">
              <div>
                <p className="font-mono text-[11px] font-semibold tracking-wider text-[#FF2A2A] uppercase">
                  Rapid Backfill Genres
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-extrabold text-white sm:text-3xl">
                  Filter feed by favorite genres
                </h2>
                <p className="mt-2 max-w-xl text-xs leading-relaxed text-[#888888] sm:text-sm">
                  Keep All selected for broad discovery across your languages, or pick specific
                  genres to tailor For You, All-Time Hits, and Industry feeds.
                </p>
              </div>

              {genreError && (
                <div className="mt-4 border border-rose-500 bg-[#000000] px-3.5 py-2 text-xs text-rose-300">
                  {genreError}
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-2">
                <button
                  type="button"
                  aria-pressed={draftGenres.length === 0}
                  onClick={() => {
                    setGenreError('')
                    setDraftGenres([])
                  }}
                  className={`border px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
                    draftGenres.length === 0
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  All
                </button>
                {BACKFILL_GENRES.map((genre) => {
                  const selected = draftGenres.includes(genre.id)
                  return (
                    <button
                      key={genre.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleToggleDraftGenre(genre.id)}
                      className={`inline-flex items-center gap-2 border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                        selected
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#AAAAAA] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      <span>{genre.label}</span>
                      {selected && <Check className="h-3.5 w-3.5 text-[#FF2A2A]" />}
                    </button>
                  )
                })}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1A1A] pt-5">
                <button
                  type="button"
                  onClick={() => setEditingGenres(false)}
                  className="border border-[#242424] px-4 py-2.5 text-xs font-semibold text-[#888888] hover:text-white"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={savingGenres}
                  className="inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-5 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
                >
                  {savingGenres ? (
                    <DeepCutLoader size={14} />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>Save Genres</span>
                </button>
              </div>
            </form>
          </div>
        ) : loadingInitial || (cards.length === 0 && (loadingMore || hasMore)) ? (
          <div className="mx-auto max-w-[1680px] px-4 pt-6 sm:px-8 lg:px-12">
            <div className="mb-5 flex justify-center py-2">
              <DeepCutLoader size={28} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {Array.from({ length: 12 }).map((_, idx) => (
                <div key={idx} className="border border-[#1A1A1A] bg-[#050505]">
                  <div className="aspect-[2/3] w-full animate-pulse bg-[#0E0E0E]" />
                  <div className="space-y-2 border-t border-[#1A1A1A] p-2.5">
                    <div className="h-3.5 w-3/4 animate-pulse bg-[#141414]" />
                    <div className="h-2.5 w-1/2 animate-pulse bg-[#101010]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : cards.length === 0 ? (
          <div className="mx-auto max-w-md px-4 pt-16 text-center">
            <div className="border border-[#1A1A1A] bg-[#000000] p-8">
              <p className="font-display text-lg font-bold text-white">
                You’ve cleared this feed
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#888888]">
                Every matching title here is already in your vault or dismissed. Switch filters,
                add more languages, or reset dismissed titles to revisit skipped cards.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {activeFilter !== 'For You' && (
                  <button
                    type="button"
                    onClick={() => setActiveFilter('For You')}
                    className="border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                  >
                    Back to For You
                  </button>
                )}
                {dismissedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetDismissed}
                    className="border border-[#242424] bg-[#000000] px-4 py-2 text-xs font-semibold text-white hover:border-[#FF2A2A]"
                  >
                    Reset Dismissed
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-[1680px] px-4 pt-5 sm:px-8 lg:px-12">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              <AnimatePresence initial={false}>
                {cards.map((item) => {
                  const mediaLabel = getMediaTypeLabel(item)
                  const subtitle = [item.releaseYear, mediaLabel].filter(Boolean).join(' · ')

                  return (
                    <motion.article
                      key={item.uid}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.2, ease: EASE }}
                      className="flex flex-col border border-[#1A1A1A] bg-[#000000]"
                    >
                      {/* Full-bleed 2:3 Poster */}
                      <div className="relative aspect-[2/3] w-full overflow-hidden bg-[#080808]">
                        {(() => {
                          const posterSources = buildOrderedArtworkSources(
                            [
                              item.posterUrl,
                              item.fallbackPosterUrl,
                              item.backdropCardUrl,
                              item.thumbFallback,
                            ],
                            'poster',
                            activeSection,
                            item
                          )
                          return (
                            <CinemaImage
                              src={posterSources[0] || null}
                              fallbackSrc={posterSources.slice(1)}
                              alt={item.title}
                              expectedOrientation="portrait"
                              className="h-full w-full"
                              imgClassName="object-cover"
                            />
                          )
                        })()}

                        {/* Top-right minimal icon actions: + Bucket List & × Dismiss */}
                        <div className="absolute top-2 right-2 z-10 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleBucketTap(item)}
                            aria-label={`Add ${item.title} to Bucket List`}
                            title="Add to Bucket List"
                            className="flex h-7 w-7 items-center justify-center border border-[#2A2A2A] bg-[#000000]/85 text-white transition-colors hover:border-emerald-400 hover:bg-emerald-500 hover:text-black"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDismissTap(item)}
                            aria-label={`Dismiss ${item.title}`}
                            title="Haven't seen / Dismiss"
                            className="flex h-7 w-7 items-center justify-center border border-[#2A2A2A] bg-[#000000]/85 text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:bg-[#FF2A2A] hover:text-white"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Title + Year · Media Type */}
                      <div className="border-t border-[#1A1A1A] px-2.5 py-2">
                        <h3 className="truncate text-xs font-bold text-white" title={item.title}>
                          {item.title}
                        </h3>
                        <p className="mt-0.5 truncate text-[11px] font-medium text-[#777777]">
                          {subtitle}
                        </p>
                      </div>

                      {/* Attached 4-Button Verdict Strip */}
                      <div className="mt-auto grid grid-cols-2 border-t border-[#1A1A1A] bg-[#000000]">
                        {RATING_TIERS.map((tier, idx) => {
                          const style = VERDICT_BUTTON_STYLES[tier.id] || VERDICT_BUTTON_STYLES.go_for_it
                          const borderClasses = `${idx % 2 === 0 ? 'border-r border-[#1A1A1A]' : ''} ${
                            idx < 2 ? 'border-b border-[#1A1A1A]' : ''
                          }`

                          return (
                            <button
                              key={tier.id}
                              type="button"
                              onClick={() => handleVerdictTap(item, tier)}
                              className={`flex items-center justify-center gap-1.5 px-1.5 py-2 text-[11px] font-semibold text-[#CCCCCC] transition-colors ${borderClasses} ${style.hoverClass}`}
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0"
                                style={{ backgroundColor: style.dot }}
                                aria-hidden="true"
                              />
                              <span className="truncate">{tier.label}</span>
                            </button>
                          )
                        })}
                      </div>
                    </motion.article>
                  )
                })}
              </AnimatePresence>
            </div>

            {/* Sentinel + Explicit Load More */}
            <div ref={sentinelRef} className="mt-6 flex flex-col items-center justify-center py-4">
              {loadingMore ? (
                <div className="inline-flex items-center gap-2 border border-[#1A1A1A] px-4 py-2 text-xs text-[#888888]">
                  <DeepCutLoader size={16} />
                  <span>Loading more recommendations…</span>
                </div>
              ) : hasMore ? (
                <button
                  type="button"
                  onClick={() => loadBatch({ reset: false })}
                  className="border border-[#242424] bg-[#000000] px-5 py-2.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                >
                  Load More
                </button>
              ) : (
                <p className="text-[11px] text-[#555555]">End of current recommendations</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Non-blocking Bottom Toast with Add Details */}
      <AnimatePresence>
        {actionToast && (
          <motion.div
            key={actionToast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 border border-[#FF2A2A] bg-[#000000] px-4 py-2.5 text-xs font-medium text-white sm:right-6 sm:left-auto"
          >
            <span className="truncate">{actionToast.text}</span>
            {actionToast.savedItem && (
              <button
                type="button"
                onClick={() => {
                  onOpenSavedDetails(actionToast.savedItem, actionToast.targetSection)
                  setActionToast(null)
                }}
                className="shrink-0 border border-[#FF2A2A] bg-[#140505] px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-[#FF2A2A]"
              >
                Add Details
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
