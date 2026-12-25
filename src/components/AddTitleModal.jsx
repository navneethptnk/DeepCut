import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronDown,
  Film,
  Gamepad2,
  Heart,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Tv,
  X,
} from 'lucide-react'
import { useVoiceInput } from '../hooks/useVoiceInput'
import { enrichGameMetadata, fetchGameDetails, searchGames } from '../services/gameApi'
import { enrichTitleMetadata, fetchTitleDetails, searchTitles } from '../services/mediaApi'
import { LANGUAGE_OPTIONS } from '../utils/languages'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { getLocalIsoDate } from '../utils/date'
import { mapUserRatingToTier, RATING_TIERS } from '../utils/ratings'
import {
  createManualClientId,
  isResolvableExternalPageUrl,
  isValidHttpUrl,
  resolveExternalImageUrl,
} from '../utils/url'
import { parseVoiceFillTranscript } from '../utils/voiceParser'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'
import { ImageUrlField } from './ImageUrlField'
import { StarRatingPicker } from './StarRatingPicker'
import { VerdictSelector } from './VerdictSelector'

const EASE = [0.22, 1, 0.36, 1]
const GAME_PLATFORM_OPTIONS = ['PC', 'PS5', 'Xbox Series X|S', 'Switch', 'PS4', 'Xbox One']
const CINEMA_GENRE_CHIPS = [
  'Drama',
  'Thriller',
  'Crime',
  'Action',
  'Sci-Fi',
  'Comedy',
  'Horror',
  'Romance',
  'Mystery',
  'Animation',
  'Documentary',
]
const GAME_GENRE_CHIPS = [
  'Action',
  'RPG',
  'Action RPG',
  'Open World',
  'Soulslike',
  'Shooter',
  'Adventure',
  'Indie',
  'Strategy',
  'Horror',
  'Platformer',
]

