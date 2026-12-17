import { useState } from 'react'
import { Check, Eye, EyeOff, Plus, X } from 'lucide-react'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { CinemaImage } from './CinemaImage'

export function BucketListSection({
  items,
  section = 'cinema',
  isHidden,
  onToggleHidden,
  onAddBucket,
  onPromoteItem,
  onRemoveItem,
}) {
  const isGames = section === 'games'
  const [localHidden, setLocalHidden] = useState(false)
  const hidden = typeof isHidden === 'boolean' ? isHidden : localHidden

  const handleToggle = () => {
    const next = !hidden
    if (onToggleHidden) {
      onToggleHidden(next)
    } else {
      setLocalHidden(next)
    }
  }

  return (
    <section
      aria-label="Bucket List"
      data-tour="bucket-list"
      className="relative z-20 mx-auto mt-14 max-w-[1680px] border-t border-[#1A1A1A] px-4 pt-6 sm:px-8 lg:px-12"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-xs font-semibold tracking-[0.14em] text-[#888888] uppercase">
            Bucket List
          </h2>
          {items.length > 0 && (
            <span className="font-mono text-[11px] text-[#777777]">{items.length}</span>
          )}
          <span className="hidden text-xs text-[#777777] sm:inline">
            · {isGames ? 'Plan to play' : 'Plan to watch'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {items.length > 0 && (
            <button
              type="button"
              onClick={handleToggle}
              aria-expanded={!hidden}
              aria-label={hidden ? 'Show Bucket List' : 'Hide Bucket List'}
              className="inline-flex items-center gap-1 border border-[#1A1A1A] bg-[#000000] px-2.5 py-1 text-[11px] font-medium text-[#777777] transition-colors duration-150 hover:border-[#333333] hover:text-white"
            >
              {hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              <span>{hidden ? 'Show' : 'Hide'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onAddBucket}
            className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-2.5 py-1 text-[11px] font-medium text-[#A3A3A3] transition-colors duration-150 hover:border-[#FF2A2A] hover:text-white"
          >
            <Plus className="h-3 w-3" />
            <span>Add</span>
          </button>
        </div>
      </div>

      {!hidden && items.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const posterSources = buildOrderedArtworkSources(
              [item.posterUrl, item.backdropCardUrl],
              'poster',
              section,
              item
            )
            return (
              <div
                key={item.id}
                className="flex items-center gap-3 border border-[#1A1A1A] bg-[#000000] p-2.5 transition-colors duration-150 hover:border-[#2E2E2E]"
              >
                <CinemaImage
                  src={posterSources[0] || null}
                  fallbackSrc={posterSources.slice(1)}
                  alt={item.title}
                  expectedOrientation="portrait"
                  className="h-14 w-10 shrink-0 border border-[#1A1A1A]"
                />

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{item.title}</p>
                <p className="truncate text-[11px] text-[#777777]">
                  {[
                    item.releaseYear,
                    item.certification,
                    item.mediaType === 'game'
                      ? item.platforms?.slice(0, 2).join(' / ')
                      : item.mediaType === 'tv'
                        ? 'Series'
                        : 'Film',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onPromoteItem(item)}
                  title={isGames ? 'Mark Played & Rate' : 'Mark Watched & Rate'}
                  aria-label={isGames ? `Mark ${item.title} played` : `Mark ${item.title} watched`}
                  className="flex h-8 items-center gap-1 border border-[#242424] bg-[#000000] px-2.5 text-[11px] font-medium text-[#CCCCCC] transition-colors duration-150 hover:border-emerald-500 hover:text-emerald-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{isGames ? 'Played' : 'Watched'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.id)}
                  title="Remove from Bucket List"
                  aria-label={`Remove ${item.title} from Bucket List`}
                  className="flex h-8 w-8 items-center justify-center border border-[#1A1A1A] bg-[#000000] text-[#777777] transition-colors duration-150 hover:border-rose-500 hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
