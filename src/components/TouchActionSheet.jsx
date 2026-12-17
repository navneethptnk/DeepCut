import { useEffect } from 'react'
import { motion, useDragControls } from 'framer-motion'
import { Coffee, Heart, Info, PenLine, Pin, PinOff, Share2, X } from 'lucide-react'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { CinemaImage } from './CinemaImage'
import { VerdictSelector } from './VerdictSelector'

const EASE = [0.22, 1, 0.36, 1]

export function TouchActionSheet({
  item,
  onClose,
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onToggleComfort,
  onShare,
  onChangeVerdict,
}) {
  const dragControls = useDragControls()
  const posterSources = buildOrderedArtworkSources(
    [item.posterUrl, item.backdropCardUrl],
    'poster',
    item.mediaType === 'game' ? 'games' : 'cinema',
    item
  )

  useEffect(() => {
    const releaseScrollLock = acquireBodyScrollLock()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      releaseScrollLock()
    }
  }, [onClose])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#000000]/80"
    >
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.3, ease: EASE }}
        drag="y"
        dragControls={dragControls}
        dragListener={false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.45 }}
        onDragEnd={(_event, info) => {
          if (info.offset.y > 90 || info.velocity.y > 420) {
            onClose()
          }
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${item.title} actions`}
        className="max-h-[88dvh] w-full max-w-xl overflow-y-auto overscroll-contain border border-b-0 border-[#242424] bg-[#000000] pb-[env(safe-area-inset-bottom)]"
      >
        <div
          onPointerDown={(e) => dragControls.start(e)}
          className="flex touch-none cursor-grab justify-center pt-3 pb-2 active:cursor-grabbing"
          aria-hidden="true"
        >
          <span className="h-[2px] w-10 bg-[#2A2A2A]" />
        </div>
        <div className="flex items-start gap-3.5 border-b border-[#1A1A1A] p-4">
          <CinemaImage
            src={posterSources[0] || null}
            fallbackSrc={posterSources.slice(1)}
            alt={item.title}
            expectedOrientation="portrait"
            className="aspect-[2/3] w-16 shrink-0 border border-[#1A1A1A]"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate font-display text-lg font-bold text-white">
                  {item.title}
                </h3>
                <p className="text-xs text-[#888888]">
                  {[
                    item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film',
                    item.releaseYear,
                    item.certification,
                    item.runtimeDisplay,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close quick actions"
                className="flex h-8 w-8 shrink-0 items-center justify-center border border-[#1A1A1A] text-[#888888] active:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#B3B3B3]">
              {item.overview}
            </p>
          </div>
        </div>

        <div className="border-b border-[#1A1A1A] p-4">
          <VerdictSelector
            value={item.ratingTier}
            onChange={(nextTier) => onChangeVerdict?.(item, nextTier)}
            layoutId={`sheet-verdict-${item.id}`}
            compact
          />
        </div>

        <div className="divide-y divide-[#1A1A1A]">
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenDetails(item)
            }}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
          >
            <Info className="h-4 w-4 text-white" />
            <span>Open Full Details</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose()
              onEditNote(item)
            }}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
          >
            <PenLine className="h-4 w-4 text-[#B3B3B3]" />
            <span>Edit Memory Note</span>
          </button>

          {onShare && (
            <button
              type="button"
              onClick={() => {
                onShare(item)
                onClose()
              }}
              className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
            >
              <Share2 className="h-4 w-4 text-[#B3B3B3]" />
              <span>Share Recommendation</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onPinToHero(item)
              onClose()
            }}
            className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
          >
            {item.isPinnedHero ? (
              <PinOff className="h-4 w-4 text-[#FF2A2A]" />
            ) : (
              <Pin className="h-4 w-4 text-[#B3B3B3]" />
            )}
            <span>{item.isPinnedHero ? 'Unpin from Hero' : 'Pin to Hero'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleComfort?.(item)
              onClose()
            }}
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
          >
            <span className="flex items-center gap-3">
              <Coffee
                className={`h-4 w-4 ${
                  item.isComfort ? 'text-amber-300' : 'text-[#B3B3B3]'
                }`}
              />
              <span>{item.isComfort ? 'Remove from Comfort Space' : 'Comfort Space'}</span>
            </span>
            {item.isComfort && (
              <span className="border border-amber-500 px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-amber-300 uppercase">
                Comfort
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleFavorite(item)
              onClose()
            }}
            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left text-sm font-medium text-white active:bg-[#111111]"
          >
            <span className="flex items-center gap-3">
              <Heart
                className={`h-4 w-4 ${
                  item.isFavorite ? 'fill-[#FF2A2A] text-[#FF2A2A]' : 'text-[#B3B3B3]'
                }`}
              />
              <span>{item.isFavorite ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}</span>
            </span>
            {item.isFavorite && (
              <span className="border border-[#FF2A2A] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[#FF2A2A] uppercase">
                Fame
              </span>
            )}
          </button>
        </div>

        <div className="border-t border-[#1A1A1A] p-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full border border-[#242424] bg-[#000000] py-3 text-xs font-semibold tracking-wider text-[#B3B3B3] uppercase active:bg-[#111111]"
          >
            Cancel
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
