import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowUpNarrowWide,
  Clock,
  Coffee,
  Heart,
  ListMusic,
  PenLine,
  Plus,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import {
  buildCategoryGroups,
  deriveItemFacets,
  sortItemsByOrder,
  STUDIO_CATEGORIES,
} from '../utils/categorizer'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { RATING_TIERS } from '../utils/ratings'
import { ArchiveCard } from './ArchiveCard'
import { CarouselRow } from './CarouselRow'
import { CinemaImage } from './CinemaImage'
import { PlaylistEditorModal } from './PlaylistEditorModal'
import { ShareListModal } from './ShareListModal'
import { useBackHandler } from '../hooks/useBackHandler'

const EASE = [0.22, 1, 0.36, 1]
const ALL_TITLES_PAGE_SIZE = 24
const CATEGORY_GRID_PAGE_SIZE = 24
const INITIAL_ROW_COUNT = 8
const ROW_STEP = 6

const CATEGORY_SORT_OPTIONS = [
  { id: 'added', label: 'Added', icon: Clock },
  { id: 'newest', label: 'New → Old', icon: ArrowDownWideNarrow },
  { id: 'oldest', label: 'Old → New', icon: ArrowUpNarrowWide },
]

function toggleInList(list, value) {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]
}

function isAnimeItem(item) {
  const genresLower = (item.genres || []).map((g) => g.toLowerCase())
  return (
    item.source === 'anilist' ||
    genresLower.includes('anime') ||
    (item.customTags || []).some((t) => t.toLowerCase() === 'anime')
  )
}

function sortAllTitles(items, sortMode) {
  const list = [...items]
  if (sortMode === 'title_asc') {
    return list.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')))
  }
  if (sortMode === 'year_desc') {
    return sortItemsByOrder(list, 'newest')
  }
  return sortItemsByOrder(list, 'added')
}

