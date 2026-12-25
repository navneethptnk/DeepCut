import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { Bookmark, Check, LogIn, Plus, Sparkles, X } from 'lucide-react'
import { getRatingTier } from '../utils/ratings'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { CinemaImage } from './CinemaImage'

const EASE = [0.22, 1, 0.36, 1]

export function SharedRecommendationModal({
  item,
  isAuthenticated,
  alreadySaved = false,
  alreadyInArchive = false,
  onSaveToBucket,
  onSignInToSave,
  onDismiss,
}) {
  const tier = getRatingTier(item.ratingTier)
  const isGame = item.mediaType === 'game'

  useEffect(() => {
    const releaseScrollLock = acquireBodyScrollLock()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onDismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      releaseScrollLock()
    }
  }, [onDismiss])

  const metaLine = [
    isGame ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film',
    item.releaseYear,
    item.certification,
    item.runtimeDisplay,
    isGame && item.platforms?.length > 0 ? item.platforms.slice(0, 3).join(' / ') : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      onClick={onDismiss}
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto overscroll-contain bg-[#000000]/88 px-2.5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:items-center sm:px-6 sm:py-10"
    >
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.28, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Shared recommendation: ${item.title}`}
        className="w-full max-w-lg overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto"
      >
        <div className="flex items-center justify-between border-b border-[#1A1A1A] px-4 py-3 sm:px-5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-[0.14em] text-[#FF2A2A] uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            Friend Suggestion
          </span>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close shared suggestion"
            className="flex h-7 w-7 items-center justify-center border border-[#242424] text-[#888888] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex gap-4">
            {(() => {
              const posterSources = buildOrderedArtworkSources(
                [item.posterUrl, item.backdropCardUrl],
                'poster',
                item.mediaType === 'game' ? 'games' : 'cinema',
                item
              )
              return (
                <CinemaImage
                  src={posterSources[0] || null}
                  fallbackSrc={posterSources.slice(1)}
                  alt={item.title}
                  expectedOrientation="portrait"
                  className="aspect-[2/3] w-24 shrink-0 border border-[#1A1A1A] sm:w-28"
                />
              )
            })()}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#888888]">{metaLine}</p>
              <h2 className="mt-1 font-display text-xl leading-tight font-extrabold text-white sm:text-2xl">
                {item.title}
              </h2>

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 text-xs font-semibold ${tier.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                  {tier.label}
                </span>
                {item.genres?.length > 0 && (
                  <span className="text-xs text-[#777777]">
                    {item.genres.slice(0, 3).join(' · ')}
                  </span>
                )}
              </div>

              {item.overview && (
                <p className="mt-3 line-clamp-4 text-xs leading-relaxed text-[#CCCCCC] sm:text-sm">
                  {item.overview}
                </p>
              )}
            </div>
          </div>

          {item.memoryNote && (
            <div className="mt-4 border border-[#1A1A1A] border-l-2 border-l-[#FF2A2A] bg-[#000000] p-3.5">
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-white uppercase">
                <Bookmark className="h-3 w-3 text-[#FF2A2A]" />
                <span>Friend’s Note</span>
              </div>
              <p className="text-xs leading-relaxed whitespace-pre-line text-[#D4D4D4] sm:text-sm">
                {item.memoryNote}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#1A1A1A] pt-4">
            <button
              type="button"
              onClick={onDismiss}
              className="border border-[#242424] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#A3A3A3] transition-colors hover:border-[#444444] hover:text-white"
            >
              Close
            </button>

            {isAuthenticated ? (
              <button
                type="button"
                disabled={alreadySaved || alreadyInArchive}
                onClick={() => onSaveToBucket(item)}
                className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:border-emerald-500 disabled:bg-[#000000] disabled:text-emerald-300"
              >
                {alreadyInArchive ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>In Archive</span>
                  </>
                ) : alreadySaved ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>In Bucket List</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add to Bucket List</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignInToSave || onDismiss}
                className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Sign In to Save</span>
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
