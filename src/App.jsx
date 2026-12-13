import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { SearchX } from 'lucide-react'
import { AddTitleModal } from './components/AddTitleModal'
import { ArchiveCard } from './components/ArchiveCard'
import { CarouselRow } from './components/CarouselRow'
import { CategoriesView } from './components/CategoriesView'
import { DetailModal } from './components/DetailModal'
import { EmptyState } from './components/EmptyState'
import { HeroBillboard } from './components/HeroBillboard'
import { MobileBottomNav } from './components/MobileBottomNav'
import { Navbar } from './components/Navbar'
import { SettingsModal } from './components/SettingsModal'
import { TouchActionSheet } from './components/TouchActionSheet'
import { createSampleArchive, createSampleGamesArchive } from './data/sampleArchive'
import {
  archiveRepository,
  exportFullBackupPayload,
  gamesRepository,
  importFullBackupPayload,
  settingsRepository,
} from './services/archiveRepository'
import { enrichGameMetadata } from './services/gameApi'
import { enrichTitleMetadata } from './services/mediaApi'
import { deriveItemCategories } from './utils/categorizer'
import { getRatingTier } from './utils/ratings'

const EASE = [0.22, 1, 0.36, 1]

function getInitialSection() {
  if (typeof window === 'undefined') return 'cinema'
  return window.location.pathname.startsWith('/games') ? 'games' : 'cinema'
}

