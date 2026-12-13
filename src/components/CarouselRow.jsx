import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { ArchiveCard } from './ArchiveCard'

export function CarouselRow({
  title,
  items,
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onLongPress,
}) {
  const scrollerRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [pageCount, setPageCount] = useState(1)
  const [activePage, setActivePage] = useState(0)
  const [cardExpanded, setCardExpanded] = useState(false)

  const syncScrollMetrics = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    const { scrollLeft, scrollWidth, clientWidth } = el
    setCanScrollLeft(scrollLeft > 12)
    setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 12)

    if (clientWidth > 0) {
      const total = Math.max(1, Math.ceil(scrollWidth / (clientWidth * 0.88)))
      setPageCount(total)
      const maxScroll = Math.max(1, scrollWidth - clientWidth)
      const ratio = Math.min(1, Math.max(0, scrollLeft / maxScroll))
      setActivePage(Math.min(total - 1, Math.round(ratio * (total - 1))))
    }
  }, [])

  useEffect(() => {
    syncScrollMetrics()
    window.addEventListener('resize', syncScrollMetrics)
    return () => window.removeEventListener('resize', syncScrollMetrics)
  }, [items.length, syncScrollMetrics])

  const scrollByDirection = (direction) => {
    const el = scrollerRef.current
    if (!el) return
    const step = Math.max(280, el.clientWidth * 0.82)
    el.scrollBy({
      left: direction * step,
      behavior: 'smooth',
    })
  }

  if (!items || items.length === 0) return null

  return (
    <section
      onMouseLeave={() => setCardExpanded(false)}
      className={`relative ${cardExpanded ? 'z-30' : 'z-10'}`}
    >
      <div className="mx-auto mb-3 flex max-w-[1680px] items-end justify-between px-4 sm:px-8 lg:px-12">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl lg:text-[22px]">
            {title}
          </h2>
          <span className="text-xs font-medium text-[#666666]">{items.length}</span>
        </div>

        <div className="flex items-center gap-3">
          {pageCount > 1 && (
            <div className="flex items-center gap-1" aria-hidden="true">
              {Array.from({ length: Math.min(pageCount, 8) }).map((_, idx) => (
                <span
                  key={idx}
                  className={`h-[2px] w-4 transition-colors duration-300 ${
                    idx === activePage ? 'bg-[#FF2A2A]' : 'bg-[#262626]'
                  }`}
                />
              ))}
            </div>
          )}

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
        </div>
      </div>

      <div className="relative mx-auto max-w-[1680px]">
        <div
          ref={scrollerRef}
          onScroll={syncScrollMetrics}
          className="no-scrollbar flex gap-3 overflow-x-auto px-4 pt-3 pb-44 -mb-44 sm:px-8 lg:px-12"
        >
          {items.map((item) => (
            <ArchiveCard
              key={item.id}
              item={item}
              onOpenDetails={onOpenDetails}
              onEditNote={onEditNote}
              onPinToHero={onPinToHero}
              onToggleFavorite={onToggleFavorite}
              onLongPress={onLongPress}
              onHoverStateChange={setCardExpanded}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
