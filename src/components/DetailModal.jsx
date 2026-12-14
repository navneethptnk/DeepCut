import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Bookmark,
  Check,
  ChevronDown,
  Coffee,
  Heart,
  PenLine,
  Pin,
  PinOff,
  Plus,
  RefreshCw,
  Share2,
  Trash2,
  X,
} from 'lucide-react'
import { deriveItemCategories } from '../utils/categorizer'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { CinemaImage } from './CinemaImage'
import { VerdictSelector } from './VerdictSelector'

const EASE = [0.22, 1, 0.36, 1]

export function DetailModal({
  item,
  initialEditMode = false,
  onClose,
  onUpdate,
  onRemove,
  onPinToHero,
  onShare,
  onRefreshMetadata,
}) {
  const [editing, setEditing] = useState(initialEditMode)
  const [refreshingMeta, setRefreshingMeta] = useState(false)
  const [copiedShare, setCopiedShare] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [memoryNote, setMemoryNote] = useState(item.memoryNote || '')
  const [certification, setCertification] = useState(item.certification || '')
  const [dateWatched, setDateWatched] = useState(item.dateWatched || '')
  const [tags, setTags] = useState(item.customTags || [])
  const [tagInput, setTagInput] = useState('')
  const [posterUrlInput, setPosterUrlInput] = useState(item.posterUrl || '')
  const [backdropUrlInput, setBackdropUrlInput] = useState(
    item.backdropHeroUrl || item.backdropCardUrl || ''
  )

  const mediaSection = item.mediaType === 'game' ? 'games' : 'cinema'
  const bannerSources = buildOrderedArtworkSources(
    [item.backdropHeroUrl, item.backdropCardUrl, item.posterUrl],
    'hero',
    mediaSection,
    item
  )

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const handleVerdictChange = (nextTier) => {
    if (nextTier !== item.ratingTier) {
      onUpdate(item.id, { ratingTier: nextTier })
    }
  }

  const handleAddTag = () => {
    const cleaned = tagInput.trim()
    if (!cleaned) return
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTags([...tags, cleaned])
    }
    setTagInput('')
  }

  const handleSave = (e) => {
    e.preventDefault()
    const pendingTag = tagInput.trim()
    const finalTags =
      pendingTag && !tags.some((t) => t.toLowerCase() === pendingTag.toLowerCase())
        ? [...tags, pendingTag]
        : tags

    const initialPoster = item.posterUrl || ''
    const initialBackdrop = item.backdropHeroUrl || item.backdropCardUrl || ''
    const nextPosterInput = posterUrlInput.trim()
    const nextBackdropInput = backdropUrlInput.trim()

    const patch = {
      memoryNote: memoryNote.trim(),
      certification: certification.trim().toUpperCase(),
      customTags: finalTags,
      dateWatched,
    }

    if (nextPosterInput !== initialPoster) {
      patch.posterUrl = nextPosterInput || item.posterUrl || null
    }
    if (nextBackdropInput !== initialBackdrop) {
      const nextBackdrop = nextBackdropInput || null
      patch.backdropCardUrl = nextBackdrop
      patch.backdropHeroUrl = nextBackdrop
    }

    onUpdate(item.id, patch)
    setTagInput('')
    setEditing(false)
    setShowAdvanced(false)
  }

  const isGame = item.mediaType === 'game'
  const metaLine = [
    isGame ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film',
    item.releaseYear,
    item.certification,
    item.runtimeDisplay,
    isGame && item.platforms?.length > 0 ? item.platforms.slice(0, 3).join(' / ') : null,
    item.tmdbRating !== null
      ? `${item.source === 'omdb' ? 'IMDb' : 'TMDB'} ${item.tmdbRating.toFixed(1)}`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-[#000000]/85 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-4 sm:items-center sm:px-6 sm:py-10"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.28, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={item.title}
        className="relative w-full max-w-3xl border border-[#242424] bg-[#000000] sm:my-auto"
      >
        <div className="relative h-56 w-full border-b border-[#1A1A1A] sm:h-72">
          <CinemaImage
            src={bannerSources[0] || null}
            fallbackSrc={bannerSources.slice(1)}
            alt={item.title}
            priority
            expectedOrientation="landscape"
            className="h-full w-full"
            imgClassName="object-cover object-center"
          />
          <div className="absolute inset-0 bg-[#000000]/55" aria-hidden="true" />

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="absolute top-4 right-4 z-20 flex h-9 w-9 items-center justify-center border border-[#2A2A2A] bg-[#000000] text-white transition-colors duration-150 hover:border-[#FF2A2A]"
          >
            <X className="h-5 w-5" />
          </button>

          <div className="absolute right-4 bottom-4 left-4 z-10 flex items-end justify-between gap-3 sm:right-7 sm:bottom-6 sm:left-7 sm:gap-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#CCCCCC] sm:text-sm">{metaLine}</p>
              <h2 className="mt-1 font-display text-xl leading-tight font-extrabold text-white sm:text-3xl">
                {item.title}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {onShare && (
                <button
                  type="button"
                  onClick={async () => {
                    const result = await onShare(item)
                    if (result?.method === 'copied' || result?.method === 'native') {
                      setCopiedShare(true)
                      window.setTimeout(() => setCopiedShare(false), 1800)
                    }
                  }}
                  className={`flex h-8 w-8 items-center justify-center gap-1.5 border transition-colors duration-150 sm:h-9 sm:w-auto sm:px-3 ${
                    copiedShare
                      ? 'border-emerald-500 bg-[#000000] text-emerald-400'
                      : 'border-[#2A2A2A] bg-[#000000] text-white hover:border-[#FF2A2A]'
                  }`}
                  title={copiedShare ? 'Shared!' : 'Share Suggestion'}
                  aria-label="Share title"
                >
                  {copiedShare ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
                  <span className="hidden text-xs font-semibold sm:inline">Share</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onPinToHero(item)}
                className={`flex h-8 w-8 items-center justify-center border transition-colors duration-150 sm:h-9 sm:w-9 ${
                  item.isPinnedHero
                    ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
                    : 'border-[#2A2A2A] bg-[#000000] text-white hover:border-[#FF2A2A]'
                }`}
                title={item.isPinnedHero ? 'Unpin from Hero' : 'Pin to Hero'}
                aria-label={item.isPinnedHero ? 'Unpin from Hero' : 'Pin to Hero'}
              >
                {item.isPinnedHero ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => onUpdate(item.id, { isComfort: !item.isComfort })}
                aria-label={item.isComfort ? 'Remove from Comfort Space' : 'Add to Comfort Space'}
                aria-pressed={Boolean(item.isComfort)}
                className={`flex h-8 w-8 items-center justify-center border transition-colors duration-150 sm:h-9 sm:w-9 ${
                  item.isComfort
                    ? 'border-amber-500 bg-[#000000] text-amber-300'
                    : 'border-[#2A2A2A] bg-[#000000] text-[#888888] hover:border-[#FF2A2A] hover:text-white'
                }`}
                title={item.isComfort ? 'Remove from Comfort Space' : 'Add to Comfort Space'}
              >
                <Coffee className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => onUpdate(item.id, { isFavorite: !item.isFavorite })}
                aria-label={item.isFavorite ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}
                aria-pressed={Boolean(item.isFavorite)}
                className={`flex h-8 w-8 items-center justify-center border transition-colors duration-150 sm:h-9 sm:w-9 ${
                  item.isFavorite
                    ? 'border-rose-500 bg-[#000000] text-rose-400'
                    : 'border-[#2A2A2A] bg-[#000000] text-[#888888] hover:border-[#FF2A2A] hover:text-white'
                }`}
                title={item.isFavorite ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}
              >
                <Heart
                  className={`h-4 w-4 ${item.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-6 p-5 sm:p-7">
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-[#666666] uppercase">
              Your Verdict
            </span>
            <VerdictSelector
              value={item.ratingTier}
              onChange={handleVerdictChange}
              layoutId={`detail-verdict-${item.id}`}
            />

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                aria-pressed={Boolean(item.isComfort)}
                onClick={() => onUpdate(item.id, { isComfort: !item.isComfort })}
                className={`flex items-center justify-between border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  item.isComfort
                    ? 'border-amber-500 bg-[#140D02] text-amber-200'
                    : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Coffee
                    className={`h-4 w-4 ${item.isComfort ? 'text-amber-300' : 'text-[#888888]'}`}
                  />
                  <span>Comfort Space</span>
                </span>
                <span
                  className={`font-mono text-[10px] tracking-wider uppercase ${
                    item.isComfort ? 'text-amber-300' : 'text-[#666666]'
                  }`}
                >
                  {item.isComfort ? 'Pinned' : 'Add'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={Boolean(item.isFavorite)}
                onClick={() => onUpdate(item.id, { isFavorite: !item.isFavorite })}
                className={`flex items-center justify-between border px-3.5 py-2.5 text-xs font-semibold transition-colors ${
                  item.isFavorite
                    ? 'border-[#FF2A2A] bg-[#140505] text-white'
                    : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Heart
                    className={`h-4 w-4 ${
                      item.isFavorite ? 'fill-[#FF2A2A] text-[#FF2A2A]' : 'text-[#888888]'
                    }`}
                  />
                  <span>Hall of Fame</span>
                </span>
                <span
                  className={`font-mono text-[10px] tracking-wider uppercase ${
                    item.isFavorite ? 'text-[#FF2A2A]' : 'text-[#666666]'
                  }`}
                >
                  {item.isFavorite ? 'Featured' : 'Feature'}
                </span>
              </button>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#E0E0E0] sm:text-[15px]">
            {item.overview || 'No synopsis recorded for this title.'}
          </p>

          {!editing ? (
            <div className="border border-[#1A1A1A] border-l-2 border-l-[#FF2A2A] bg-[#000000] p-4">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-white uppercase">
                  <Bookmark className="h-3.5 w-3.5 text-[#FF2A2A]" />
                  <span>Memory Note</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#888888] transition-colors hover:text-white"
                >
                  <PenLine className="h-3 w-3" /> Edit
                </button>
              </div>
              {item.memoryNote ? (
                <p className="text-sm leading-relaxed whitespace-pre-line text-[#D4D4D4]">
                  {item.memoryNote}
                </p>
              ) : (
                <p className="text-sm italic text-[#666666]">
                  No memory note saved yet.
                </p>
              )}
            </div>
          ) : (
            <form
              onSubmit={handleSave}
              className="space-y-4 border border-[#1A1A1A] bg-[#000000] p-4"
            >
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                  Memory Note
                </label>
                <textarea
                  rows={3}
                  value={memoryNote}
                  onChange={(e) => setMemoryNote(e.target.value)}
                  placeholder="Favorite quote, unforgettable scene, or personal memory..."
                  className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#888888] hover:text-white"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    showAdvanced ? 'rotate-180' : ''
                  }`}
                />
                <span>{showAdvanced ? 'Hide extra fields' : 'Date, tags & image URLs'}</span>
              </button>

              <AnimatePresence initial={false}>
                {showAdvanced && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: EASE }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                          {isGame ? 'ESRB Rating' : 'Certification'}
                        </label>
                        <input
                          type="text"
                          value={certification}
                          onChange={(e) => setCertification(e.target.value)}
                          placeholder={isGame ? 'M, T, E10+, E...' : 'R, PG-13, PG, TV-MA...'}
                          className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                          {isGame ? 'Date Played' : 'Date Watched'}
                        </label>
                        <div className="flex items-center gap-2">
                          <input
                            type="date"
                            value={dateWatched}
                            onChange={(e) => setDateWatched(e.target.value)}
                            className="min-w-0 flex-1 border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-base text-white focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => setDateWatched(new Date().toISOString().slice(0, 10))}
                            className="shrink-0 border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-xs font-medium text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white"
                          >
                            Today
                          </button>
                          {dateWatched && (
                            <button
                              type="button"
                              onClick={() => setDateWatched('')}
                              className="shrink-0 border border-[#1A1A1A] bg-[#000000] px-2 py-1.5 text-xs text-[#777777] hover:text-white"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                          Vertical Poster URL
                        </label>
                        <input
                          type="url"
                          value={posterUrlInput}
                          onChange={(e) => setPosterUrlInput(e.target.value)}
                          placeholder="https://..."
                          className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-xs text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                          Horizontal Backdrop URL
                        </label>
                        <input
                          type="url"
                          value={backdropUrlInput}
                          onChange={(e) => setBackdropUrlInput(e.target.value)}
                          placeholder="https://..."
                          className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-xs text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
                        Tags
                      </label>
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
                      {tags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 border border-[#2A2A2A] bg-[#000000] px-2.5 py-0.5 text-xs text-white"
                            >
                              {tag}
                              <button
                                type="button"
                                onClick={() => setTags(tags.filter((t) => t !== tag))}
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
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1A1A1A] pt-3">
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="border border-rose-500 bg-rose-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Confirm Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="border border-[#2A2A2A] px-2.5 py-1 text-xs text-[#B3B3B3] hover:text-white"
                    >
                      Keep
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false)
                      setShowAdvanced(false)
                    }}
                    className="border border-[#2A2A2A] px-3.5 py-1.5 text-xs font-semibold text-[#B3B3B3] hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF2A2A]"
                  >
                    <Check className="h-3.5 w-3.5" /> Save
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#1A1A1A] pt-4 text-xs text-[#888888]">
            <div className="space-y-1">
              {isGame && item.platforms?.length > 0 && (
                <p>
                  <span className="text-[#666666]">Platforms: </span>
                  <span className="text-[#CCCCCC]">{item.platforms.join(' · ')}</span>
                </p>
              )}
              {item.cast.length > 0 && (
                <p>
                  <span className="text-[#666666]">{isGame ? 'Developer: ' : 'Cast: '}</span>
                  <span className="text-[#CCCCCC]">{item.cast.slice(0, 4).join(', ')}</span>
                </p>
              )}
              {item.genres.length > 0 && (
                <p>
                  <span className="text-[#666666]">Genres: </span>
                  <span className="text-[#CCCCCC]">{item.genres.join(' · ')}</span>
                </p>
              )}
              <p>
                <span className="text-[#666666]">Categories: </span>
                <span className="text-[#CCCCCC]">{deriveItemCategories(item).join(' · ')}</span>
              </p>
            </div>

            <div className="flex items-center gap-4">
              {item.dateWatched && (
                <span>
                  {isGame ? 'Played' : 'Watched'} {item.dateWatched}
                </span>
              )}
              {!editing && onRefreshMetadata && (
                <button
                  type="button"
                  disabled={refreshingMeta}
                  onClick={async () => {
                    setRefreshingMeta(true)
                    try {
                      await onRefreshMetadata(item)
                    } finally {
                      setRefreshingMeta(false)
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-[#888888] transition-colors hover:text-white disabled:opacity-50"
                  title="Re-fetch posters & metadata for this title"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingMeta ? 'animate-spin text-[#FF2A2A]' : ''}`} />
                  <span>{refreshingMeta ? 'Refreshing…' : 'Refresh Art & Metadata'}</span>
                </button>
              )}
              {!editing &&
                (!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="text-[#666666] transition-colors hover:text-rose-400"
                  >
                    Remove
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      className="border border-rose-500 bg-rose-600 px-2.5 py-1 text-white"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-[#888888] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