export function App() {
  const [section, setSection] = useState(getInitialSection)
  const [archive, setArchive] = useState(() => archiveRepository.getAll())
  const [gamesArchive, setGamesArchive] = useState(() => gamesRepository.getAll())
  const [settings, setSettings] = useState(() => settingsRepository.get())
  const [activeTab, setActiveTab] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [heroOverrideId, setHeroOverrideId] = useState(null)

  const [detailState, setDetailState] = useState(null)
  const [touchSheetItemId, setTouchSheetItemId] = useState(null)
  const [addOpen, setAddOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState(null)
  const attemptedEnrichRef = useRef(new Set())

  const isGames = section === 'games'
  const activeItems = isGames ? gamesArchive : archive
  const setActiveItems = isGames ? setGamesArchive : setArchive
  const activeRepo = isGames ? gamesRepository : archiveRepository

  useEffect(() => {
    const onPopState = () => {
      setSection(getInitialSection())
      setActiveTab('all')
      setSearchQuery('')
      setHeroOverrideId(null)
      setDetailState(null)
      setTouchSheetItemId(null)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    document.title = isGames
      ? 'DeepCut Games — Personal Game Archive'
      : 'DeepCut — Personal Cinema & TV Archive'
  }, [isGames])

  const handleSectionChange = useCallback(
    (nextSection) => {
      if (nextSection === section) return
      const targetPath = nextSection === 'games' ? '/games' : '/'
      window.history.pushState({}, '', targetPath)
      setSection(nextSection)
      setActiveTab('all')
      setSearchQuery('')
      setHeroOverrideId(null)
      setDetailState(null)
      setTouchSheetItemId(null)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [section]
  )

  useEffect(() => {
    const missingMedia = activeItems.filter(
      (item) =>
        (!item.posterUrl || !item.certification || (!isGames && !item.runtimeDisplay)) &&
        !attemptedEnrichRef.current.has(item.id)
    )
    if (missingMedia.length === 0) return

    let cancelled = false
    const enricher = isGames ? enrichGameMetadata : enrichTitleMetadata
    const repo = isGames ? gamesRepository : archiveRepository
    const setter = isGames ? setGamesArchive : setArchive

    ;(async () => {
      const updates = await Promise.all(
        missingMedia.map(async (item) => {
          const enriched = await enricher(item, settings)
          return { id: item.id, enriched }
        })
      )
      if (cancelled) return
      missingMedia.forEach((item) => attemptedEnrichRef.current.add(item.id))
      let changed = false
      const next = repo.getAll().map((entry) => {
        const match = updates.find((u) => u.id === entry.id)?.enriched
        if (
          match &&
          (match.posterUrl !== entry.posterUrl ||
            match.backdropCardUrl !== entry.backdropCardUrl ||
            match.backdropHeroUrl !== entry.backdropHeroUrl ||
            match.certification !== entry.certification ||
            match.runtimeDisplay !== entry.runtimeDisplay ||
            (entry.genres?.length === 0 && match.genres?.length > 0))
        ) {
          changed = true
          return { ...entry, ...match }
        }
        return entry
      })
      if (changed) {
        setter(repo.saveAll(next))
      }
    })()

    return () => {
      cancelled = true
    }
  }, [activeItems, isGames, settings])

  const showToast = useCallback((message) => {
    setToast(message)
    setTimeout(() => {
      setToast((current) => (current === message ? null : current))
    }, 2600)
  }, [])

  const existingIds = useMemo(() => new Set(activeItems.map((item) => item.id)), [activeItems])

  const isSuggestion = (item) =>
    item.isFavorite || item.ratingTier === 'perfect' || item.ratingTier === 'go_for_it'

  const tabFiltered = useMemo(() => {
    if (!isGames) {
      if (activeTab === 'movie') return activeItems.filter((item) => item.mediaType === 'movie')
      if (activeTab === 'tv') return activeItems.filter((item) => item.mediaType === 'tv')
    }
    if (activeTab === 'suggestions') return activeItems.filter(isSuggestion)
    return activeItems
  }, [activeItems, activeTab, isGames])

  const searchFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return tabFiltered
    return tabFiltered.filter((item) => {
      const haystack = [
        item.title,
        item.releaseYear,
        item.overview,
        item.memoryNote,
        getRatingTier(item.ratingTier).label,
        ...deriveItemCategories(item),
        ...(item.platforms || []),
        ...item.genres,
        ...item.cast,
        ...item.customTags,
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [tabFiltered, searchQuery])

  const heroPool = tabFiltered.length > 0 ? tabFiltered : activeItems

  const featuredHero = useMemo(() => {
    if (heroPool.length === 0) return null
    if (heroOverrideId) {
      const found = heroPool.find((item) => item.id === heroOverrideId)
      if (found) return found
    }
    const pinned = heroPool.find((item) => item.isPinnedHero)
    if (pinned) return pinned
    return [...heroPool].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))[0]
  }, [heroPool, heroOverrideId])

  const simpleRows = useMemo(() => {
    if (tabFiltered.length === 0) return []

    const sortedPersonal = [...tabFiltered].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    const rows = [
      {
        id: 'my-archive',
        title: isGames
          ? activeTab === 'suggestions'
            ? 'Recommended Games'
            : 'My Games'
          : activeTab === 'movie'
            ? 'My Movies'
            : activeTab === 'tv'
              ? 'My TV Shows'
              : activeTab === 'suggestions'
                ? 'My Suggestions'
                : 'My Archive',
        items: sortedPersonal,
      },
    ]

    if (activeTab !== 'suggestions') {
      const suggestions = sortedPersonal.filter(isSuggestion)
      if (suggestions.length > 0 && suggestions.length < sortedPersonal.length) {
        rows.push({
          id: 'my-suggestions',
          title: isGames ? 'Recommended Games' : 'My Suggestions',
          items: suggestions,
        })
      }
    }

    return rows
  }, [tabFiltered, activeTab, isGames])

  const handleOpenDetails = useCallback((item, editMode = false) => {
    setDetailState({ id: item.id, editMode })
  }, [])

  const activeDetailItem = useMemo(() => {
    if (!detailState) return null
    return activeItems.find((item) => item.id === detailState.id) || null
  }, [activeItems, detailState])

  const activeTouchSheetItem = useMemo(() => {
    if (!touchSheetItemId) return null
    return activeItems.find((item) => item.id === touchSheetItemId) || null
  }, [activeItems, touchSheetItemId])

  const handleSaveTitle = (newItem) => {
    const next = activeRepo.upsert(newItem)
    setActiveItems(next)
    if (newItem.isPinnedHero) setHeroOverrideId(newItem.id)
    showToast(`Saved "${newItem.title}" to your ${isGames ? 'games archive' : 'archive'}.`)
  }

  const handleUpdateTitle = (id, patch) => {
    const next = activeRepo.update(id, patch)
    setActiveItems(next)
    showToast('Entry updated.')
  }

  const handleRemoveTitle = (id) => {
    const target = activeItems.find((item) => item.id === id)
    const next = activeRepo.remove(id)
    setActiveItems(next)
    setDetailState(null)
    if (heroOverrideId === id) setHeroOverrideId(null)
    if (target) showToast(`Removed "${target.title}".`)
  }

  const handlePinToHero = (item) => {
    const next = activeRepo.pinToHero(item.id)
    setActiveItems(next)
    setHeroOverrideId(item.id)
    showToast(`Pinned "${item.title}" to Hero.`)
  }

  const handleToggleFavorite = (item) => {
    const nextValue = !item.isFavorite
    const next = activeRepo.update(item.id, { isFavorite: nextValue })
    setActiveItems(next)
    showToast(nextValue ? `Added "${item.title}" to Picks.` : `Removed from Picks.`)
  }

  const handleCycleHero = (direction) => {
    if (heroPool.length <= 1 || !featuredHero) return
    const currentIndex = heroPool.findIndex((entry) => entry.id === featuredHero.id)
    const nextIndex = (currentIndex + direction + heroPool.length) % heroPool.length
    setHeroOverrideId(heroPool[nextIndex].id)
  }

  const handleShuffleHero = () => {
    if (heroPool.length <= 1 || !featuredHero) return
    const candidates = heroPool.filter((entry) => entry.id !== featuredHero.id)
    const randomPick = candidates[Math.floor(Math.random() * candidates.length)]
    if (randomPick) setHeroOverrideId(randomPick.id)
  }

  const handleLoadSample = () => {
    const samples = isGames ? createSampleGamesArchive() : createSampleArchive()
    const next = activeRepo.saveAll(samples)
    setActiveItems(next)
    setHeroOverrideId(null)
    showToast(isGames ? 'Loaded sample games.' : 'Loaded sample suggestions.')
  }

  const handleExportBackup = () => {
    const payload = exportFullBackupPayload()
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `deepcut-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleImportBackup = (rawJson) => {
    const restored = importFullBackupPayload(rawJson)
    setArchive(restored.cinema)
    setGamesArchive(restored.games)
    setHeroOverrideId(null)
    return { cinema: restored.cinema.length, games: restored.games.length }
  }

  const isFiltering = searchQuery.trim().length > 0

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <Navbar
        section={section}
        onSectionChange={handleSectionChange}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setHeroOverrideId(null)
        }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onOpenAdd={() => setAddOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        archiveCount={activeItems.length}
      />

      {activeItems.length === 0 ? (
        <EmptyState
          section={section}
          onAddFirst={() => setAddOpen(true)}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <main className="pb-28 md:pb-24">
          {!isFiltering && activeTab !== 'categories' && featuredHero && (
            <HeroBillboard
              item={featuredHero}
              totalFeatured={heroPool.length}
              onOpenDetails={(item) => handleOpenDetails(item, false)}
              onEditNote={(item) => handleOpenDetails(item, true)}
              onCycleHero={handleCycleHero}
              onShuffleHero={handleShuffleHero}
            />
          )}

          {isFiltering ? (
            <section className="mx-auto max-w-[1680px] px-4 pt-24 sm:px-8 sm:pt-28 lg:px-12">
              <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                  Matches for “{searchQuery}”
                </h2>
                <span className="text-xs text-[#666666]">
                  {searchFiltered.length} {searchFiltered.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>

              {searchFiltered.length === 0 ? (
                <div className="flex flex-col items-center justify-center border border-[#1A1A1A] bg-[#000000] py-16 text-center">
                  <SearchX className="mb-3 h-10 w-10 text-[#666666]" />
                  <p className="text-base font-semibold text-white">No matching entries found</p>
                  <p className="mt-1 text-xs text-[#888888]">
                    Try another title, verdict, platform, or clear the filter.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="mt-4 border border-[#2A2A2A] bg-[#000000] px-4 py-2 text-xs font-semibold text-white transition-colors duration-200 hover:border-[#FF2A2A]"
                  >
                    Clear Filter
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:flex md:flex-wrap md:gap-4">
                  {searchFiltered.map((item) => (
                    <ArchiveCard
                      key={item.id}
                      item={item}
                      gridMode
                      onOpenDetails={(entry) => handleOpenDetails(entry, false)}
                      onEditNote={(entry) => handleOpenDetails(entry, true)}
                      onPinToHero={handlePinToHero}
                      onToggleFavorite={handleToggleFavorite}
                      onLongPress={(entry) => setTouchSheetItemId(entry.id)}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : activeTab === 'categories' ? (
            <CategoriesView
              section={section}
              items={activeItems}
              onOpenDetails={(item) => handleOpenDetails(item, false)}
              onEditNote={(item) => handleOpenDetails(item, true)}
              onPinToHero={handlePinToHero}
              onToggleFavorite={handleToggleFavorite}
              onLongPress={(item) => setTouchSheetItemId(item.id)}
              onOpenAdd={() => setAddOpen(true)}
            />
          ) : tabFiltered.length === 0 ? (
            <section className="mx-auto max-w-[1680px] px-4 pt-28 text-center sm:px-8 lg:px-12">
              <div className="mx-auto max-w-md border border-[#1A1A1A] bg-[#000000] p-8">
                <p className="font-display text-lg font-bold text-white">
                  No entries in this view yet
                </p>
                <p className="mt-2 text-xs text-[#888888]">
                  Switch back or add an entry to populate this view.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('all')}
                  className="mt-5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
                >
                  View All
                </button>
              </div>
            </section>
          ) : (
            <motion.div
              key={`${section}-${activeTab}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: EASE }}
              className="mt-8 space-y-10 sm:mt-10 sm:space-y-12"
            >
              {simpleRows.map((row) => (
                <CarouselRow
                  key={row.id}
                  title={row.title}
                  items={row.items}
                  onOpenDetails={(item) => handleOpenDetails(item, false)}
                  onEditNote={(item) => handleOpenDetails(item, true)}
                  onPinToHero={handlePinToHero}
                  onToggleFavorite={handleToggleFavorite}
                  onLongPress={(item) => setTouchSheetItemId(item.id)}
                />
              ))}
            </motion.div>
          )}
        </main>
      )}

      <MobileBottomNav
        section={section}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab)
          setHeroOverrideId(null)
        }}
        onOpenAdd={() => setAddOpen(true)}
        archiveCount={activeItems.length}
      />

      <AnimatePresence>
        {activeTouchSheetItem && (
          <TouchActionSheet
            item={activeTouchSheetItem}
            onClose={() => setTouchSheetItemId(null)}
            onOpenDetails={(item) => handleOpenDetails(item, false)}
            onEditNote={(item) => handleOpenDetails(item, true)}
            onPinToHero={handlePinToHero}
            onToggleFavorite={handleToggleFavorite}
            onChangeVerdict={(item, nextTier) =>
              handleUpdateTitle(item.id, { ratingTier: nextTier })
            }
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activeDetailItem && (
          <DetailModal
            key={`${activeDetailItem.id}-${detailState?.editMode ? 'edit' : 'view'}`}
            item={activeDetailItem}
            initialEditMode={detailState?.editMode}
            onClose={() => setDetailState(null)}
            onUpdate={handleUpdateTitle}
            onRemove={handleRemoveTitle}
            onPinToHero={handlePinToHero}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addOpen && (
          <AddTitleModal
            section={section}
            settings={settings}
            existingIds={existingIds}
            onClose={() => setAddOpen(false)}
            onSaveTitle={handleSaveTitle}
            onOpenSettings={() => {
              setAddOpen(false)
              setSettingsOpen(true)
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {settingsOpen && (
          <SettingsModal
            section={section}
            settings={settings}
            archiveCount={archive.length}
            gamesCount={gamesArchive.length}
            onSaveSettings={(next) => setSettings(settingsRepository.save(next))}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onLoadSamples={handleLoadSample}
            onClearArchive={() => {
              setActiveItems(activeRepo.clearAll())
              setHeroOverrideId(null)
            }}
            onClose={() => setSettingsOpen(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="fixed right-4 bottom-20 z-50 border border-[#FF2A2A] bg-[#000000] px-4 py-2.5 text-xs font-medium text-white md:right-5 md:bottom-5 md:text-sm"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default App
