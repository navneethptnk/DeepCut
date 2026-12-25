import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Share2 } from 'lucide-react'
import { ArchiveCard } from './ArchiveCard'

const INITIAL_METRICS = {
  canScrollLeft: false,
  canScrollRight: false,
  pageCount: 1,
  activePage: 0,
}

export const CarouselRow = memo(function CarouselRow({
  title,
  items,
  maxItems = null,
  onViewMore,
  onShareRow = null,
  alwaysShowViewMore = false,
  emptyMessage = '',
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onToggleComfort,
  onLongPress,
}) {
  const scrollerRef = useRef(null)
  const rafRef = useRef(0)
  const [scrollMetrics, setScrollMetrics] = useState(INITIAL_METRICS)
  const [cardExpanded, setCardExpanded] = useState(false)

  const visibleItems = useMemo(
    () => (maxItems && items.length > maxItems ? items.slice(0, maxItems) : items),
    [items, maxItems]
  )
  const hasOverflow = items.length > visibleItems.length
  const showViewMore = Boolean(onViewMore && (hasOverflow || alwaysShowViewMore))

  const measureScrollMetrics = useCallback(() => {
    rafRef.current = 0
    const el = scrollerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    const nextLeft = scrollLeft > 12
    const nextRight = scrollLeft + clientWidth < scrollWidth - 12

    let nextPageCount = 1
    let nextActivePage = 0
    if (clientWidth > 0) {
      nextPageCount = Math.max(1, Math.ceil(scrollWidth / (clientWidth * 0.88)))
      const maxScroll = Math.max(1, scrollWidth - clientWidth)
      const ratio = Math.min(1, Math.max(0, scrollLeft / maxScroll))
      nextActivePage = Math.min(nextPageCount - 1, Math.round(ratio * (nextPageCount - 1)))
    }

    setScrollMetrics((prev) => {
      if (
        prev.canScrollLeft === nextLeft &&
        prev.canScrollRight === nextRight &&
        prev.pageCount === nextPageCount &&
        prev.activePage === nextActivePage
      ) {
        return prev
      }
      return {
        canScrollLeft: nextLeft,
        canScrollRight: nextRight,
        pageCount: nextPageCount,
        activePage: nextActivePage,
      }
    })
  }, [])

  const scheduleScrollSync = useCallback(() => {
    if (rafRef.current) return
    rafRef.current = window.requestAnimationFrame(measureScrollMetrics)
  }, [measureScrollMetrics])

  useEffect(() => {
    measureScrollMetrics()
    const el = scrollerRef.current
    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(scheduleScrollSync)
      ro.observe(el)
      return () => {
        ro.disconnect()
        if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
      }
    }
    window.addEventListener('resize', scheduleScrollSync, { passive: true })
    return () => {
      window.removeEventListener('resize', scheduleScrollSync)
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [visibleItems.length, hasOverflow, measureScrollMetrics, scheduleScrollSync])

  const scrollByDirection = (direction) => {
    const el = scrollerRef.current
    if (!el) return
    const step = Math.max(280, el.clientWidth * 0.82)
    el.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    })
  }

  const { canScrollLeft, canScrollRight, pageCount, activePage } = scrollMetrics

  if (!items || items.length === 0) {
    if (!emptyMessage) return null
    return (
      <section className="relative z-10">
        <div className="mx-auto mb-3 flex max-w-[1680px] items-end justify-between px-4 sm:px-8 lg:px-12">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl lg:text-[22px]">
              {title}
            </h2>
            <span className="text-xs font-medium text-[#666666]">0</span>
          </div>
        </div>
        <div className="mx-auto max-w-[1680px] px-4 sm:px-8 lg:px-12">
          <div className="border border-[#1A1A1A] bg-[#000000] px-4 py-3 text-xs text-[#777777]">
            {emptyMessage}
          </div>
        </div>
      </section>
    )
  }

  return (
    <section
      onMouseLeave={() => setCardExpanded(false)}
      className={`relative ${cardExpanded ? 'z-30' : 'z-10'}`}
    >
      <div className="mx-auto mb-3 flex max-w-[1680px] items-center justify-between gap-3 px-4 sm:items-end sm:px-8 lg:px-12">
        <div className="flex min-w-0 items-baseline gap-2">
          <h2 className="truncate font-display text-lg font-bold tracking-tight text-white sm:text-xl lg:text-[22px]">
            {title}
          </h2>
          <span className="shrink-0 text-xs font-medium text-[#666666]">{items.length}</span>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {onShareRow && (
            <button
              type="button"
              onClick={onShareRow}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#242424] bg-[#000000] px-2.5 py-1 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
              aria-label={`Share ${title}`}
            >
              <Share2 className="h-3 w-3 shrink-0 text-[#FF2A2A]" />
              <span>Share</span>
            </button>
          )}

          {showViewMore && (
            <button
              type="button"
              onClick={onViewMore}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap border border-[#242424] bg-[#000000] px-2.5 py-1 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
            >
              <span>View All ({items.length})</span>
              <ArrowRight className="h-3 w-3 shrink-0 text-[#FF2A2A]" />
            </button>
          )}

          {pageCount > 1 && (
            <div className="hidden items-center gap-1 sm:flex" aria-hidden="true">
              {(() => {
                const indicatorCount = Math.min(pageCount, 8)
                const mappedActive =
                  pageCount <= 8
                    ? activePage
                    : Math.min(
                        indicatorCount - 1,
                        Math.round((activePage / Math.max(1, pageCount - 1)) * (indicatorCount - 1))
                      )
                return Array.from({ length: indicatorCount }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-[2px] w-4 transition-colors duration-300 ${
                      idx === mappedActive ? 'bg-[#FF2A2A]' : 'bg-[#262626]'
                    }`}
                  />
                ))
              })()}
            </div>
          )}

          {(canScrollLeft || canScrollRight) && (
            <div className="hidden items-center gap-1 md:flex">
              <button
                type="button"
                disabled={!canScrollLeft}
                onClick={() => scrollByDirection(-1)}
                aria-label={`Scroll ${title} left`}
                className="flex h-7 w-7 items-center justify-center border border-[#1A1A1A] bg-[#000000] text-white transition-colors duration-200 hover:border-[#FF2A2A] disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={!canScrollRight}
                onClick={() => scrollByDirection(1)}
                aria-label={`Scroll ${title} right`}
                className="flex h-7 w-7 items-center justify-center border border-[#1A1A1A] bg-[#000000] text-white transition-colors duration-200 hover:border-[#FF2A2A] disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="relative mx-auto max-w-[1680px]">
        <div
          ref={scrollerRef}
          onScroll={scheduleScrollSync}
          className={`no-scrollbar flex snap-x snap-proximity gap-3 overflow-x-auto overscroll-x-contain px-4 pt-3 pb-2 scroll-pl-4 sm:px-8 sm:scroll-pl-8 md:snap-none lg:px-12 lg:scroll-pl-12 ${
            cardExpanded ? 'md:pb-44 md:-mb-44' : ''
          }`}
        >
          {visibleItems.map((item) => (
            <ArchiveCard
              key={item.id}
              item={item}
              onOpenDetails={onOpenDetails}
              onEditNote={onEditNote}
              onPinToHero={onPinToHero}
              onToggleFavorite={onToggleFavorite}
              onToggleComfort={onToggleComfort}
              onLongPress={onLongPress}
              onHoverStateChange={setCardExpanded}
            />
          ))}

          {hasOverflow && onViewMore && (
            <button
              type="button"
              onClick={onViewMore}
              className="flex w-[156px] shrink-0 aspect-[2/3] flex-col items-center justify-center gap-2 border border-[#1A1A1A] bg-[#050505] p-4 text-center transition-colors hover:border-[#FF2A2A] hover:bg-[#0D0505] sm:w-[172px] md:w-[220px] md:aspect-video"
            >
              <ArrowRight className="h-5 w-5 text-[#FF2A2A]" />
              <span className="font-display text-sm font-bold text-white">View All</span>
              <span className="font-mono text-[11px] text-[#888888]">{items.length} titles</span>
            </button>
          )}
        </div>
      </div>
    </section>
  )
})