export function CategoriesView({
  items,
  section = 'cinema',
  preferredLanguages = [],
  hallOfFameMode = 'favorites_or_perfect',
  initialFocus = null,
  playlists = [],
  onCreatePlaylist,
  onUpdatePlaylist,
  onDeletePlaylist,
  onCreateShareList,
  onToast,
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onToggleComfort,
  onLongPress,
  onOpenAdd,
}) {
  const isGames = section === 'games'
  const startInCategories = Boolean(
    initialFocus?.type && ['industry', 'studio', 'genre', 'franchise'].includes(initialFocus.type)
  )

  const [browseMode, setBrowseMode] = useState(() =>
    startInCategories ? 'categories' : 'all_titles'
  )

  // Full Archive ("All Titles") state
  const [quickFilter, setQuickFilter] = useState(() => initialFocus?.quickFilter || 'all')
  const [allVerdict, setAllVerdict] = useState('all')
  const [allMediaOrPlatform, setAllMediaOrPlatform] = useState('all')
  const [allSort, setAllSort] = useState(() => initialFocus?.allSort || 'recent')
  const [allVisibleCount, setAllVisibleCount] = useState(ALL_TITLES_PAGE_SIZE)
  const allSentinelRef = useRef(null)

  // Category-by-Category state
  const [selectedIndustries, setSelectedIndustries] = useState(() =>
    initialFocus?.type === 'industry' && initialFocus.name ? [initialFocus.name] : []
  )
  const [selectedGenres, setSelectedGenres] = useState(() =>
    initialFocus?.type === 'genre' && initialFocus.name ? [initialFocus.name] : []
  )
  const [selectedStudio, setSelectedStudio] = useState(() =>
    initialFocus?.type === 'studio' && initialFocus.name ? initialFocus.name : ''
  )
  const [selectedFranchise, setSelectedFranchise] = useState(() =>
    initialFocus?.type === 'franchise' && initialFocus.name ? initialFocus.name : ''
  )
  const [sortOrder, setSortOrder] = useState('added')
  const [visibleGridCount, setVisibleGridCount] = useState(CATEGORY_GRID_PAGE_SIZE)
  const [visibleRowCount, setVisibleRowCount] = useState(INITIAL_ROW_COUNT)
  const gridSentinelRef = useRef(null)
  const rowsSentinelRef = useRef(null)

  const [shareListTarget, setShareListTarget] = useState(null)
  const [playlistEditorTarget, setPlaylistEditorTarget] = useState(null)
  const [activePlaylistId, setActivePlaylistId] = useState(null)
  const [confirmDeletePlaylistId, setConfirmDeletePlaylistId] = useState(null)
  const [deletingPlaylistId, setDeletingPlaylistId] = useState(null)

  const sectionPlaylists = useMemo(
    () => (playlists || []).filter((p) => p.section === section),
    [playlists, section]
  )

  const itemsById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items])

  const resolvedPlaylists = useMemo(
    () =>
      sectionPlaylists.map((pl) => ({
        ...pl,
        resolvedItems: (pl.itemIds || []).map((id) => itemsById.get(id)).filter(Boolean),
      })),
    [sectionPlaylists, itemsById]
  )

  const activePlaylist = useMemo(
    () =>
      activePlaylistId
        ? resolvedPlaylists.find((pl) => pl.id === activePlaylistId) || null
        : null,
    [activePlaylistId, resolvedPlaylists]
  )

  const effectiveLanguages = useMemo(
    () => (isGames ? [] : preferredLanguages),
    [isGames, preferredLanguages]
  )

  const availablePlatforms = useMemo(() => {
    if (!isGames) return []
    const set = new Set()
    for (const item of items) {
      for (const plat of item.platforms || []) {
        set.add(plat)
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [items, isGames])

  const allFilteredItems = useMemo(() => {
    const filtered = items.filter((item) => {
      if (quickFilter === 'comfort' && !item.isComfort) return false
      if (quickFilter === 'hall_of_fame') {
        const matchesHof =
          hallOfFameMode === 'manual_favorites'
            ? Boolean(item.isFavorite)
            : Boolean(item.isFavorite || item.ratingTier === 'perfect')
        if (!matchesHof) return false
      }
      if (allVerdict !== 'all' && item.ratingTier !== allVerdict) return false

      if (allMediaOrPlatform !== 'all') {
        if (isGames) {
          if (!(item.platforms || []).includes(allMediaOrPlatform)) return false
        } else if (allMediaOrPlatform === 'anime') {
          if (!isAnimeItem(item)) return false
        } else if (allMediaOrPlatform === 'movie') {
          if (item.mediaType !== 'movie' || isAnimeItem(item)) return false
        } else if (allMediaOrPlatform === 'tv') {
          if (item.mediaType !== 'tv' || isAnimeItem(item)) return false
        }
      }

      return true
    })

    return sortAllTitles(filtered, allSort)
  }, [items, quickFilter, hallOfFameMode, allVerdict, allMediaOrPlatform, allSort, isGames])

  const effectiveAllCount = Math.min(allVisibleCount, allFilteredItems.length)
  const visibleAllItems = useMemo(
    () => allFilteredItems.slice(0, effectiveAllCount),
    [allFilteredItems, effectiveAllCount]
  )
  const hasMoreAll = effectiveAllCount < allFilteredItems.length

  useEffect(() => {
    if (browseMode !== 'all_titles' || !hasMoreAll) return undefined
    const el = allSentinelRef.current
    if (!el) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setAllVisibleCount((prev) => prev + ALL_TITLES_PAGE_SIZE)
        }
      },
      { rootMargin: '240px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [browseMode, hasMoreAll, allFilteredItems.length])

  const itemFacetsMap = useMemo(() => {
    const map = new Map()
    for (const item of items) {
      map.set(item.id, deriveItemFacets(item, effectiveLanguages))
    }
    return map
  }, [items, effectiveLanguages])

  const groups = useMemo(
    () => buildCategoryGroups(items, effectiveLanguages, sortOrder),
    [items, effectiveLanguages, sortOrder]
  )

  const industryGroups = useMemo(
    () => (isGames ? [] : groups.filter((g) => g.isIndustry)),
    [groups, isGames]
  )

  const studioGroups = useMemo(() => {
    const map = new Map(groups.filter((g) => g.isStudio).map((g) => [g.name, g]))
    if (isGames) {
      return Array.from(map.values()).sort(
        (a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)
      )
    }
    return STUDIO_CATEGORIES.map(
      (name) =>
        map.get(name) || {
          name,
          isIndustry: false,
          isStudio: true,
          isFranchise: false,
          isPreferredIndustry: false,
          items: [],
        }
    )
  }, [groups, isGames])

  const franchiseGroups = useMemo(
    () =>
      groups
        .filter((g) => g.isFranchise)
        .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)),
    [groups]
  )

  const genreGroups = useMemo(
    () => groups.filter((g) => !g.isIndustry && !g.isStudio && !g.isFranchise),
    [groups]
  )

  const hasActiveCategoryFilters =
    selectedIndustries.length > 0 ||
    selectedGenres.length > 0 ||
    Boolean(selectedStudio) ||
    Boolean(selectedFranchise)

  const filteredCategoryItems = useMemo(() => {
    if (!hasActiveCategoryFilters) return []
    const matching = items.filter((item) => {
      const facets = itemFacetsMap.get(item.id)
      if (!facets) return false

      if (selectedIndustries.length > 0) {
        const matchesIndustry = facets.industries.some((ind) => selectedIndustries.includes(ind))
        if (!matchesIndustry) return false
      }

      if (selectedGenres.length > 0) {
        const matchesAllGenres = selectedGenres.every((genre) => facets.genres.includes(genre))
        if (!matchesAllGenres) return false
      }

      if (selectedStudio && !facets.studios.includes(selectedStudio)) {
        return false
      }

      if (selectedFranchise && !facets.franchises.includes(selectedFranchise)) {
        return false
      }

      return true
    })

    return sortItemsByOrder(matching, sortOrder)
  }, [
    hasActiveCategoryFilters,
    items,
    itemFacetsMap,
    selectedIndustries,
    selectedGenres,
    selectedStudio,
    selectedFranchise,
    sortOrder,
  ])

  const activeFilterSummary = useMemo(() => {
    const parts = []
    if (selectedIndustries.length > 0) parts.push(selectedIndustries.join(' + '))
    if (selectedGenres.length > 0) parts.push(selectedGenres.join(' + '))
    if (selectedStudio) parts.push(selectedStudio)
    if (selectedFranchise) parts.push(selectedFranchise)
    return parts.join(' · ')
  }, [selectedIndustries, selectedGenres, selectedStudio, selectedFranchise])

  const clearAllCategoryFilters = () => {
    setSelectedIndustries([])
    setSelectedGenres([])
    setSelectedStudio('')
    setSelectedFranchise('')
    setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
  }

  useBackHandler(
    browseMode === 'categories' && !startInCategories && !hasActiveCategoryFilters && !activePlaylistId,
    () => setBrowseMode('all_titles'),
    12
  )
  useBackHandler(
    browseMode === 'categories' && hasActiveCategoryFilters,
    clearAllCategoryFilters,
    14
  )
  useBackHandler(Boolean(activePlaylistId), () => setActivePlaylistId(null), 16)
  useBackHandler(Boolean(playlistEditorTarget), () => setPlaylistEditorTarget(null), 40)
  useBackHandler(Boolean(shareListTarget), () => setShareListTarget(null), 40)

  const resetAllTitlesFilters = () => {
    setQuickFilter('all')
    setAllVerdict('all')
    setAllMediaOrPlatform('all')
    setAllSort('recent')
    setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
  }

  const effectiveGridCount = Math.min(visibleGridCount, filteredCategoryItems.length)
  const visibleFilteredItems = useMemo(
    () => filteredCategoryItems.slice(0, effectiveGridCount),
    [filteredCategoryItems, effectiveGridCount]
  )
  const hasMoreGrid = effectiveGridCount < filteredCategoryItems.length

  const effectiveRowCount = Math.min(visibleRowCount, groups.length)
  const visibleGroups = useMemo(
    () => groups.slice(0, effectiveRowCount),
    [groups, effectiveRowCount]
  )
  const hasMoreRows = !hasActiveCategoryFilters && effectiveRowCount < groups.length

  useEffect(() => {
    if (browseMode !== 'categories' || !hasActiveCategoryFilters || !hasMoreGrid) return undefined
    const el = gridSentinelRef.current
    if (!el) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleGridCount((prev) => prev + CATEGORY_GRID_PAGE_SIZE)
        }
      },
      { rootMargin: '240px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [browseMode, hasActiveCategoryFilters, hasMoreGrid, filteredCategoryItems.length])

  useEffect(() => {
    if (browseMode !== 'categories' || hasActiveCategoryFilters || !hasMoreRows) return undefined
    const el = rowsSentinelRef.current
    if (!el) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleRowCount((prev) => prev + ROW_STEP)
        }
      },
      { rootMargin: '240px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [browseMode, hasActiveCategoryFilters, hasMoreRows, groups.length])

  const openGroupFilter = (group) => {
    clearAllCategoryFilters()
    setBrowseMode('categories')
    if (group.isIndustry) setSelectedIndustries([group.name])
    else if (group.isStudio) setSelectedStudio(group.name)
    else if (group.isFranchise) setSelectedFranchise(group.name)
    else setSelectedGenres([group.name])
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const handleSavePlaylist = async ({ id, name, itemIds }) => {
    if (id) {
      await onUpdatePlaylist?.(id, { name, itemIds })
    } else {
      const created = await onCreatePlaylist?.({ section, name, itemIds })
      if (created?.id) setActivePlaylistId(created.id)
    }
  }

  const handleConfirmDeletePlaylist = async (playlistId) => {
    if (deletingPlaylistId) return
    setDeletingPlaylistId(playlistId)
    try {
      await onDeletePlaylist?.(playlistId)
      if (activePlaylistId === playlistId) setActivePlaylistId(null)
      setConfirmDeletePlaylistId(null)
    } catch (err) {
      onToast?.(err?.message || 'Could not delete playlist.')
    } finally {
      setDeletingPlaylistId(null)
    }
  }

  if (items.length === 0 && sectionPlaylists.length === 0) {
    return (
      <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+6rem)] text-center sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+7rem)] lg:px-12">
        <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
          <p className="font-display text-xl font-bold text-white">No entries yet</p>
          <p className="mt-2 text-xs text-[#888888]">
            {isGames
              ? 'Games you add are automatically organized into your Full Archive, genres, studios, and franchises.'
              : 'Titles you add are automatically organized into your Full Archive, languages, genres, studios, and franchises.'}
          </p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
          >
            {isGames ? 'Add Game' : 'Add Title'}
          </button>
        </div>
      </section>
    )
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE }}
      className="pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:pt-[calc(env(safe-area-inset-top)+6rem)]"
    >
      {/* Mode Switcher Header */}
      <div className="mx-auto max-w-[1680px] border-b border-[#1A1A1A] px-4 pb-4 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              {browseMode === 'all_titles'
                ? 'All Titles'
                : browseMode === 'playlists'
                  ? 'Playlists'
                  : 'Categories'}
            </h1>
            <p className="mt-1 text-xs text-[#888888] sm:text-sm">
              {browseMode === 'all_titles'
                ? `${allFilteredItems.length} of ${items.length} ${
                    isGames ? 'games' : 'titles'
                  } in your vault`
                : browseMode === 'playlists'
                  ? 'Optional custom collections — share any playlist with a single link'
                  : isGames
                    ? 'Filter by game genre, studio, franchise, and release year'
                    : 'Combine languages, genres, studios, franchises, and release year'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Browse mode"
            className="no-scrollbar flex max-w-full overflow-x-auto border border-[#1A1A1A] bg-[#000000]"
          >
            {[
              { id: 'all_titles', label: `All Titles (${items.length})` },
              { id: 'categories', label: `By Category (${groups.length})` },
              {
                id: 'playlists',
                label:
                  sectionPlaylists.length > 0
                    ? `Playlists (${sectionPlaylists.length})`
                    : 'Playlists',
              },
            ].map((modeOpt) => {
              const active = browseMode === modeOpt.id
              return (
                <button
                  key={modeOpt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setBrowseMode(modeOpt.id)
                    if (modeOpt.id !== 'playlists') {
                      setActivePlaylistId(null)
                      setConfirmDeletePlaylistId(null)
                    }
                  }}
                  className={`shrink-0 whitespace-nowrap border-r border-[#1A1A1A] px-3 py-1.5 text-xs font-semibold transition-colors last:border-r-0 ${
                    active
                      ? 'bg-[#FF2A2A] text-white'
                      : 'bg-[#000000] text-[#888888] hover:text-white'
                  }`}
                >
                  {modeOpt.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {browseMode === 'all_titles' ? (
        <>
          {/* Sticky Flat-2D Full Archive Filter/Sort Toolbar */}
          <div className="sticky top-[calc(env(safe-area-inset-top)+3.5rem)] z-30 border-b border-[#1A1A1A] bg-[#000000]/96 sm:top-[calc(env(safe-area-inset-top)+4.375rem)]">
            <div className="mx-auto max-w-[1680px] space-y-2 px-4 py-2.5 sm:space-y-2.5 sm:px-8 sm:py-3 lg:px-12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Quick Filter Pills */}
                <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain sm:flex-wrap sm:overflow-visible">
                  {[
                    { id: 'all', label: 'All', Icon: null },
                    {
                      id: 'comfort',
                      label: isGames ? 'Comfort & Replayables' : 'Comfort Space',
                      Icon: Coffee,
                    },
                    { id: 'hall_of_fame', label: 'Hall of Fame', Icon: Heart },
                  ].map((pill) => {
                    const active = quickFilter === pill.id
                    const Icon = pill.Icon
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setQuickFilter(pill.id)
                          setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#AAAAAA] hover:border-[#333333] hover:text-white'
                        }`}
                      >
                        {Icon && <Icon className="h-3 w-3 shrink-0" />}
                        <span>{pill.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Sort Selector */}
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="full-archive-sort"
                    className="font-mono text-[10px] tracking-wider text-[#666666] uppercase"
                  >
                    Sort
                  </label>
                  <select
                    id="full-archive-sort"
                    value={allSort}
                    onChange={(e) => {
                      setAllSort(e.target.value)
                      setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
                    }}
                    className="border border-[#242424] bg-[#000000] px-2.5 py-1 text-base font-medium text-white focus:border-[#FF2A2A] focus:outline-none sm:text-xs"
                  >
                    <option value="recent">Recently Added</option>
                    <option value="year_desc">Release Year (Newest)</option>
                    <option value="title_asc">Title (A–Z)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-2 border-t border-[#141414] pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                {/* Verdict Filter */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain sm:flex-wrap sm:overflow-visible">
                  <button
                    type="button"
                    aria-pressed={allVerdict === 'all'}
                    onClick={() => {
                      setAllVerdict('all')
                      setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
                    }}
                    className={`shrink-0 whitespace-nowrap border px-2 py-1 text-[11px] font-medium transition-colors ${
                      allVerdict === 'all'
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                    }`}
                  >
                    All Verdicts
                  </button>
                  {RATING_TIERS.map((tier) => {
                    const active = allVerdict === tier.id
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setAllVerdict(tier.id)
                          setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                        <span>{tier.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Media Type / Platform Filter */}
                <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto overscroll-x-contain sm:flex-wrap sm:overflow-visible">
                  {(isGames
                    ? [
                        { id: 'all', label: 'All Platforms' },
                        ...availablePlatforms.map((p) => ({ id: p, label: p })),
                      ]
                    : [
                        { id: 'all', label: 'All Types' },
                        { id: 'movie', label: 'Movies' },
                        { id: 'tv', label: 'TV Shows' },
                        { id: 'anime', label: 'Anime' },
                      ]
                  ).map((opt) => {
                    const active = allMediaOrPlatform === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          setAllMediaOrPlatform(opt.id)
                          setAllVisibleCount(ALL_TITLES_PAGE_SIZE)
                        }}
                        className={`shrink-0 whitespace-nowrap border px-2 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-[1680px] px-4 pt-6 sm:px-8 lg:px-12">
            {allFilteredItems.length === 0 ? (
              <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center">
                <p className="font-display text-base font-bold text-white">No matching titles</p>
                <p className="mt-1.5 text-xs text-[#888888]">
                  Try clearing one of your quick, verdict, or media type filters.
                </p>
                <button
                  type="button"
                  onClick={resetAllTitlesFilters}
                  className="mt-4 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                  {visibleAllItems.map((item) => (
                    <ArchiveCard
                      key={`all-${item.id}`}
                      item={item}
                      gridMode
                      onOpenDetails={onOpenDetails}
                      onEditNote={onEditNote}
                      onPinToHero={onPinToHero}
                      onToggleFavorite={onToggleFavorite}
                      onToggleComfort={onToggleComfort}
                      onLongPress={onLongPress}
                    />
                  ))}
                </div>

                {hasMoreAll && (
                  <div className="mt-8 flex flex-col items-center justify-center gap-2 border-t border-[#141414] py-5">
                    <p className="font-mono text-[11px] text-[#777777]">
                      Showing {effectiveAllCount} of {allFilteredItems.length}
                    </p>
                    <button
                      type="button"
                      onClick={() => setAllVisibleCount((prev) => prev + ALL_TITLES_PAGE_SIZE)}
                      className="border border-[#242424] bg-[#000000] px-5 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                    >
                      Load More ({allFilteredItems.length - effectiveAllCount} remaining)
                    </button>
                    <div ref={allSentinelRef} className="h-px w-full" aria-hidden="true" />
                  </div>
                )}
              </>
            )}
          </div>
        </>
      ) : browseMode === 'categories' ? (
        <>
          <div className="mx-auto max-w-[1680px] border-b border-[#1A1A1A] px-4 py-4 sm:px-8 lg:px-12">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Sort by release year"
                className="flex border border-[#1A1A1A] bg-[#000000]"
              >
                {CATEGORY_SORT_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const active = sortOrder === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortOrder(opt.id)
                        setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                        setVisibleRowCount(INITIAL_ROW_COUNT)
                      }}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1 border-r border-[#1A1A1A] px-2.5 py-1.5 text-[11px] font-semibold transition-colors last:border-r-0 ${
                        active
                          ? 'bg-[#FF2A2A] text-white'
                          : 'bg-[#000000] text-[#888888] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3 w-3 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>

              {hasActiveCategoryFilters && (
                <button
                  type="button"
                  onClick={clearAllCategoryFilters}
                  className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                >
                  <X className="h-3 w-3 text-[#FF2A2A]" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {!isGames && industryGroups.length > 0 && (
              <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain border-t border-[#141414] pt-3 sm:flex-wrap sm:overflow-visible">
                <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
                  Languages
                </span>
                <button
                  type="button"
                  aria-pressed={selectedIndustries.length === 0}
                  onClick={() => {
                    setSelectedIndustries([])
                    setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                  }}
                  className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedIndustries.length === 0
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  All
                </button>
                {industryGroups.map((group) => {
                  const active = selectedIndustries.includes(group.name)
                  return (
                    <button
                      key={group.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedIndustries((prev) => toggleInList(prev, group.name))
                        setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                      }}
                      className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      {group.name} ({group.items.length})
                    </button>
                  )
                })}
              </div>
            )}

            {genreGroups.length > 0 && (
              <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain border-t border-[#141414] pt-3 sm:flex-wrap sm:overflow-visible">
                <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
                  Genres
                </span>
                {genreGroups.map((group) => {
                  const active = selectedGenres.includes(group.name)
                  return (
                    <button
                      key={group.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedGenres((prev) => toggleInList(prev, group.name))
                        setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                      }}
                      className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      {group.name} ({group.items.length})
                    </button>
                  )
                })}
              </div>
            )}

            {studioGroups.length > 0 && (
              <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain border-t border-[#141414] pt-3 sm:flex-wrap sm:overflow-visible">
                <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
                  Studios
                </span>
                {studioGroups.map((studio) => {
                  const active = selectedStudio === studio.name
                  return (
                    <button
                      key={studio.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedStudio((prev) => (prev === studio.name ? '' : studio.name))
                        setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                      }}
                      className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      {studio.name} ({studio.items.length})
                    </button>
                  )
                })}
              </div>
            )}

            {franchiseGroups.length > 0 && (
              <div className="no-scrollbar mt-3 flex flex-nowrap items-center gap-1.5 overflow-x-auto overscroll-x-contain border-t border-[#141414] pt-3 sm:flex-wrap sm:overflow-visible">
                <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
                  Franchises
                </span>
                {franchiseGroups.map((franchise) => {
                  const active = selectedFranchise === franchise.name
                  return (
                    <button
                      key={franchise.name}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSelectedFranchise((prev) =>
                          prev === franchise.name ? '' : franchise.name
                        )
                        setVisibleGridCount(CATEGORY_GRID_PAGE_SIZE)
                      }}
                      className={`shrink-0 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      {franchise.name} ({franchise.items.length})
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {hasActiveCategoryFilters ? (
            <div className="mx-auto max-w-[1680px] px-4 pt-8 sm:px-8 lg:px-12">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {activeFilterSummary}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#777777]">
                    {filteredCategoryItems.length}{' '}
                    {filteredCategoryItems.length === 1 ? 'title' : 'titles'}
                    {sortOrder !== 'added' &&
                      ` · ${sortOrder === 'newest' ? 'Newest to Oldest' : 'Oldest to Newest'}`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {filteredCategoryItems.length > 0 && onCreateShareList && (
                    <button
                      type="button"
                      onClick={() =>
                        setShareListTarget({
                          title: activeFilterSummary,
                          items: filteredCategoryItems,
                        })
                      }
                      className="inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[#FF2A2A]" />
                      <span>Share List</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={clearAllCategoryFilters}
                    className="text-xs font-medium text-[#888888] hover:text-white"
                  >
                    Show all categories
                  </button>
                </div>
              </div>

              {filteredCategoryItems.length === 0 ? (
                <div className="border border-[#1A1A1A] bg-[#000000] p-8 text-center">
                  <p className="font-display text-base font-bold text-white">
                    No titles match this combination
                  </p>
                  <p className="mt-1.5 text-xs text-[#888888]">
                    Try removing one of the selected language, genre, studio, or franchise filters.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllCategoryFilters}
                    className="mt-4 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                  >
                    Clear Filters
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                    {visibleFilteredItems.map((item) => (
                      <ArchiveCard
                        key={`filtered-${item.id}`}
                        item={item}
                        gridMode
                        onOpenDetails={onOpenDetails}
                        onEditNote={onEditNote}
                        onPinToHero={onPinToHero}
                        onToggleFavorite={onToggleFavorite}
                        onToggleComfort={onToggleComfort}
                        onLongPress={onLongPress}
                      />
                    ))}
                  </div>

                  {hasMoreGrid && (
                    <div className="mt-8 flex flex-col items-center justify-center gap-2 border-t border-[#141414] py-5">
                      <p className="font-mono text-[11px] text-[#777777]">
                        Showing {effectiveGridCount} of {filteredCategoryItems.length}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleGridCount((prev) => prev + CATEGORY_GRID_PAGE_SIZE)
                        }
                        className="border border-[#242424] bg-[#000000] px-5 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                      >
                        Load More ({filteredCategoryItems.length - effectiveGridCount} remaining)
                      </button>
                      <div ref={gridSentinelRef} className="h-px w-full" aria-hidden="true" />
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="mt-8 space-y-10 sm:space-y-12">
              {visibleGroups.map((group) => (
                <CarouselRow
                  key={group.name}
                  title={group.name}
                  items={group.items}
                  maxItems={14}
                  onViewMore={() => openGroupFilter(group)}
                  onShareRow={
                    onCreateShareList
                      ? () => setShareListTarget({ title: group.name, items: group.items })
                      : null
                  }
                  onOpenDetails={onOpenDetails}
                  onEditNote={onEditNote}
                  onPinToHero={onPinToHero}
                  onToggleFavorite={onToggleFavorite}
                  onToggleComfort={onToggleComfort}
                  onLongPress={onLongPress}
                />
              ))}
              {hasMoreRows && (
                <div className="flex flex-col items-center justify-center gap-2 border-t border-[#141414] py-5">
                  <p className="font-mono text-[11px] text-[#777777]">
                    Showing {effectiveRowCount} of {groups.length} categories
                  </p>
                  <button
                    type="button"
                    onClick={() => setVisibleRowCount((prev) => prev + ROW_STEP)}
                    className="border border-[#242424] bg-[#000000] px-5 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    Load More Categories ({groups.length - effectiveRowCount} remaining)
                  </button>
                  <div ref={rowsSentinelRef} className="h-px w-full" aria-hidden="true" />
                </div>
              )}
            </div>
          )}
        </>
      ) : null}

      {browseMode === 'playlists' && (
        <div className="mx-auto max-w-[1680px] px-4 pt-6 sm:px-8 lg:px-12">
          {activePlaylist ? (
            <div>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-[#1A1A1A] pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActivePlaylistId(null)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#242424] bg-[#000000] text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                    aria-label="Back to playlists"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-xl font-bold text-white">
                      {activePlaylist.name}
                    </h2>
                    <p className="text-xs text-[#777777]">
                      {activePlaylist.resolvedItems.length}{' '}
                      {activePlaylist.resolvedItems.length === 1 ? 'title' : 'titles'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activePlaylist.resolvedItems.length > 0 && onCreateShareList && (
                    <button
                      type="button"
                      onClick={() =>
                        setShareListTarget({
                          title: activePlaylist.name,
                          items: activePlaylist.resolvedItems,
                        })
                      }
                      className="inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[#FF2A2A]" />
                      <span>Share List</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPlaylistEditorTarget(activePlaylist)}
                    className="inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </button>
                </div>
              </div>

              {activePlaylist.resolvedItems.length === 0 ? (
                <div className="border border-[#1A1A1A] bg-[#000000] p-8 text-center">
                  <p className="font-display text-base font-bold text-white">
                    This playlist is empty
                  </p>
                  <p className="mt-1 text-xs text-[#888888]">
                    Edit this playlist to add titles from your archive.
                  </p>
                  <button
                    type="button"
                    onClick={() => setPlaylistEditorTarget(activePlaylist)}
                    className="mt-4 inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                  >
                    <PenLine className="h-3.5 w-3.5" />
                    <span>Edit Titles</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                  {activePlaylist.resolvedItems.map((item) => (
                    <ArchiveCard
                      key={`playlist-${activePlaylist.id}-${item.id}`}
                      item={item}
                      gridMode
                      onOpenDetails={onOpenDetails}
                      onEditNote={onEditNote}
                      onPinToHero={onPinToHero}
                      onToggleFavorite={onToggleFavorite}
                      onToggleComfort={onToggleComfort}
                      onLongPress={onLongPress}
                    />
                  ))}
                </div>
              )}
            </div>
          ) : resolvedPlaylists.length === 0 ? (
            <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center">
              <ListMusic className="mx-auto mb-3 h-8 w-8 text-[#555555]" />
              <p className="font-display text-lg font-bold text-white">No playlists yet</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#888888]">
                Create an optional personal playlist to group favorite picks or build a shareable
                recommendation list.
              </p>
              <button
                type="button"
                onClick={() => setPlaylistEditorTarget({ name: '', itemIds: [] })}
                className="mt-5 inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create Playlist</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-[#777777] uppercase">
                  {resolvedPlaylists.length}{' '}
                  {resolvedPlaylists.length === 1 ? 'PLAYLIST' : 'PLAYLISTS'}
                </p>
                <button
                  type="button"
                  onClick={() => setPlaylistEditorTarget({ name: '', itemIds: [] })}
                  className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create Playlist</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {resolvedPlaylists.map((pl) => {
                  const previewItems = pl.resolvedItems.slice(0, 4)
                  const isConfirmingDelete = confirmDeletePlaylistId === pl.id

                  return (
                    <div
                      key={pl.id}
                      className="flex flex-col justify-between border border-[#1A1A1A] bg-[#000000] p-4 transition-colors hover:border-[#2E2E2E]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActivePlaylistId(pl.id)
                          window.scrollTo({ top: 0, behavior: 'auto' })
                        }}
                        className="group text-left"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="truncate font-display text-base font-bold text-white group-hover:text-[#FF2A2A]">
                            {pl.name}
                          </h3>
                          <span className="shrink-0 font-mono text-[11px] text-[#777777]">
                            {pl.resolvedItems.length}{' '}
                            {pl.resolvedItems.length === 1 ? 'title' : 'titles'}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-4 gap-1.5">
                          {previewItems.length > 0 ? (
                            previewItems.map((entry) => {
                              const thumbSources = buildOrderedArtworkSources(
                                [entry.posterUrl, entry.backdropCardUrl],
                                'poster',
                                section,
                                entry
                              )
                              return (
                                <div
                                  key={entry.id}
                                  className="aspect-[2/3] overflow-hidden border border-[#1A1A1A] bg-[#050505]"
                                >
                                  <CinemaImage
                                    src={thumbSources[0] || null}
                                    fallbackSrc={thumbSources.slice(1)}
                                    alt={entry.title}
                                    expectedOrientation="portrait"
                                    className="h-full w-full"
                                  />
                                </div>
                              )
                            })
                          ) : (
                            <div className="col-span-4 flex aspect-[8/3] items-center justify-center border border-[#141414] bg-[#050505] text-[11px] text-[#555555]">
                              Empty playlist
                            </div>
                          )}
                        </div>
                      </button>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#141414] pt-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActivePlaylistId(pl.id)
                              window.scrollTo({ top: 0, behavior: 'auto' })
                            }}
                            className="border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:border-[#FF2A2A]"
                          >
                            Open
                          </button>
                          {pl.resolvedItems.length > 0 && onCreateShareList && (
                            <button
                              type="button"
                              onClick={() =>
                                setShareListTarget({
                                  title: pl.name,
                                  items: pl.resolvedItems,
                                })
                              }
                              className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                            >
                              <Share2 className="h-3 w-3 text-[#FF2A2A]" />
                              <span>Share List</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPlaylistEditorTarget(pl)}
                            aria-label={`Edit ${pl.name}`}
                            className="flex h-8 w-8 items-center justify-center border border-[#242424] bg-[#000000] text-[#999999] transition-colors hover:border-[#FF2A2A] hover:text-white"
                          >
                            <PenLine className="h-3.5 w-3.5" />
                          </button>

                          {!isConfirmingDelete ? (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePlaylistId(pl.id)}
                              aria-label={`Delete ${pl.name}`}
                              className="flex h-8 w-8 items-center justify-center border border-[#242424] bg-[#000000] text-[#777777] transition-colors hover:border-[#FF2A2A] hover:text-[#FF8A8A]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingPlaylistId === pl.id}
                                onClick={() => handleConfirmDeletePlaylist(pl.id)}
                                className="border border-[#FF2A2A] bg-[#E50914] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#FF2A2A] disabled:opacity-50"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlaylistId(null)}
                                className="border border-[#242424] px-2.5 py-1.5 text-[11px] text-[#B3B3B3] hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {shareListTarget && onCreateShareList && (
          <ShareListModal
            section={section}
            initialTitle={shareListTarget.title}
            items={shareListTarget.items}
            onCreateShareList={onCreateShareList}
            onClose={() => setShareListTarget(null)}
            onToast={onToast}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {playlistEditorTarget && (
          <PlaylistEditorModal
            section={section}
            items={items}
            initialPlaylist={playlistEditorTarget.id ? playlistEditorTarget : null}
            onSave={handleSavePlaylist}
            onClose={() => setPlaylistEditorTarget(null)}
          />
        )}
      </AnimatePresence>
    </motion.section>
  )
}
