import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Info, PenLine, Shuffle } from 'lucide-react'
import { useIsMobile } from '../hooks/useIsMobile'
import { useRatingDisplayMode } from '../hooks/useRatingDisplayMode'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { formatVerdictWithRating, getRatingTier } from '../utils/ratings'
import { CinemaImage } from './CinemaImage'

const EASE = [0.22, 1, 0.36, 1]

export function HeroBillboard({
  item,
  totalFeatured,
  onOpenDetails,
  onEditNote,
  onCycleHero,
  onShuffleHero,
}) {
  const isMobile = useIsMobile()
  const ratingMode = useRatingDisplayMode()

  if (!item) return null

  const tier = getRatingTier(item.ratingTier)
  const verdictDisplay = formatVerdictWithRating(item.ratingTier, item.userRating, ratingMode)
  const mediaSection = item.mediaType === 'game' ? 'games' : 'cinema'

  const desktopSources = buildOrderedArtworkSources(
    [item.backdropHeroUrl, item.backdropCardUrl, item.posterUrl],
    'hero',
    mediaSection,
    item
  )
  const mobileSources = buildOrderedArtworkSources(
    [item.posterUrl, item.backdropHeroUrl, item.backdropCardUrl],
    'poster',
    mediaSection,
    item
  )

  const activeSources = isMobile ? mobileSources : desktopSources
  const primarySrc = activeSources[0] || null
  const fallbackSources = activeSources.slice(1)

  const typeLabel =
    item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film'
  const platformSummary =
    item.mediaType === 'game' && item.platforms?.length > 0
      ? item.platforms.slice(0, 3).join(' / ')
      : null

  const eyebrowParts = [
    item.isPinnedHero ? 'Pinned' : null,
    typeLabel,
    item.releaseYear,
    item.certification,
    item.runtimeDisplay,
    platformSummary,
  ].filter(Boolean)

  return (
    <section className="relative mt-[calc(env(safe-area-inset-top)+3.5rem)] h-[64dvh] min-h-[440px] max-h-[820px] w-full overflow-hidden border-t border-b border-[#1A1A1A] bg-[#000000] sm:mt-[calc(env(safe-area-inset-top)+4.375rem)] md:mt-0 md:h-[78dvh] md:border-t-0">
      <AnimatePresence initial={false}>
        <motion.div
          key={`${item.id}-${isMobile ? 'm' : 'd'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          className="absolute inset-0 will-change-[opacity]"
        >
          <CinemaImage
            src={primarySrc}
            fallbackSrc={fallbackSources}
            alt={item.title}
            priority
            expectedOrientation={isMobile ? 'portrait' : 'landscape'}
            className="h-full w-full"
            imgClassName="object-cover object-center"
          />
          <div className="absolute inset-0 bg-[#000000]/30" aria-hidden="true" />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] flex-col justify-end px-4 pt-6 pb-7 sm:px-8 sm:pb-12 md:pt-24 lg:px-12 lg:pb-14">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={item.id}
              data-tour="hero-feature"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="max-w-xl border border-white/15 bg-[#000000]/72 p-4 will-change-[transform,opacity] md:bg-[#000000]/60 md:backdrop-blur-[6px] sm:p-6 lg:p-7"
            >
              <p className="text-xs font-medium tracking-wide text-[#A3A3A3] sm:text-sm">
                {eyebrowParts.join(' · ')}
              </p>

              <h1 className="mt-2 font-display text-[26px] leading-[1.08] font-extrabold text-white sm:text-4xl lg:text-[50px]">
                {item.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                <span className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 font-semibold ${tier.badgeClass}`}>
                  <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                  {verdictDisplay}
                </span>
                {item.genres.length > 0 && (
                  <span className="text-[#999999]">{item.genres.slice(0, 3).join(' · ')}</span>
                )}
              </div>

              <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#D4D4D4] sm:text-[15px]">
                {item.overview}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-5 sm:gap-3">
                <button
                  type="button"
                  onClick={() => onOpenDetails(item)}
                  className="inline-flex items-center gap-2 border border-white bg-white px-4 py-2 text-xs font-bold text-black transition-colors duration-200 hover:border-[#FF2A2A] hover:bg-[#FF2A2A] hover:text-white sm:px-5 sm:py-2.5 sm:text-sm"
                >
                  <Info className="h-4 w-4" />
                  <span>Open Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEditNote(item)}
                  className="inline-flex items-center gap-2 border border-white/25 bg-[#000000]/45 px-3.5 py-2 text-xs font-medium text-white transition-colors duration-200 hover:border-[#FF2A2A] sm:px-4 sm:py-2.5 sm:text-sm"
                >
                  <PenLine className="h-4 w-4" />
                  <span>Edit Note</span>
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          {totalFeatured > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onCycleHero(-1)}
                className="flex h-9 w-9 items-center justify-center border border-[#1A1A1A] bg-[#000000]/90 text-[#B3B3B3] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white"
                title="Previous title"
                aria-label="Previous title"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onShuffleHero}
                className="flex h-9 w-9 items-center justify-center border border-[#1A1A1A] bg-[#000000]/90 text-[#B3B3B3] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white"
                title="Shuffle featured title"
                aria-label="Shuffle featured title"
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onCycleHero(1)}
                className="flex h-9 w-9 items-center justify-center border border-[#1A1A1A] bg-[#000000]/90 text-[#B3B3B3] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white"
                title="Next title"
                aria-label="Next title"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