function parseCommaList(raw) {
  return Array.from(
    new Set(
      String(raw || '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
    )
  )
}

function toggleChipInCommaList(raw, chip) {
  const list = parseCommaList(raw)
  const exists = list.some((entry) => entry.toLowerCase() === chip.toLowerCase())
  const next = exists
    ? list.filter((entry) => entry.toLowerCase() !== chip.toLowerCase())
    : [...list, chip]
  return next.join(', ')
}

function MicFieldButton({ active, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={active ? `Stop dictating ${label}` : `Dictate ${label}`}
      title={active ? `Stop dictating ${label}` : `Dictate ${label}`}
      className={`flex h-9 w-9 shrink-0 items-center justify-center border transition-colors ${
        active
          ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
          : 'border-[#2A2A2A] bg-[#000000] text-[#999999] hover:border-[#FF2A2A] hover:text-white'
      }`}
    >
      {active ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
    </button>
  )
}

export function AddTitleModal({
  section = 'cinema',
  initialBucketMode = false,
  settings,
  existingIds,
  existingBucketIds,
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
  const [userRating, setUserRating] = useState(null)
  const [dateWatched, setDateWatched] = useState('')
  const [memoryNote, setMemoryNote] = useState('')
  const [customTags, setCustomTags] = useState([])
  const [tagInput, setTagInput] = useState('')
  const [isFavorite, setIsFavorite] = useState(false)
  const [isPinnedHero, setIsPinnedHero] = useState(false)

  const [manualTitle, setManualTitle] = useState('')
  const [manualYear, setManualYear] = useState('')
  const [manualCert, setManualCert] = useState('')
  const [manualType, setManualType] = useState(isGames ? 'game' : 'movie')
  const [manualIsAnime, setManualIsAnime] = useState(false)
  const [manualLanguage, setManualLanguage] = useState('')
  const [manualPlatforms, setManualPlatforms] = useState(() => (isGames ? ['PC'] : []))
  const [manualRuntime, setManualRuntime] = useState('')
  const [manualGenres, setManualGenres] = useState('')
  const [manualCast, setManualCast] = useState('')
  const [manualPosterUrl, setManualPosterUrl] = useState('')
  const [manualBackdropUrl, setManualBackdropUrl] = useState('')
  const [showBackdropInput, setShowBackdropInput] = useState(false)
  const [manualOverview, setManualOverview] = useState('')
  const [manualError, setManualError] = useState('')
  const [voiceFeedback, setVoiceFeedback] = useState('')

  const voice = useVoiceInput()
  const { abortListening, clearError } = voice
  const searchInputRef = useRef(null)
  const manualTitleRef = useRef(manualTitle)
  const detailRequestRef = useRef(0)
  const [viewportBox, setViewportBox] = useState(null)

  useEffect(() => {
    manualTitleRef.current = manualTitle
  }, [manualTitle])

  const resetManualAndLoggingState = useCallback(() => {
    setSaveToBucket(initialBucketMode)
    setRatingTier('go_for_it')
    setUserRating(null)
    setDateWatched('')
    setMemoryNote('')
    setCustomTags([])
    setTagInput('')
    setIsFavorite(false)
    setIsPinnedHero(false)
    setShowMoreOptions(false)

    setManualTitle('')
    setManualYear('')
    setManualCert('')
    setManualType(isGames ? 'game' : 'movie')
    setManualIsAnime(false)
    setManualLanguage('')
    setManualPlatforms(isGames ? ['PC'] : [])
    setManualRuntime('')
    setManualGenres('')
    setManualCast('')
    setManualPosterUrl('')
    setManualBackdropUrl('')
    setShowBackdropInput(false)
    setManualOverview('')
    setManualError('')
    setVoiceFeedback('')
    clearError()
  }, [initialBucketMode, isGames, clearError])

  const handleRequestClose = useCallback(() => {
    detailRequestRef.current += 1
    setLoadingDetail(false)
    abortListening()
    resetManualAndLoggingState()
    setSelectedDetail(null)
    setQuery('')
    setResults([])
    setErrorMsg('')
    onClose()
  }, [abortListening, resetManualAndLoggingState, onClose])

  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return
    detailRequestRef.current += 1
    setLoadingDetail(false)
    abortListening()
    resetManualAndLoggingState()
    setSelectedDetail(null)
    setErrorMsg('')
    setMode(nextMode)
  }

  useEffect(() => {
    const releaseScrollLock = acquireBodyScrollLock()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') handleRequestClose()
    }
    window.addEventListener('keydown', onKeyDown)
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
      releaseScrollLock()
      if (vv) {
        vv.removeEventListener('resize', syncViewport)
        vv.removeEventListener('scroll', syncViewport)
      }
    }
  }, [handleRequestClose])

  useEffect(() => {
    return () => {
      abortListening()
    }
  }, [abortListening])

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
    const requestId = ++detailRequestRef.current
    setLoadingDetail(true)
    setErrorMsg('')
    try {
      const full = isGames
        ? await fetchGameDetails(preview, settings)
        : await fetchTitleDetails(preview, settings)
      if (detailRequestRef.current !== requestId) return
      setSelectedDetail(full)
    } catch (err) {
      if (detailRequestRef.current !== requestId) return
      setErrorMsg(err?.message || 'Could not load full details for that title.')
    } finally {
      if (detailRequestRef.current === requestId) {
        setLoadingDetail(false)
      }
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

  const applyVoiceFillResult = useCallback(
    (transcript) => {
      const parsed = parseVoiceFillTranscript(transcript, { isGames })
      const appliedLabels = []

      if (parsed.title) {
        setManualTitle(parsed.title)
        appliedLabels.push('Title')
      } else if (parsed.untaggedTitle && !manualTitleRef.current.trim()) {
        setManualTitle(parsed.untaggedTitle)
        appliedLabels.push('Title')
      }

      if (parsed.releaseYear) {
        setManualYear(parsed.releaseYear)
        appliedLabels.push('Year')
      }
      if (!isGames && parsed.mediaType) {
        setManualType(parsed.mediaType)
        appliedLabels.push('Type')
      }
      if (!isGames && parsed.isAnime) {
        setManualIsAnime(true)
        appliedLabels.push('Anime')
      }
      if (!isGames && parsed.originalLanguage) {
        setManualLanguage(parsed.originalLanguage)
        appliedLabels.push('Language')
      }
      if (isGames && Array.isArray(parsed.platforms) && parsed.platforms.length > 0) {
        setManualPlatforms(parsed.platforms)
        appliedLabels.push('Platforms')
      }
      if (parsed.genres) {
        setManualGenres(parsed.genres)
        appliedLabels.push('Genres')
      }
      if (parsed.cast) {
        setManualCast(parsed.cast)
        appliedLabels.push(isGames ? 'Developer' : 'Cast')
      }
      if (parsed.ratingTier) {
        setRatingTier(parsed.ratingTier)
        appliedLabels.push('Verdict')
      }
      if (parsed.memoryNote) {
        setMemoryNote(parsed.memoryNote)
        appliedLabels.push('Note')
      }
      if (parsed.overview) {
        setManualOverview(parsed.overview)
        appliedLabels.push('Overview')
      }
      if (parsed.runtimeDisplay) {
        setManualRuntime(parsed.runtimeDisplay)
        appliedLabels.push(isGames ? 'Playtime' : 'Runtime')
      }
      if (parsed.certification) {
        setManualCert(parsed.certification)
        appliedLabels.push('Rating')
      }

      if (appliedLabels.length > 0) {
        setManualError('')
        setVoiceFeedback(`Filled ${appliedLabels.join(', ')} — review and edit below.`)
      } else {
        setVoiceFeedback('No structured fields detected — try saying "Title ... year ... genre ... note ...".')
      }
    },
    [isGames]
  )

  const handleToggleVoiceFill = () => {
    setVoiceFeedback('')
    voice.clearError()
    if (voice.isListening && voice.activeTarget === 'smart') {
      voice.stopListening()
      return
    }
    voice.startListening({
      target: 'smart',
      continuous: true,
      onComplete: ({ combinedText }) => {
        applyVoiceFillResult(combinedText)
      },
    })
  }

  const handleToggleFieldMic = (targetKey, currentValue, setter, { append = false } = {}) => {
    setVoiceFeedback('')
    voice.clearError()
    if (voice.isListening && voice.activeTarget === targetKey) {
      voice.stopListening()
      return
    }
    const baseText = String(currentValue || '').trim()
    voice.startListening({
      target: targetKey,
      continuous: append,
      onTranscript: ({ combinedText }) => {
        const spoken = combinedText.trim()
        if (!spoken) return
        if (append) {
          setter(baseText ? `${baseText} ${spoken}` : spoken)
        } else {
          setter(spoken)
        }
      },
    })
  }

  const handleSubmitSelected = async (e) => {
    e.preventDefault()
    if (!selectedDetail || savingEntry) return
    setSavingEntry(true)
    setErrorMsg('')
    try {
      const pending = tagInput.trim()
      const finalTags =
        pending && !customTags.some((t) => t.toLowerCase() === pending.toLowerCase())
          ? [...customTags, pending]
          : customTags

      let itemToSave = {
        ...selectedDetail,
        ratingTier,
        userRating: saveToBucket ? null : userRating,
        dateWatched,
        memoryNote: memoryNote.trim(),
        customTags: finalTags,
        isFavorite,
        isPinnedHero: saveToBucket ? false : isPinnedHero,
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
      handleRequestClose()
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save entry. Please try again.')
    } finally {
      setSavingEntry(false)
    }
  }

  const handleSubmitManual = async (e) => {
    e.preventDefault()
    if (savingEntry) return

    voice.abortListening()
    setManualError('')

    const trimmedTitle = manualTitle.trim()
    if (!trimmedTitle) {
      setManualError(isGames ? 'Game title is required.' : 'Title is required.')
      return
    }

    const trimmedYear = manualYear.trim()
    if (trimmedYear) {
      const yearNum = Number(trimmedYear)
      if (!/^\d{4}$/.test(trimmedYear) || Number.isNaN(yearNum) || yearNum < 1888 || yearNum > 2035) {
        setManualError('Release year must be a valid 4-digit year (1888–2035).')
        return
      }
    }

    const trimmedPoster = manualPosterUrl.trim()
    if (trimmedPoster && !isValidHttpUrl(trimmedPoster)) {
      setManualError('Poster URL must be a valid http:// or https:// image or Wikipedia link.')
      return
    }

    const trimmedBackdrop = manualBackdropUrl.trim()
    if (trimmedBackdrop && !isValidHttpUrl(trimmedBackdrop)) {
      setManualError('Backdrop URL must be a valid http:// or https:// image or Wikipedia link.')
      return
    }

    if (!saveToBucket && !RATING_TIERS.some((tier) => tier.id === ratingTier)) {
      setManualError('Please choose a verdict before saving to your Archive.')
      return
    }

    setSavingEntry(true)

    try {
      let resolvedPoster = trimmedPoster ? await resolveExternalImageUrl(trimmedPoster) : ''
      if (resolvedPoster && isResolvableExternalPageUrl(resolvedPoster)) {
        setManualError(
          'Could not extract an image from that Wikipedia link — open the poster image and copy its image address.'
        )
        return
      }

      let resolvedBackdrop = trimmedBackdrop ? await resolveExternalImageUrl(trimmedBackdrop) : ''
      if (resolvedBackdrop && isResolvableExternalPageUrl(resolvedBackdrop)) {
        setManualError(
          'Could not extract a backdrop image from that Wikipedia link — open the image and copy its address.'
        )
        return
      }

      const parsedGenres = parseCommaList(manualGenres)
      if (!isGames && manualIsAnime && !parsedGenres.some((g) => g.toLowerCase() === 'anime')) {
        parsedGenres.unshift('Anime')
      }

      const parsedCast = parseCommaList(manualCast)
      const pendingTag = tagInput.trim()
      const finalTags =
        pendingTag && !customTags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
          ? [...customTags, pendingTag]
          : customTags

      const poster = resolvedPoster || null
      const backdrop = resolvedBackdrop || poster || null

      const draft = {
        id: createManualClientId(section),
        source: 'manual',
        externalId: '',
        mediaType: isGames ? 'game' : manualType,
        originalLanguage: isGames ? '' : manualLanguage,
        title: trimmedTitle,
        releaseYear: trimmedYear,
        certification: manualCert.trim().toUpperCase(),
        runtimeDisplay: manualRuntime.trim(),
        platforms: isGames ? manualPlatforms : [],
        genres: parsedGenres,
        cast: parsedCast,
        overview: manualOverview.trim(),
        tmdbRating: null,
        ratingTier: saveToBucket ? 'go_for_it' : ratingTier,
        userRating: saveToBucket ? null : userRating,
        posterUrl: poster,
        backdropCardUrl: backdrop,
        backdropHeroUrl: backdrop,
        memoryNote: memoryNote.trim(),
        customTags: finalTags,
        dateWatched,
        isFavorite,
        isPinnedHero: saveToBucket ? false : isPinnedHero,
        addedAt: Date.now(),
      }

      if (saveToBucket && onSaveBucketList) {
        onSaveBucketList(draft)
      } else {
        onSaveTitle(draft)
      }

      handleRequestClose()
    } finally {
      setSavingEntry(false)
    }
  }

  const renderLoggingFields = ({ allowVoiceNote = false } = {}) => (
    <div className="space-y-4">
      <div className="flex items-center justify-between border border-[#1A1A1A] bg-[#000000] px-3 py-2">
        <span className="text-xs text-[#999999]">
          {isGames ? 'Destination (Archive or Bucket List)' : 'Destination (Archive or Bucket List)'}
        </span>
        <button
          type="button"
          onClick={() => setSaveToBucket((prev) => !prev)}
          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
            saveToBucket
              ? 'border-[#FF2A2A] bg-[#140505] text-white'
              : 'border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
          }`}
        >
          {saveToBucket ? 'Bucket List' : 'Archive'}
        </button>
      </div>

      {!saveToBucket && (
        <div>
          <label className="mb-2 block text-xs font-medium text-[#B3B3B3]">Your Verdict *</label>
          <VerdictSelector
            value={ratingTier}
            onChange={(nextTier) => {
              setRatingTier(nextTier)
              if (userRating !== null && mapUserRatingToTier(userRating) !== nextTier) {
                setUserRating(null)
              }
            }}
            layoutId="add-verdict-pill"
          />
          <StarRatingPicker
            value={userRating}
            onChange={(nextRating) => {
              setUserRating(nextRating)
              const mapped = mapUserRatingToTier(nextRating)
              if (mapped) setRatingTier(mapped)
            }}
          />
        </div>
      )}

      <div>
        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
          Personal Note (optional)
        </label>
        <div className="flex items-start gap-2">
          <textarea
            rows={2}
            value={memoryNote}
            onChange={(e) => setMemoryNote(e.target.value)}
            placeholder="Favorite quote, scene, or personal memory..."
            className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
          />
          {allowVoiceNote && voice.isSupported && (
            <MicFieldButton
              active={voice.isListening && voice.activeTarget === 'memoryNote'}
              onClick={() =>
                handleToggleFieldMic('memoryNote', memoryNote, setMemoryNote, { append: true })
              }
              label="Personal Note"
            />
          )}
        </div>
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
        <span>
          {showMoreOptions
            ? 'Fewer options'
            : saveToBucket
              ? 'More options (tags, picks)'
              : 'More options (date, tags, pin)'}
        </span>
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
                  onClick={() => setDateWatched(getLocalIsoDate())}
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
              <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">Custom Tags</label>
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
                        aria-label={`Remove tag ${tag}`}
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
                <span>Hall of Fame</span>
              </button>

              {!saveToBucket && (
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
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  const activeGenreChips = isGames ? GAME_GENRE_CHIPS : CINEMA_GENRE_CHIPS
  const selectedGenresLower = new Set(parseCommaList(manualGenres).map((g) => g.toLowerCase()))

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={handleRequestClose}
      style={
        viewportBox
          ? { top: `${viewportBox.offsetTop}px`, height: `${viewportBox.height}px`, bottom: 'auto' }
          : undefined
      }
      className="fixed inset-0 z-50 flex items-start justify-center overflow-hidden bg-[#000000]/85 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:items-center sm:px-6 sm:py-8"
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
            onClick={handleRequestClose}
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
              onClick={() => handleModeChange('search')}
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
              onClick={() => handleModeChange('manual')}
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
                        selectedDetail.mediaType === 'game' &&
                        selectedDetail.platforms?.length > 0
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

                {renderLoggingFields({ allowVoiceNote: false })}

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
                      <DeepCutLoader size={16} />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>
                      {savingEntry
                        ? 'Fetching...'
                        : saveToBucket
                          ? existingBucketIds?.has(selectedDetail.id)
                            ? 'Update Bucket List'
                            : 'Add to Bucket List'
                          : existingIds.has(selectedDetail.id)
                            ? 'Update'
                            : 'Save to Archive'}
                    </span>
                  </button>
                </div>
              </form>
            ) : (
              <form noValidate onSubmit={handleSubmitManual} className="space-y-4">
                {voice.isSupported && (
                  <div className="border border-[#1A1A1A] bg-[#000000] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-white">Voice Fill</p>
                        <p className="text-[11px] text-[#777777]">
                          {isGames
                            ? 'Speak cues like "Elden Ring year 2022 PS5 genre Action RPG verdict perfect note ..."'
                            : 'Speak cues like "Title ... year ... movie language Telugu genre ... verdict ... note ..."'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleVoiceFill}
                        className={`inline-flex shrink-0 items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          voice.isListening && voice.activeTarget === 'smart'
                            ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
                            : 'border-[#2A2A2A] bg-[#000000] text-white hover:border-[#FF2A2A]'
                        }`}
                      >
                        {voice.isListening && voice.activeTarget === 'smart' ? (
                          <>
                            <MicOff className="h-3.5 w-3.5" />
                            <span>Listening... Tap to stop</span>
                          </>
                        ) : (
                          <>
                            <Mic className="h-3.5 w-3.5 text-[#FF2A2A]" />
                            <span>Voice Fill</span>
                          </>
                        )}
                      </button>
                    </div>

                    {voice.isListening && voice.activeTarget === 'smart' && (
                      <div className="mt-2.5 border border-[#FF2A2A]/50 bg-[#140505] px-3 py-2 text-xs text-white">
                        <span className="font-mono text-[10px] tracking-wider text-[#FF2A2A] uppercase">
                          Transcript:{' '}
                        </span>
                        <span className="text-[#E5E5E5]">
                          {[voice.finalTranscript, voice.interimTranscript]
                            .filter(Boolean)
                            .join(' ') || 'Listening… speak now'}
                        </span>
                      </div>
                    )}

                    {voice.error && (
                      <div className="mt-2.5 flex items-start gap-2 border border-[#FF2A2A]/70 bg-[#140505] px-3 py-2 text-xs text-[#FF8A8A]">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
                        <span>{voice.error}</span>
                      </div>
                    )}

                    {!voice.error && voiceFeedback && (
                      <p className="mt-2 text-[11px] text-[#B3B3B3]">{voiceFeedback}</p>
                    )}
                  </div>
                )}

                {manualError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 border border-[#FF2A2A] bg-[#140505] px-3 py-2.5 text-xs font-medium text-[#FF8A8A]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#FF2A2A]" />
                    <span>{manualError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className={isGames ? 'sm:col-span-3' : 'sm:col-span-2'}>
                    <label
                      htmlFor="manual-title"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      {isGames ? 'Game Title *' : 'Title *'}
                    </label>
                    <div className="flex items-stretch gap-2">
                      <input
                        id="manual-title"
                        type="text"
                        value={manualTitle}
                        onChange={(e) => {
                          setManualTitle(e.target.value)
                          if (manualError) setManualError('')
                        }}
                        placeholder={isGames ? 'e.g. Hollow Knight: Silksong' : 'e.g. Mayabazar'}
                        className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                      />
                      {voice.isSupported && (
                        <MicFieldButton
                          active={voice.isListening && voice.activeTarget === 'title'}
                          onClick={() =>
                            handleToggleFieldMic('title', manualTitle, setManualTitle)
                          }
                          label="Title"
                        />
                      )}
                    </div>
                  </div>

                  {!isGames && (
                    <div>
                      <label
                        htmlFor="manual-type"
                        className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                      >
                        Media Type
                      </label>
                      <select
                        id="manual-type"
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

                {!isGames && (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="manual-language"
                        className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                      >
                        Original Language
                      </label>
                      <select
                        id="manual-language"
                        value={manualLanguage}
                        onChange={(e) => setManualLanguage(e.target.value)}
                        className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                      >
                        <option value="">Unspecified</option>
                        {LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.language} ({opt.industry})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col justify-end">
                      <div className="flex items-center justify-between border border-[#1A1A1A] bg-[#000000] px-3 py-2">
                        <span className="text-xs text-[#999999]">Route as Anime exclusively</span>
                        <button
                          type="button"
                          aria-pressed={manualIsAnime}
                          onClick={() => setManualIsAnime((prev) => !prev)}
                          className={`border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            manualIsAnime
                              ? 'border-[#FF2A2A] bg-[#140505] text-white'
                              : 'border-[#242424] bg-[#000000] text-[#777777] hover:text-white'
                          }`}
                        >
                          {manualIsAnime ? 'Anime On' : 'Anime Off'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {isGames && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                      Platforms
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

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="manual-year"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      Release Year
                    </label>
                    <input
                      id="manual-year"
                      type="text"
                      inputMode="numeric"
                      value={manualYear}
                      onChange={(e) => {
                        setManualYear(e.target.value)
                        if (manualError) setManualError('')
                      }}
                      placeholder="e.g. 2024"
                      className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="manual-cert"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      {isGames ? 'ESRB / Rating' : 'Certification'}
                    </label>
                    <input
                      id="manual-cert"
                      type="text"
                      value={manualCert}
                      onChange={(e) => setManualCert(e.target.value)}
                      placeholder={isGames ? 'M / T / E10+' : 'PG-13 / R / U/A 16+'}
                      className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="manual-runtime"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      {isGames ? 'Playtime' : manualType === 'tv' ? 'Seasons / Runtime' : 'Runtime'}
                    </label>
                    <input
                      id="manual-runtime"
                      type="text"
                      value={manualRuntime}
                      onChange={(e) => setManualRuntime(e.target.value)}
                      placeholder={isGames ? 'e.g. 45h' : manualType === 'tv' ? 'e.g. 3 Seasons' : 'e.g. 2h 18m'}
                      className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="manual-genres"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      Genres
                    </label>
                    <div className="flex items-stretch gap-2">
                      <input
                        id="manual-genres"
                        type="text"
                        value={manualGenres}
                        onChange={(e) => setManualGenres(e.target.value)}
                        placeholder={isGames ? 'Action RPG, Open World' : 'Crime, Drama'}
                        className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                      />
                      {voice.isSupported && (
                        <MicFieldButton
                          active={voice.isListening && voice.activeTarget === 'genres'}
                          onClick={() =>
                            handleToggleFieldMic('genres', manualGenres, setManualGenres)
                          }
                          label="Genres"
                        />
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="manual-cast"
                      className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                    >
                      {isGames ? 'Developer / Studio' : 'Cast / Director'}
                    </label>
                    <div className="flex items-stretch gap-2">
                      <input
                        id="manual-cast"
                        type="text"
                        value={manualCast}
                        onChange={(e) => setManualCast(e.target.value)}
                        placeholder={
                          isGames
                            ? 'e.g. Team Cherry, FromSoftware'
                            : 'e.g. Michael Mann, Al Pacino'
                        }
                        className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                      />
                      {voice.isSupported && (
                        <MicFieldButton
                          active={voice.isListening && voice.activeTarget === 'cast'}
                          onClick={() =>
                            handleToggleFieldMic('cast', manualCast, setManualCast)
                          }
                          label={isGames ? 'Developer / Studio' : 'Cast / Director'}
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activeGenreChips.map((chip) => {
                    const selected = selectedGenresLower.has(chip.toLowerCase())
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() =>
                          setManualGenres((prev) => toggleChipInCommaList(prev, chip))
                        }
                        className={`border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          selected
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#777777] hover:border-[#333333] hover:text-white'
                        }`}
                      >
                        {chip}
                      </button>
                    )
                  })}
                </div>

                <div className="space-y-3 border border-[#1A1A1A] bg-[#000000] p-3.5">
                  <ImageUrlField
                    id="manual-poster-url"
                    label="Poster URL (optional)"
                    value={manualPosterUrl}
                    onChange={(val) => {
                      setManualPosterUrl(val)
                      if (manualError) setManualError('')
                    }}
                    aspect="poster"
                    previewAlt={manualTitle || 'Poster preview'}
                    hint="Paste any direct image link or a Wikipedia poster/article URL — DeepCut links to it externally without using backend storage."
                  />

                  <button
                    type="button"
                    onClick={() => setShowBackdropInput((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#888888] hover:text-white"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        showBackdropInput ? 'rotate-180' : ''
                      }`}
                    />
                    <span>
                      {showBackdropInput
                        ? 'Hide 16:9 backdrop URL'
                        : 'Add optional 16:9 backdrop / landscape URL'}
                    </span>
                  </button>

                  {showBackdropInput && (
                    <ImageUrlField
                      id="manual-backdrop-url"
                      label="Backdrop / Landscape URL (optional)"
                      value={manualBackdropUrl}
                      onChange={(val) => {
                        setManualBackdropUrl(val)
                        if (manualError) setManualError('')
                      }}
                      aspect="backdrop"
                      previewAlt={manualTitle || 'Backdrop preview'}
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-overview"
                    className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
                  >
                    Overview / Synopsis
                  </label>
                  <div className="flex items-start gap-2">
                    <textarea
                      id="manual-overview"
                      rows={2}
                      value={manualOverview}
                      onChange={(e) => setManualOverview(e.target.value)}
                      placeholder="Plot summary or short description..."
                      className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                    />
                    {voice.isSupported && (
                      <MicFieldButton
                        active={voice.isListening && voice.activeTarget === 'overview'}
                        onClick={() =>
                          handleToggleFieldMic('overview', manualOverview, setManualOverview, {
                            append: true,
                          })
                        }
                        label="Overview"
                      />
                    )}
                  </div>
                </div>

                {renderLoggingFields({ allowVoiceNote: true })}

                <div className="flex justify-end gap-2.5 border-t border-[#1A1A1A] pt-4">
                  <button
                    type="button"
                    onClick={handleRequestClose}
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
                      <DeepCutLoader size={16} />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    <span>
                      {saveToBucket ? 'Add to Bucket List' : 'Save to Archive'}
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
                      aria-pressed={searchScope === opt.id}
                      onClick={() => {
                        if (searchScope === opt.id) return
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
                  <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2">
                    <DeepCutLoader size={18} />
                  </span>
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
                <div className="space-y-3">
                  <div className="flex justify-center py-3">
                    <DeepCutLoader size={28} />
                  </div>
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
                    const alreadyInBucket = existingBucketIds?.has(entry.uid)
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
                            {alreadySaved ? (
                              <span className="text-[11px] font-semibold text-emerald-400">
                                Saved
                              </span>
                            ) : alreadyInBucket ? (
                              <span className="text-[11px] font-semibold text-amber-300">
                                In Bucket
                              </span>
                            ) : null}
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
