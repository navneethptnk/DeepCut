import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Info, PenLine, Shuffle } from 'lucide-react'
import { useIsMobile } from '../hooks/useIsMobile'
import { getRatingTier } from '../utils/ratings'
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

  if (!item) return null

  const tier = getRatingTier(item.ratingTier)
  const hasDistinctHeroBackdrop = Boolean(
    item.backdropHeroUrl && item.posterUrl && item.backdropHeroUrl !== item.posterUrl
  )
  const heroSrc = isMobile
    ? item.posterUrl || item.backdropHeroUrl || item.backdropCardUrl
    : item.backdropHeroUrl || item.backdropCardUrl || item.posterUrl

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
    <section className="relative h-[68vh] min-h-[480px] max-h-[820px] w-full overflow-hidden border-b border-[#1A1A1A] bg-[#000000] md:h-[78vh]">
      <AnimatePresence mode="wait">
        <motion.div
          key={`${item.id}-${isMobile ? 'm' : 'd'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: EASE }}
          className="absolute inset-0"
        >
          <CinemaImage
            src={heroSrc}
            fallbackSrc={item.posterUrl}
            alt={item.title}
            className="h-full w-full"
            imgClassName={
              isMobile || hasDistinctHeroBackdrop
                ? 'object-cover object-center'
                : 'object-cover object-[50%_22%]'
            }
          />
          <div className="absolute inset-0 bg-[#000000]/30" aria-hidden="true" />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 mx-auto flex h-full max-w-[1680px] flex-col justify-end px-4 pb-8 sm:px-8 sm:pb-12 lg:px-12 lg:pb-14">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <AnimatePresence mode="wait">
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.4, ease: EASE }}
              className="max-w-xl border border-white/15 bg-[#000000]/58 p-5 backdrop-blur-[6px] sm:p-7"
            >
              <p className="text-xs font-medium tracking-wide text-[#A3A3A3] sm:text-sm">
                {eyebrowParts.join(' · ')}
              </p>

              <h1 className="mt-2 font-display text-3xl leading-[1.06] font-extrabold text-white sm:text-5xl lg:text-[54px]">
                {item.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs sm:text-sm">
                <span className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 font-semibold ${tier.badgeClass}`}>
                  <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                  {tier.label}
                </span>
                {item.genres.length > 0 && (
                  <span className="text-[#999999]">{item.genres.slice(0, 3).join(' · ')}</span>
                )}
              </div>

              <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#D4D4D4] sm:text-[15px]">
                {item.overview}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenDetails(item)}
                  className="inline-flex items-center gap-2 border border-white bg-white px-5 py-2.5 text-sm font-bold text-black transition-colors duration-200 hover:border-[#FF2A2A] hover:bg-[#FF2A2A] hover:text-white"
                >
                  <Info className="h-4 w-4" />
                  <span>Open Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEditNote(item)}
                  className="inline-flex items-center gap-2 border border-white/25 bg-[#000000]/45 px-4 py-2.5 text-sm font-medium text-white transition-colors duration-200 hover:border-[#FF2A2A]"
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
