import { memo, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Coffee, Heart, Info, PenLine, Pin, PinOff } from 'lucide-react'
import { useIsMobile, useIsTouchDevice } from '../hooks/useIsMobile'
import { useRatingDisplayMode } from '../hooks/useRatingDisplayMode'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { formatVerdictWithRating, getRatingTier } from '../utils/ratings'
import { CinemaImage } from './CinemaImage'

const EASE = [0.22, 1, 0.36, 1]

export const ArchiveCard = memo(function ArchiveCard({
  item,
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onToggleComfort,
  onLongPress,
  onHoverStateChange,
  gridMode = false,
}) {
  const isMobile = useIsMobile()
  const isTouch = useIsTouchDevice()
  const [expanded, setExpanded] = useState(false)
  const timerRef = useRef(null)
  const longPressTimerRef = useRef(null)
  const touchStartRef = useRef(null)
  const suppressNextClickRef = useRef(false)

  const tier = getRatingTier(item.ratingTier)
  const ratingMode = useRatingDisplayMode()

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current)
    }
  }, [])

  const handleMouseEnter = () => {
    if (isMobile || isTouch || window.matchMedia('(hover: none)').matches) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setExpanded(true)
      onHoverStateChange?.(true)
    }, 260)
  }

  const handleMouseLeave = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    if (expanded) {
      setExpanded(false)
      onHoverStateChange?.(false)
    }
  }

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
    touchStartRef.current = null
  }

  const handleTouchStart = (e) => {
    if ((!isMobile && !isTouch) || e.touches.length !== 1) return
    const touch = e.touches[0]
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
    suppressNextClickRef.current = false
    longPressTimerRef.current = setTimeout(() => {
      suppressNextClickRef.current = true
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(12)
      }
      onLongPress?.(item)
    }, 420)
  }

  const handleTouchMove = (e) => {
    if (!touchStartRef.current || e.touches.length !== 1) return
    const touch = e.touches[0]
    const dx = Math.abs(touch.clientX - touchStartRef.current.x)
    const dy = Math.abs(touch.clientY - touchStartRef.current.y)
    if (dx > 8 || dy > 8) {
      clearLongPress()
    }
  }

  const handleCardClick = () => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    onOpenDetails(item)
  }

  const mediaSection = item.mediaType === 'game' ? 'games' : 'cinema'
  const cardSources = isMobile
    ? buildOrderedArtworkSources(
        [item.posterUrl, item.backdropCardUrl, item.backdropHeroUrl],
        'poster',
        mediaSection,
        item
      )
    : buildOrderedArtworkSources(
        [item.backdropCardUrl, item.backdropHeroUrl, item.posterUrl],
        'card',
        mediaSection,
        item
      )
  const primaryPosterSrc = cardSources[0] || null
  const fallbackPosterSources = cardSources.slice(1)

  const sizeClass = gridMode
    ? 'w-full aspect-[2/3] md:aspect-video md:w-[290px]'
    : 'w-[156px] shrink-0 aspect-[2/3] sm:w-[172px] md:w-[280px] md:aspect-video lg:w-[304px]'

  return (
    <div
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      onContextMenu={(e) => {
        if (isMobile || isTouch) {
          e.preventDefault()
          onLongPress?.(item)
        }
      }}
      style={{ WebkitTouchCallout: 'none' }}
      className={`pointer-events-auto relative snap-start select-none ${sizeClass} ${
        expanded ? 'z-50' : 'z-10'
      }`}
    >
      <div
        onClick={handleCardClick}
        className={`relative w-full cursor-pointer border bg-[#000000] transition-colors duration-200 active:opacity-80 md:active:opacity-100 ${
          expanded ? 'border-[#FF2A2A]' : 'border-[#1A1A1A] hover:border-[#444444]'
        }`}
      >
        <div
          className={`relative w-full overflow-hidden ${
            isMobile ? 'aspect-[2/3]' : 'aspect-video'
          }`}
        >
          <CinemaImage
            src={primaryPosterSrc}
            fallbackSrc={fallbackPosterSources}
            alt={item.title}
            expectedOrientation={isMobile ? 'portrait' : 'landscape'}
            className="h-full w-full"
            imgClassName="object-cover object-center"
          />

          <div className="absolute right-0 bottom-0 left-0 bg-[#000000]/85 px-2.5 py-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate font-display text-sm font-bold text-white sm:text-[15px]">
                {item.title}
              </h3>
              <span
                className={`h-2 w-2 shrink-0 ${tier.dotClass}`}
                title={tier.label}
                aria-label={tier.label}
              />
            </div>
            <p className="mt-0.5 truncate text-xs text-[#888888]">
              {[
                item.releaseYear,
                item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film',
                item.mediaType === 'game' && item.platforms?.length > 0
                  ? item.platforms.slice(0, 2).join(' / ')
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {expanded && !isMobile && (
            <motion.div
              key="hover-drawer"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE }}
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full right-[-1px] left-[-1px] z-50 border border-t-0 border-[#FF2A2A] bg-[#000000] will-change-[transform,opacity]"
            >
              <div className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-semibold ${tier.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                    {formatVerdictWithRating(item.ratingTier, item.userRating, ratingMode)}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onOpenDetails(item)}
                      className="flex h-7 w-7 items-center justify-center border border-white bg-white text-black transition-colors duration-150 hover:border-[#FF2A2A] hover:bg-[#FF2A2A] hover:text-white"
                      title="Open Details"
                      aria-label="Open Details"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditNote(item)}
                      className="flex h-7 w-7 items-center justify-center border border-[#242424] bg-[#000000] text-[#CCCCCC] transition-colors duration-150 hover:border-[#FF2A2A] hover:text-white"
                      title="Edit Note"
                      aria-label="Edit Note"
                    >
                      <PenLine className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onPinToHero(item)}
                      className={`flex h-7 w-7 items-center justify-center border transition-colors duration-150 ${
                        item.isPinnedHero
                          ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
                          : 'border-[#242424] bg-[#000000] text-[#CCCCCC] hover:border-[#FF2A2A] hover:text-white'
                      }`}
                      title={item.isPinnedHero ? 'Unpin from Hero' : 'Pin to Hero'}
                      aria-label={item.isPinnedHero ? 'Unpin from Hero' : 'Pin to Hero'}
                    >
                      {item.isPinnedHero ? (
                        <PinOff className="h-3 w-3" />
                      ) : (
                        <Pin className="h-3 w-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleComfort?.(item)}
                      className={`flex h-7 w-7 items-center justify-center border transition-colors duration-150 ${
                        item.isComfort
                          ? 'border-amber-500 bg-[#000000] text-amber-300'
                          : 'border-[#242424] bg-[#000000] text-[#888888] hover:border-[#FF2A2A] hover:text-white'
                      }`}
                      title={item.isComfort ? 'Remove from Comfort Space' : 'Add to Comfort Space'}
                      aria-label={item.isComfort ? 'Remove from Comfort Space' : 'Add to Comfort Space'}
                    >
                      <Coffee className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(item)}
                      className={`flex h-7 w-7 items-center justify-center border transition-colors duration-150 ${
                        item.isFavorite
                          ? 'border-rose-500 bg-[#000000] text-rose-400'
                          : 'border-[#242424] bg-[#000000] text-[#888888] hover:border-[#FF2A2A] hover:text-white'
                      }`}
                      title={item.isFavorite ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}
                      aria-label={item.isFavorite ? 'Remove from Hall of Fame' : 'Feature in Hall of Fame'}
                    >
                      <Heart
                        className={`h-3 w-3 ${
                          item.isFavorite ? 'fill-rose-500 text-rose-500' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {(item.certification ||
                  item.runtimeDisplay ||
                  item.platforms?.length > 0 ||
                  item.genres.length > 0) && (
                  <p className="mt-2 truncate text-[11px] text-[#777777]">
                    {[
                      item.certification,
                      item.runtimeDisplay,
                      ...(item.genres.length > 0 ? item.genres.slice(0, 2) : []),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}

                <p
                  onClick={() => onOpenDetails(item)}
                  className="mt-1.5 line-clamp-2 cursor-pointer text-xs leading-relaxed text-[#B3B3B3] transition-colors duration-150 hover:text-white"
                >
                  {item.overview}
                </p>

                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleComfort?.(item)}
                    className={`flex items-center justify-center gap-1 border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                      item.isComfort
                        ? 'border-amber-500 bg-[#140D02] text-amber-200'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#AAAAAA] hover:border-[#FF2A2A] hover:text-white'
                    }`}
                  >
                    <Coffee className="h-3 w-3 shrink-0" />
                    <span className="truncate">Comfort</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item)}
                    className={`flex items-center justify-center gap-1 border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                      item.isFavorite
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#AAAAAA] hover:border-[#FF2A2A] hover:text-white'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 shrink-0 ${
                        item.isFavorite ? 'fill-[#FF2A2A] text-[#FF2A2A]' : ''
                      }`}
                    />
                    <span className="truncate">Hall of Fame</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
})
