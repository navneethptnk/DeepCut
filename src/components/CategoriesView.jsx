import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Clock, X } from 'lucide-react'
import {
  buildCategoryGroups,
  deriveItemFacets,
  sortItemsByOrder,
  STUDIO_CATEGORIES,
} from '../utils/categorizer'
import { ArchiveCard } from './ArchiveCard'
import { CarouselRow } from './CarouselRow'

const EASE = [0.22, 1, 0.36, 1]

const SORT_OPTIONS = [
  { id: 'added', label: 'Added', icon: Clock },
  { id: 'newest', label: 'New → Old', icon: ArrowDownWideNarrow },
  { id: 'oldest', label: 'Old → New', icon: ArrowUpNarrowWide },
]

function toggleInList(list, value) {
  return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]
}

export function CategoriesView({
  items,
  section = 'cinema',
  preferredLanguages = [],
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onLongPress,
  onOpenAdd,
}) {
  const isGames = section === 'games'
  const [selectedIndustries, setSelectedIndustries] = useState([])
  const [selectedGenres, setSelectedGenres] = useState([])
  const [selectedStudio, setSelectedStudio] = useState('')
  const [selectedFranchise, setSelectedFranchise] = useState('')
  const [sortOrder, setSortOrder] = useState('added')

  const effectiveLanguages = useMemo(
    () => (isGames ? [] : preferredLanguages),
    [isGames, preferredLanguages]
  )

  const itemFacetsMap = useMemo(() => {
    const map = new Map()
    for (const item of items) {
      map.set(item.id, deriveItemFacets(item, effectiveLanguages))
    }
    return map
  }, [items, effectiveLanguages])

  const groups = useMemo(
    () => buildCategoryGroups(items, effectiveLanguages, sortOrder),
    [items, effectiveLanguages, sortOrder]
  )

  const industryGroups = useMemo(
    () => (isGames ? [] : groups.filter((g) => g.isIndustry)),
    [groups, isGames]
  )

  const studioGroups = useMemo(() => {
    const map = new Map(groups.filter((g) => g.isStudio).map((g) => [g.name, g]))
    if (isGames) {
      return Array.from(map.values()).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name))
    }
    return STUDIO_CATEGORIES.map(
      (name) =>
        map.get(name) || {
          name,
          isIndustry: false,
          isStudio: true,
          isFranchise: false,
          isPreferredIndustry: false,
          items: [],
        }
    )
  }, [groups, isGames])

  const franchiseGroups = useMemo(
    () =>
      groups
        .filter((g) => g.isFranchise)
        .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)),
    [groups]
  )

  const genreGroups = useMemo(
    () => groups.filter((g) => !g.isIndustry && !g.isStudio && !g.isFranchise),
    [groups]
  )

  const hasActiveFilters =
    selectedIndustries.length > 0 ||
    selectedGenres.length > 0 ||
    Boolean(selectedStudio) ||
    Boolean(selectedFranchise)

  const filteredItems = useMemo(() => {
    if (!hasActiveFilters) return []
    const matching = items.filter((item) => {
      const facets = itemFacetsMap.get(item.id)
      if (!facets) return false

      if (selectedIndustries.length > 0) {
        const matchesIndustry = facets.industries.some((ind) => selectedIndustries.includes(ind))
        if (!matchesIndustry) return false
      }

      if (selectedGenres.length > 0) {
        const matchesAllGenres = selectedGenres.every((genre) => facets.genres.includes(genre))
        if (!matchesAllGenres) return false
      }

      if (selectedStudio && !facets.studios.includes(selectedStudio)) {
        return false
      }

      if (selectedFranchise && !facets.franchises.includes(selectedFranchise)) {
        return false
      }

      return true
    })

    return sortItemsByOrder(matching, sortOrder)
  }, [
    hasActiveFilters,
    items,
    itemFacetsMap,
    selectedIndustries,
    selectedGenres,
    selectedStudio,
    selectedFranchise,
    sortOrder,
  ])

  const activeFilterSummary = useMemo(() => {
    const parts = []
    if (selectedIndustries.length > 0) parts.push(selectedIndustries.join(' + '))
    if (selectedGenres.length > 0) parts.push(selectedGenres.join(' + '))
    if (selectedStudio) parts.push(selectedStudio)
    if (selectedFranchise) parts.push(selectedFranchise)
    return parts.join(' · ')
  }, [selectedIndustries, selectedGenres, selectedStudio, selectedFranchise])

  const clearAllFilters = () => {
    setSelectedIndustries([])
    setSelectedGenres([])
    setSelectedStudio('')
    setSelectedFranchise('')
  }

  if (items.length === 0) {
    return (
      <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+6rem)] text-center sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+7rem)] lg:px-12">
        <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
          <p className="font-display text-xl font-bold text-white">No categories yet</p>
          <p className="mt-2 text-xs text-[#888888]">
            {isGames
              ? 'Games you add are automatically organized into genres, studios, and franchises.'
              : 'Titles you add are automatically organized into languages, genres, studios, and franchises.'}
          </p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
          >
            {isGames ? 'Add Game' : 'Add Title'}
          </button>
        </div>
      </section>
    )
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE }}
      className="pt-[calc(env(safe-area-inset-top)+4.75rem)] sm:pt-[calc(env(safe-area-inset-top)+6rem)]"
    >
      <div className="mx-auto max-w-[1680px] border-b border-[#1A1A1A] px-4 pb-5 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              Categories
            </h1>
            <p className="mt-1 text-xs text-[#888888] sm:text-sm">
              {isGames
                ? 'Filter by game genre, studio, franchise, and release year'
                : 'Combine languages, genres, studios, franchises, and release year'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                    onClick={() => setSortOrder(opt.id)}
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

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 border border-[#242424] bg-[#000000] px-2.5 py-1.5 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
              >
                <X className="h-3 w-3 text-[#FF2A2A]" />
                <span>Clear</span>
              </button>
            ) : (
              <span className="text-xs text-[#666666]">
                {groups.length} {groups.length === 1 ? 'category' : 'categories'}
              </span>
            )}
          </div>
        </div>

        {/* Multi-Language Filter Row (Cinema) */}
        {!isGames && industryGroups.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[#141414] pt-3">
            <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
              Languages
            </span>
            <button
              type="button"
              onClick={() => setSelectedIndustries([])}
              className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                selectedIndustries.length === 0
                  ? 'border-[#FF2A2A] bg-[#140505] text-white'
                  : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
              }`}
            >
              All
            </button>
            {industryGroups.map((group) => {
              const active = selectedIndustries.includes(group.name)
              return (
                <button
                  key={group.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedIndustries((prev) => toggleInList(prev, group.name))}
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  {group.name} ({group.items.length})
                </button>
              )
            })}
          </div>
        )}

        {/* Genres / Sub-Genres Row */}
        {genreGroups.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#141414] pt-3">
            <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
              Genres
            </span>
            {!hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="border border-[#FF2A2A] bg-[#140505] px-2.5 py-1 text-xs font-medium text-white"
              >
                All ({groups.length})
              </button>
            )}
            {genreGroups.map((group) => {
              const active = selectedGenres.includes(group.name)
              return (
                <button
                  key={group.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGenres((prev) => toggleInList(prev, group.name))}
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  {group.name} ({group.items.length})
                </button>
              )
            })}
          </div>
        )}

        {/* Studios Row */}
        {studioGroups.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#141414] pt-3">
            <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
              Studios
            </span>
            {studioGroups.map((studio) => {
              const active = selectedStudio === studio.name
              return (
                <button
                  key={studio.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedStudio((prev) => (prev === studio.name ? '' : studio.name))
                  }
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  {studio.name} ({studio.items.length})
                </button>
              )
            })}
          </div>
        )}

        {/* Franchises Row */}
        {franchiseGroups.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#141414] pt-3">
            <span className="mr-1 shrink-0 font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
              Franchises
            </span>
            {franchiseGroups.map((franchise) => {
              const active = selectedFranchise === franchise.name
              return (
                <button
                  key={franchise.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setSelectedFranchise((prev) => (prev === franchise.name ? '' : franchise.name))
                  }
                  className={`border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#CCCCCC] hover:border-[#333333] hover:text-white'
                  }`}
                >
                  {franchise.name} ({franchise.items.length})
                </button>
              )
            })}
          </div>
        )}
      </div>

      {hasActiveFilters ? (
        <div className="mx-auto max-w-[1680px] px-4 pt-8 sm:px-8 lg:px-12">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">{activeFilterSummary}</h2>
              <p className="mt-0.5 text-xs text-[#777777]">
                {filteredItems.length} {filteredItems.length === 1 ? 'title' : 'titles'}
                {sortOrder !== 'added' &&
                  ` · ${sortOrder === 'newest' ? 'Newest to Oldest' : 'Oldest to Newest'}`}
              </p>
            </div>
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-xs font-medium text-[#888888] hover:text-white"
            >
              Show all categories
            </button>
          </div>

          {filteredItems.length === 0 ? (
            <div className="border border-[#1A1A1A] bg-[#000000] p-8 text-center">
              <p className="font-display text-base font-bold text-white">
                No titles match this combination
              </p>
              <p className="mt-1.5 text-xs text-[#888888]">
                Try removing one of the selected language, genre, studio, or franchise filters.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={onOpenAdd}
                  className="border border-[#242424] bg-[#000000] px-4 py-2 text-xs font-semibold text-white hover:border-[#FF2A2A]"
                >
                  {isGames ? 'Add Game' : 'Add Title'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
              {filteredItems.map((item) => (
                <ArchiveCard
                  key={`filtered-${item.id}`}
                  item={item}
                  gridMode
                  onOpenDetails={onOpenDetails}
                  onEditNote={onEditNote}
                  onPinToHero={onPinToHero}
                  onToggleFavorite={onToggleFavorite}
                  onLongPress={onLongPress}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-10 sm:space-y-12">
          {groups.map((group) => (
            <CarouselRow
              key={group.name}
              title={group.name}
              items={group.items}
              onOpenDetails={onOpenDetails}
              onEditNote={onEditNote}
              onPinToHero={onPinToHero}
              onToggleFavorite={onToggleFavorite}
              onLongPress={onLongPress}
            />
          ))}
        </div>
      )}
    </motion.section>
  )
}
