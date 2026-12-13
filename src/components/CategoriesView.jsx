import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { buildCategoryGroups } from '../utils/categorizer'
import { ArchiveCard } from './ArchiveCard'
import { CarouselRow } from './CarouselRow'

const EASE = [0.22, 1, 0.36, 1]

export function CategoriesView({
  items,
  section = 'cinema',
  onOpenDetails,
  onEditNote,
  onPinToHero,
  onToggleFavorite,
  onLongPress,
  onOpenAdd,
}) {
  const isGames = section === 'games'
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const groups = useMemo(() => buildCategoryGroups(items), [items])

  const activeGroup = useMemo(() => {
    if (selectedCategory === 'ALL') return null
    return groups.find((g) => g.name === selectedCategory) || null
  }, [groups, selectedCategory])

  if (items.length === 0) {
    return (
      <section className="mx-auto max-w-[1680px] px-4 pt-[calc(env(safe-area-inset-top)+6rem)] text-center sm:px-8 sm:pt-[calc(env(safe-area-inset-top)+7rem)] lg:px-12">
        <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
          <p className="font-display text-xl font-bold text-white">No categories yet</p>
          <p className="mt-2 text-xs text-[#888888]">
            {isGames
              ? 'Games you add are automatically organized into genres and play styles.'
              : 'Titles you add are automatically organized into specific genres and sub-tones.'}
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
      <div className="mx-auto max-w-[1680px] border-b border-[#1A1A1A] px-4 pb-6 sm:px-8 lg:px-12">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
              Categories
            </h1>
            <p className="mt-1 text-xs text-[#888888] sm:text-sm">
              {isGames
                ? 'Self-segregated by game genre, combat style, and loop'
                : 'Self-segregated by genre, tone, and sub-style'}
            </p>
          </div>
          <span className="text-xs text-[#666666]">
            {groups.length} {groups.length === 1 ? 'category' : 'categories'}
          </span>
        </div>

        <div className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`relative shrink-0 border px-3 py-1.5 text-xs font-medium transition-colors duration-200 ${
              selectedCategory === 'ALL'
                ? 'border-[#FF2A2A] text-white'
                : 'border-[#1A1A1A] text-[#888888] hover:border-[#333333] hover:text-white'
            }`}
          >
            {selectedCategory === 'ALL' && (
              <motion.span
                layoutId="category-chip-bg"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                className="absolute inset-0 -z-10 bg-[#140505]"
                aria-hidden="true"
              />
            )}
            All ({groups.length})
          </button>

          {groups.map((group) => {
            const active = selectedCategory === group.name
            return (
              <button
                key={group.name}
                type="button"
                onClick={() => setSelectedCategory(group.name)}
                className={`relative shrink-0 border px-3 py-1.5 text-xs font-medium transition-colors duration-200 ${
                  active
                    ? 'border-[#FF2A2A] text-white'
                    : 'border-[#1A1A1A] text-[#888888] hover:border-[#333333] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="category-chip-bg"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-10 bg-[#140505]"
                    aria-hidden="true"
                  />
                )}
                {group.name} ({group.items.length})
              </button>
            )
          })}
        </div>
      </div>

      {activeGroup ? (
        <div className="mx-auto max-w-[1680px] px-4 pt-8 sm:px-8 lg:px-12">
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-bold text-white">{activeGroup.name}</h2>
            <button
              type="button"
              onClick={() => setSelectedCategory('ALL')}
              className="text-xs font-medium text-[#888888] hover:text-white"
            >
              Show all categories
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
            {activeGroup.items.map((item) => (
              <ArchiveCard
                key={`${activeGroup.name}-${item.id}`}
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
