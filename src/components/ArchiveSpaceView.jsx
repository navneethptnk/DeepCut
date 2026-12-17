import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowDownWideNarrow,
  ArrowLeft,
  ArrowUpNarrowWide,
  Clock,
  Search,
  X,
} from 'lucide-react'
import { sortItemsByOrder } from '../utils/categorizer'
import { RATING_TIERS } from '../utils/ratings'
import { ArchiveCard } from './ArchiveCard'

const EASE = [0.22, 1, 0.36, 1]
const PAGE_SIZE = 36

const SORT_OPTIONS = [
  { id: 'added', label: 'Added', icon: Clock },
  { id: 'newest', label: 'New → Old', icon: ArrowDownWideNarrow },
  { id: 'oldest', label: 'Old → New', icon: ArrowUpNarrowWide },
]

export function ArchiveSpaceView({
  title,
  subtitle,
  items,
  section = 'cinema',
  showTypeFilter = false,
  initialVerdict = 'ALL',
  initialSortOrder = 'added',
  onBack,
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onToggleComfort,
  onLongPress,
  onOpenAdd,
}) {
  const isGames = section === 'games'
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [verdictFilter, setVerdictFilter] = useState(initialVerdict)
  const [sortOrder, setSortOrder] = useState(initialSortOrder)
  const [localQuery, setLocalQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const sentinelRef = useRef(null)

  const filteredItems = useMemo(() => {
    const q = localQuery.trim().toLowerCase()
    const matching = items.filter((item) => {
      if (showTypeFilter && !isGames && typeFilter !== 'ALL') {
        if (item.mediaType !== typeFilter) return false
      }
      if (verdictFilter !== 'ALL' && item.ratingTier !== verdictFilter) {
        return false
      }
      if (q) {
        const text = [
          item.title,
          item.releaseYear,
          ...(item.genres || []),
          ...(item.platforms || []),
          ...(item.cast || []),
          ...(item.customTags || []),
        ]
          .join(' ')
          .toLowerCase()
        if (!text.includes(q)) return false
      }
      return true
    })

    return sortItemsByOrder(matching, sortOrder)
  }, [items, showTypeFilter, isGames, typeFilter, verdictFilter, localQuery, sortOrder])

  const effectiveVisibleCount = Math.min(visibleCount, filteredItems.length)
  const visibleItems = useMemo(
    () => filteredItems.slice(0, effectiveVisibleCount),
    [filteredItems, effectiveVisibleCount]
  )
  const hasMore = effectiveVisibleCount < filteredItems.length

  useEffect(() => {
    if (!hasMore) return undefined
    const el = sentinelRef.current
    if (!el) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => prev + PAGE_SIZE)
        }
      },
      { rootMargin: '220px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasMore, filteredItems.length])

  const resetFilters = () => {
    setTypeFilter('ALL')
    setVerdictFilter('ALL')
    setLocalQuery('')
    setVisibleCount(PAGE_SIZE)
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE }}
      className="pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:pt-[calc(env(safe-area-inset-top)+6rem)]"
    >
      <div className="mx-auto max-w-[1680px] border-b border-[#1A1A1A] px-4 pb-5 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="mb-2 inline-flex items-center gap-1.5 border border-[#242424] bg-[#000000] px-2.5 py-1 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Home</span>
              </button>
            )}
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                {title}
              </h1>
              <span className="font-mono text-xs font-semibold text-[#888888]">
                {filteredItems.length}
              </span>
            </div>
            {subtitle && <p className="mt-1 text-xs text-[#888888] sm:text-sm">{subtitle}</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-[#242424] bg-[#000000] px-2.5 py-1.5">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#666666]" />
              <input
                type="text"
                value={localQuery}
                onChange={(e) => {
                  setLocalQuery(e.target.value)
                  setVisibleCount(PAGE_SIZE)
                }}
                aria-label={isGames ? 'Search games' : 'Search titles'}
                placeholder={isGames ? 'Search games...' : 'Search titles...'}
                className="w-36 bg-transparent text-base text-white placeholder-[#555555] focus:outline-none sm:w-48 sm:text-xs"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalQuery('')
                    setVisibleCount(PAGE_SIZE)
                  }}
                  aria-label="Clear search"
                  className="ml-1 text-[#777777] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Sort by release year"
              className="flex border border-[#1A1A1A] bg-[#000000]"
            >
              {SORT_OPTIONS.map((opt) => {
                const Icon = opt.icon
                const active = sortOrder === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setSortOrder(opt.id)
                      setVisibleCount(PAGE_SIZE)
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
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#141414] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            {showTypeFilter && !isGames && (
              <div className="mr-2 flex items-center gap-1.5">
                {[
                  { id: 'ALL', label: 'All Types' },
                  { id: 'movie', label: 'Movies' },
                  { id: 'tv', label: 'TV Shows' },
                ].map((opt) => {
                  const active = typeFilter === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setTypeFilter(opt.id)
                        setVisibleCount(PAGE_SIZE)
                      }}
                      className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'border-[#FF2A2A] bg-[#140505] text-white'
                          : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={verdictFilter === 'ALL'}
                onClick={() => {
                  setVerdictFilter('ALL')
                  setVisibleCount(PAGE_SIZE)
                }}
                className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                  verdictFilter === 'ALL'
                    ? 'border-[#FF2A2A] bg-[#140505] text-white'
                    : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                }`}
              >
                All Verdicts
              </button>
              {RATING_TIERS.map((tier) => {
                const active = verdictFilter === tier.id
                return (
                  <button
                    key={tier.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setVerdictFilter(tier.id)
                      setVisibleCount(PAGE_SIZE)
                    }}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'border-[#FF2A2A] bg-[#140505] text-white'
                        : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                    <span>{tier.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {hasMore && (
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="border border-[#242424] bg-[#000000] px-3 py-1 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
            >
              Load Next {Math.min(PAGE_SIZE, filteredItems.length - effectiveVisibleCount)}
            </button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-[1680px] px-4 pt-7 sm:px-8 lg:px-12">
        {filteredItems.length === 0 ? (
          <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center">
            <p className="font-display text-lg font-bold text-white">No matching titles</p>
            <p className="mt-2 text-xs text-[#888888]">
              {items.length === 0
                ? 'Add entries to populate this space.'
                : 'Clear your filters or search query to view all entries.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {items.length > 0 ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  Reset Filters
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAdd}
                  className="border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  {isGames ? 'Add Game' : 'Add Title'}
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
              {visibleItems.map((item) => (
                <ArchiveCard
                  key={item.id}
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

            {hasMore && (
              <div ref={sentinelRef} className="mt-8 flex flex-col items-center justify-center gap-2 border-t border-[#141414] py-6">
                <p className="font-mono text-[11px] text-[#777777]">
                  Showing {effectiveVisibleCount} of {filteredItems.length}
                </p>
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="border border-[#242424] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                >
                  Load Next {Math.min(PAGE_SIZE, filteredItems.length - effectiveVisibleCount)}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </motion.section>
  )
}
