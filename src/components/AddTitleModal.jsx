import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Film,
  Gamepad2,
  Heart,
  Loader2,
  Pin,
  Plus,
  Search,
  Tv,
  X,
} from 'lucide-react'
import { enrichGameMetadata, fetchGameDetails, searchGames } from '../services/gameApi'
import { enrichTitleMetadata, fetchTitleDetails, searchTitles } from '../services/mediaApi'
import { CinemaImage } from './CinemaImage'
import { VerdictSelector } from './VerdictSelector'

const EASE = [0.22, 1, 0.36, 1]
const GAME_PLATFORM_OPTIONS = ['PC', 'PS5', 'Xbox Series X|S', 'PS4', 'Xbox One', 'Switch']

export function AddTitleModal({
  section = 'cinema',
  initialBucketMode = false,
  settings,
  existingIds,
  onClose,
  onSaveTitle,
  onSaveBucketList,
  onOpenSettings,
}) {
  const isGames = section === 'games'
  const [mode, setMode] = useState('search')
  const [searchScope, setSearchScope] = useState('all')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState([])
  const [errorMsg, setErrorMsg] = useState('')

  const [selectedDetail, setSelectedDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [savingEntry, setSavingEntry] = useState(false)
  const [showMoreOptions, setShowMoreOptions] = useState(false)
  const [saveToBucket, setSaveToBucket] = useState(initialBucketMode)

  const [ratingTier, setRatingTier] = useState('go_for_it')
  const [dateWatched, setDateWatched] = useState('')
  const [memoryNote, setMemoryNote] = useState('')
  const [customTags, setCustomTags] = useState([])
  const [tagInput, setTagInput] = useState('')
  const [isFavorite, setIsFavorite] = useState(false)
  const [isPinnedHero, setIsPinnedHero] = useState(false)

  const [manualTitle, setManualTitle] = useState('')
  const [manualYear, setManualYear] = useState(() => String(new Date().getFullYear()))
  const [manualCert, setManualCert] = useState('')
  const [manualType, setManualType] = useState(isGames ? 'game' : 'movie')
  const [manualPlatforms, setManualPlatforms] = useState(['PC'])
  const [manualRuntime, setManualRuntime] = useState('')
  const [manualGenres, setManualGenres] = useState('')
  const [manualPosterUrl, setManualPosterUrl] = useState('')
  const [manualBackdropUrl, setManualBackdropUrl] = useState('')
  const [manualOverview, setManualOverview] = useState('')

  const searchInputRef = useRef(null)
  const [viewportBox, setViewportBox] = useState(null)

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    searchInputRef.current?.focus({ preventScroll: true })

    const vv = window.visualViewport
    const syncViewport = () => {
      if (!vv) return
      setViewportBox({
        height: Math.round(vv.height),
        offsetTop: Math.round(vv.offsetTop),
      })
    }
    if (vv) {
      syncViewport()
      vv.addEventListener('resize', syncViewport)
      vv.addEventListener('scroll', syncViewport)
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
      if (vv) {
        vv.removeEventListener('resize', syncViewport)
        vv.removeEventListener('scroll', syncViewport)
      }
    }
  }, [onClose])

  const handleQueryChange = (nextQuery) => {
    setQuery(nextQuery)
    if (!nextQuery.trim()) {
      setResults([])
      setErrorMsg('')
      setSearching(false)
      return
    }
    setSearching(true)
    setErrorMsg('')
  }

  useEffect(() => {
    if (mode !== 'search') return
    const trimmed = query.trim()
    if (!trimmed) return

    let cancelled = false

    const timer = setTimeout(async () => {
      try {
        const res = isGames
          ? await searchGames(trimmed, settings)
          : await searchTitles(trimmed, settings, searchScope)
        if (cancelled) return
        setResults(res.results)
      } catch (err) {
        if (cancelled) return
        setResults([])
        setErrorMsg(err?.message || 'Failed to search titles.')
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 350)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [query, settings, mode, searchScope, isGames])

  const handleSelectResult = async (preview) => {
    setLoadingDetail(true)
    setErrorMsg('')
    try {
      const full = isGames
        ? await fetchGameDetails(preview, settings)
        : await fetchTitleDetails(preview, settings)
      setSelectedDetail(full)
    } catch (err) {
      setErrorMsg(err?.message || 'Could not load full details for that title.')
    } finally {
      setLoadingDetail(false)
    }
  }

  const handleAddTag = () => {
    const cleaned = tagInput.trim()
    if (!cleaned) return
    if (!customTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setCustomTags((prev) => [...prev, cleaned])
    }
    setTagInput('')
  }

  const handleSubmitSelected = async (e) => {
    e.preventDefault()
    if (!selectedDetail || savingEntry) return
    setSavingEntry(true)
    const pending = tagInput.trim()
    const finalTags =
      pending && !customTags.some((t) => t.toLowerCase() === pending.toLowerCase())
        ? [...customTags, pending]
        : customTags

    let itemToSave = {
      ...selectedDetail,
      ratingTier,
      dateWatched,
      memoryNote: memoryNote.trim(),
      customTags: finalTags,
      isFavorite,
      isPinnedHero,
      addedAt: Date.now(),
    }

    if (!itemToSave.posterUrl || !itemToSave.backdropHeroUrl) {
      itemToSave = isGames
        ? await enrichGameMetadata(itemToSave, settings)
        : await enrichTitleMetadata(itemToSave, settings)
    }

    if (saveToBucket && onSaveBucketList) {
      onSaveBucketList(itemToSave)
    } else {
      onSaveTitle(itemToSave)
    }
    setSavingEntry(false)
    onClose()
  }

  const handleSubmitManual = async (e) => {
    e.preventDefault()
    if (!manualTitle.trim() || savingEntry) return
    setSavingEntry(true)
    const genres = manualGenres
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
    const pending = tagInput.trim()
    const finalTags =
      pending && !customTags.some((t) => t.toLowerCase() === pending.toLowerCase())
        ? [...customTags, pending]
        : customTags

    const poster = manualPosterUrl.trim() || null
    const backdrop = manualBackdropUrl.trim() || null

    let draft = {
      id: `manual-${Date.now()}`,
      source:
        !isGames && genres.some((g) => g.toLowerCase() === 'anime') ? 'anilist' : 'manual',
      externalId: Date.now(),
      mediaType: isGames ? 'game' : manualType,
      title: manualTitle.trim(),
      releaseYear: manualYear.trim(),
      certification: manualCert.trim().toUpperCase(),
      runtimeDisplay: manualRuntime.trim(),
      platforms: isGames ? manualPlatforms : [],
      genres,
      overview: manualOverview.trim(),
      tmdbRating: null,
      ratingTier,
      cast: [],
      posterUrl: poster,
      backdropCardUrl: backdrop,
      backdropHeroUrl: backdrop,
      memoryNote: memoryNote.trim(),
      customTags: finalTags,
      dateWatched,
      isFavorite,
      isPinnedHero,
      addedAt: Date.now(),
    }

    if (!draft.posterUrl || !draft.overview || !draft.certification) {
      draft = isGames
        ? await enrichGameMetadata(draft, settings)
        : await enrichTitleMetadata(draft, settings)
    }

    if (!draft.genres || draft.genres.length === 0) {
      draft.genres = [isGames ? 'Action' : 'Drama']
    }
    if (!draft.overview) {
      draft.overview = isGames ? 'Personal game archive entry.' : 'Personal archive entry.'
    }

    if (saveToBucket && onSaveBucketList) {
      onSaveBucketList(draft)
    } else {
      onSaveTitle(draft)
    }
    setSavingEntry(false)
    onClose()
  }

  const renderLoggingFields = () => (
    <div className="space-y-4">
      {!saveToBucket && (
        <div>
          <label className="mb-2 block text-xs font-medium text-[#B3B3B3]">Your Verdict</label>
          <VerdictSelector
            value={ratingTier}
            onChange={setRatingTier}
            layoutId="add-verdict-pill"
          />
        </div>
      )}

      <div className="flex items-center justify-between border border-[#1A1A1A] bg-[#000000] px-3 py-2">
        <span className="text-xs text-[#999999]">
          {isGames ? 'Save to Bucket List (plan to play)' : 'Save to Bucket List (plan to watch)'}
        </span>
        <button
          type="button"
          onClick={() => setSaveToBucket((prev) => !prev)}
          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            saveToBucket
              ? 'border-[#FF2A2A] bg-[#140505] text-white'
              : 'border-[#242424] bg-[#000000] text-[#777777] hover:text-white'
          }`}
        >
          {saveToBucket ? 'Bucket List' : 'Archive'}
        </button>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
          Memory Note (optional)
        </label>
        <textarea
          rows={2}
          value={memoryNote}
          onChange={(e) => setMemoryNote(e.target.value)}
          placeholder="Favorite quote, scene, or note..."
          className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
        />
      </div>

      <button
        type="button"
        onClick={() => setShowMoreOptions((prev) => !prev)}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#888888] hover:text-white"
      >
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform duration-200 ${
            showMoreOptions ? 'rotate-180' : ''
          }`}
        />
        <span>{showMoreOptions ? 'Fewer options' : 'More options (date, tags, pin)'}</span>
      </button>

      <AnimatePresence initial={false}>
        {showMoreOptions && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: EASE }}
            className="space-y-4 overflow-hidden"
          >
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                {isGames ? 'Date Played (optional)' : 'Date Watched (optional)'}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={dateWatched}
                  onChange={(e) => setDateWatched(e.target.value)}
                  className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:w-52 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setDateWatched(new Date().toISOString().slice(0, 10))}
                  className="border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-xs font-medium text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white"
                >
                  Today
                </button>
                {dateWatched && (
                  <button
                    type="button"
                    onClick={() => setDateWatched('')}
                    className="border border-[#1A1A1A] bg-[#000000] px-2.5 py-1.5 text-xs font-medium text-[#777777] hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">Tags</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleAddTag()
                    }
                  }}
                  placeholder="Add tag..."
                  className="flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
                <button
                  type="button"
                  onClick={handleAddTag}
                  className="inline-flex items-center gap-1 border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-xs font-medium text-white hover:border-[#FF2A2A]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
              {customTags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {customTags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 border border-[#2A2A2A] bg-[#000000] px-2.5 py-0.5 text-xs text-white"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => setCustomTags((prev) => prev.filter((t) => t !== tag))}
                        className="text-[#888888] hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setIsFavorite((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${
                  isFavorite
                    ? 'border-rose-500 bg-[#000000] text-rose-400'
                    : 'border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                />
                <span>Add to Picks</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPinnedHero((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium ${
                  isPinnedHero
                    ? 'border-[#FF2A2A] bg-[#000000] text-[#FF2A2A]'
                    : 'border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                <span>Pin to Hero</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={onClose}
      style={
        viewportBox
          ? { top: `${viewportBox.offsetTop}px`, height: `${viewportBox.height}px`, bottom: 'auto' }
          : undefined
      }
      className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-[#000000]/85 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2.5 sm:items-center sm:px-6 sm:py-8"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.28, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add Title to Archive"
        className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto sm:max-h-[86dvh]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#1A1A1A] px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3">
            {selectedDetail && (
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="flex h-8 w-8 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white"
                aria-label="Back to search results"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="font-display text-lg font-bold text-white sm:text-xl">
              {selectedDetail
                ? selectedDetail.title
                : saveToBucket
                  ? 'Add to Bucket List'
                  : isGames
                    ? 'Add Game'
                    : 'Add Title'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-[#B3B3B3] hover:border-[#FF2A2A] hover:text-white"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!selectedDetail && (
          <div className="flex shrink-0 border-b border-[#1A1A1A] bg-[#000000] px-4 sm:px-6">
            <button
              type="button"
              onClick={() => setMode('search')}
              className={`border-b-2 px-4 py-2.5 text-xs font-semibold sm:text-sm ${
                mode === 'search'
                  ? 'border-[#FF2A2A] text-white'
                  : 'border-transparent text-[#666666] hover:text-white'
              }`}
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`border-b-2 px-4 py-2.5 text-xs font-semibold sm:text-sm ${
                mode === 'manual'
                  ? 'border-[#FF2A2A] text-white'
                  : 'border-transparent text-[#666666] hover:text-white'
              }`}
            >
              Manual Entry
            </button>
          </div>
        )}

        {selectedDetail || mode === 'manual' ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
            {selectedDetail ? (
            <form onSubmit={handleSubmitSelected} className="space-y-5">
              <div className="flex gap-4 border border-[#1A1A1A] bg-[#000000] p-3.5">
                <CinemaImage
                  src={selectedDetail.posterUrl || selectedDetail.backdropCardUrl}
                  fallbackSrc={selectedDetail.backdropCardUrl}
                  alt={selectedDetail.title}
                  className="h-28 w-20 shrink-0 border border-[#1A1A1A]"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#888888]">
                    {[
                      selectedDetail.mediaType === 'game'
                        ? 'Game'
                        : selectedDetail.mediaType === 'tv'
                          ? 'Series'
                          : 'Film',
                      selectedDetail.releaseYear,
                      selectedDetail.certification,
                      selectedDetail.runtimeDisplay,
                      selectedDetail.mediaType === 'game' && selectedDetail.platforms?.length > 0
                        ? selectedDetail.platforms.slice(0, 3).join(' / ')
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#CCCCCC]">
                    {selectedDetail.overview}
                  </p>
                </div>
              </div>

              {renderLoggingFields()}

              <div className="flex justify-end gap-2.5 border-t border-[#1A1A1A] pt-4">
                <button
                  type="button"
                  onClick={() => setSelectedDetail(null)}
                  className="border border-[#2A2A2A] px-4 py-2 text-xs font-semibold text-[#B3B3B3] hover:text-white sm:text-sm"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-5 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A] disabled:opacity-60 sm:text-sm"
                >
                  {savingEntry ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>
                    {savingEntry
                      ? 'Fetching...'
                      : saveToBucket
                        ? 'Add to Bucket List'
                        : existingIds.has(selectedDetail.id)
                          ? 'Update'
                          : 'Save to Archive'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmitManual} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    {isGames ? 'Game Title *' : 'Title *'}
                  </label>
                  <input
                    required
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder={isGames ? 'e.g. Elden Ring' : 'e.g. Heat'}
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
                {!isGames && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">Type</label>
                    <select
                      value={manualType}
                      onChange={(e) => setManualType(e.target.value)}
                      className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                    >
                      <option value="movie">Movie</option>
                      <option value="tv">TV Show</option>
                    </select>
                  </div>
                )}
              </div>

              {isGames && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    Platforms (PC &amp; Console)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {GAME_PLATFORM_OPTIONS.map((plat) => {
                      const selected = manualPlatforms.includes(plat)
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() =>
                            setManualPlatforms((prev) =>
                              selected ? prev.filter((p) => p !== plat) : [...prev, plat]
                            )
                          }
                          className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#242424] bg-[#000000] text-[#777777] hover:text-white'
                          }`}
                        >
                          {plat}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">Year</label>
                  <input
                    type="text"
                    value={manualYear}
                    onChange={(e) => setManualYear(e.target.value)}
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    {isGames ? 'ESRB' : 'Rating'}
                  </label>
                  <input
                    type="text"
                    value={manualCert}
                    onChange={(e) => setManualCert(e.target.value)}
                    placeholder={isGames ? 'M / T / E10+' : 'PG-13 / R'}
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    {isGames ? 'Playtime' : 'Runtime'}
                  </label>
                  <input
                    type="text"
                    value={manualRuntime}
                    onChange={(e) => setManualRuntime(e.target.value)}
                    placeholder={isGames ? '65h' : '2h 50m'}
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    Genres
                  </label>
                  <input
                    type="text"
                    value={manualGenres}
                    onChange={(e) => setManualGenres(e.target.value)}
                    placeholder={isGames ? 'Action RPG, Open World' : 'Crime, Drama'}
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    Poster URL (optional)
                  </label>
                  <input
                    type="url"
                    value={manualPosterUrl}
                    onChange={(e) => setManualPosterUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                    Backdrop URL (optional)
                  </label>
                  <input
                    type="url"
                    value={manualBackdropUrl}
                    onChange={(e) => setManualBackdropUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                  Synopsis
                </label>
                <textarea
                  rows={2}
                  value={manualOverview}
                  onChange={(e) => setManualOverview(e.target.value)}
                  placeholder="Plot summary..."
                  className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
              </div>

              {renderLoggingFields()}

              <div className="flex justify-end gap-2.5 border-t border-[#1A1A1A] pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="border border-[#2A2A2A] px-4 py-2 text-xs font-semibold text-[#B3B3B3] hover:text-white sm:text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-5 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A] disabled:opacity-60 sm:text-sm"
                >
                  {savingEntry ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  <span>
                    {savingEntry
                      ? 'Fetching Poster...'
                      : saveToBucket
                        ? 'Add to Bucket List'
                        : 'Save'}
                  </span>
                </button>
              </div>
            </form>
            )}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="shrink-0 space-y-3 border-b border-[#1A1A1A] bg-[#000000] px-4 py-3.5 sm:px-6 sm:py-4">
              {!isGames && (
                <div className="flex items-center gap-4 text-xs">
                  {[
                    { id: 'all', label: 'All Movies & TV' },
                    { id: 'anime', label: 'Anime (AniList)' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSearchScope(opt.id)
                        if (query.trim()) setSearching(true)
                      }}
                      className={`font-medium transition-colors ${
                        searchScope === opt.id ? 'text-[#FF2A2A]' : 'text-[#777777] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#888888]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => handleQueryChange(e.target.value)}
                  placeholder={
                    isGames
                      ? 'Search PC, PS5 & Xbox games (e.g. Elden Ring, Ghost of Tsushima)...'
                      : searchScope === 'anime'
                        ? 'Search anime (e.g. Attack on Titan, Frieren, Your Name)...'
                        : 'Search movies, shows, or anime...'
                  }
                  className="w-full border border-[#2A2A2A] bg-[#000000] py-2.5 pr-10 pl-10 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:py-3 sm:text-sm"
                />
                {(searching || loadingDetail) && (
                  <Loader2 className="absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 animate-spin text-[#FF2A2A]" />
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4 sm:p-6">

              {errorMsg && (
                <div className="flex items-center justify-between gap-3 border border-rose-500 bg-[#000000] px-4 py-3 text-xs text-rose-300">
                  <span className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {errorMsg}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="shrink-0 border border-rose-400 px-2.5 py-1 font-semibold text-white"
                  >
                    Settings
                  </button>
                </div>
              )}

              {searching && (
                <div className="space-y-2.5">
                  {[0, 1, 2].map((idx) => (
                    <div
                      key={idx}
                      className="flex gap-3.5 border border-[#1A1A1A] bg-[#000000] p-3"
                    >
                      <div className="h-20 w-14 shrink-0 bg-[#0A0A0A]" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-4 w-2/5 bg-[#0A0A0A]" />
                        <div className="h-3 w-4/5 bg-[#0A0A0A]" />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!searching && results.length > 0 && (
                <div className="space-y-2">
                  {results.map((entry) => {
                    const alreadySaved = existingIds.has(entry.uid)
                    return (
                      <button
                        key={entry.uid}
                        type="button"
                        disabled={loadingDetail}
                        onClick={() => handleSelectResult(entry)}
                        className="group flex w-full items-start gap-3.5 border border-[#1A1A1A] bg-[#000000] p-3 text-left transition-colors duration-150 hover:border-[#FF2A2A] disabled:opacity-60"
                      >
                        <CinemaImage
                          src={entry.posterUrl || entry.backdropCardUrl}
                          fallbackSrc={[entry.backdropCardUrl, entry.thumbFallback]}
                          alt={entry.title}
                          className="h-24 w-16 shrink-0 border border-[#1A1A1A]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-white group-hover:text-[#FF2A2A] sm:text-base">
                              {entry.title}
                            </span>
                            {entry.releaseYear && (
                              <span className="text-xs text-[#888888]">({entry.releaseYear})</span>
                            )}
                            <span className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-1.5 py-0.5 text-[10px] font-semibold text-[#D4D4D4] uppercase">
                              {entry.mediaType === 'game' ? (
                                <>
                                  <Gamepad2 className="h-2.5 w-2.5" />{' '}
                                  {entry.platforms?.length > 0
                                    ? entry.platforms.slice(0, 2).join(' · ')
                                    : 'Game'}
                                </>
                              ) : entry.mediaType === 'tv' ? (
                                <>
                                  <Tv className="h-2.5 w-2.5" /> TV
                                </>
                              ) : (
                                <>
                                  <Film className="h-2.5 w-2.5" /> Movie
                                </>
                              )}
                            </span>
                            {alreadySaved && (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                Saved
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#999999]">
                            {entry.overview || 'Select to add to your archive.'}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {!searching && query.trim() && results.length === 0 && !errorMsg && (
                <div className="border border-[#1A1A1A] bg-[#000000] py-10 text-center text-sm text-[#888888]">
                  No titles matched "{query}".
                </div>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
