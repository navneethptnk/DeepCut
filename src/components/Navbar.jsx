import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Gamepad2, Plus, Search, Settings, X } from 'lucide-react'
import { useBackHandler } from '../hooks/useBackHandler'
import { useIsMobile } from '../hooks/useIsMobile'

const CINEMA_TABS = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV Shows' },
  { id: 'categories', label: 'Categories' },
  { id: 'suggestions', label: 'My Comfort Space' },
]

const GAME_TABS = [
  { id: 'all', label: 'All Games' },
  { id: 'categories', label: 'Categories' },
  { id: 'suggestions', label: 'Picks' },
]

const EASE = [0.22, 1, 0.36, 1]

export function Navbar({
  section = 'cinema',
  onSectionChange,
  activeTab,
  onTabChange,
  searchQuery,
  onSearchChange,
  onOpenAdd,
  onOpenSettings,
  archiveCount,
}) {
  const isGames = section === 'games'
  const tabs = isGames ? GAME_TABS : CINEMA_TABS

  const [scrolled, setScrolled] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const isMobile = useIsMobile()
  const inputRef = useRef(null)
  const lastScrollY = useRef(0)
  const rafRef = useRef(0)
  const searchStateRef = useRef({ searchOpen: false, searchQuery: '' })
  useEffect(() => {
    searchStateRef.current = { searchOpen, searchQuery }
  }, [searchOpen, searchQuery])

  useEffect(() => {
    const showNavbar = () => setHidden(false)
    window.addEventListener('deepcut:show-navbar', showNavbar)
    return () => window.removeEventListener('deepcut:show-navbar', showNavbar)
  }, [])

  useEffect(() => {
    const updateFromScroll = () => {
      rafRef.current = 0
      const currentY = window.scrollY
      const delta = currentY - lastScrollY.current
      const { searchOpen: isOpen, searchQuery: query } = searchStateRef.current

      setScrolled(currentY > 24)

      if (currentY <= 40) {
        setHidden(false)
      } else if (delta > 6 && currentY > 80 && !isOpen && !query) {
        setHidden(true)
      } else if (delta < -6) {
        setHidden(false)
      }

      lastScrollY.current = currentY
    }

    const handleScroll = () => {
      if (rafRef.current) return
      rafRef.current = window.requestAnimationFrame(updateFromScroll)
    }

    updateFromScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current)
    }
  }, [])

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus()
  }, [searchOpen])

  const showInput = searchOpen || searchQuery.length > 0

  useBackHandler(
    showInput,
    () => {
      onSearchChange('')
      setSearchOpen(false)
      inputRef.current?.blur()
    },
    20
  )

  return (
    <header
      inert={hidden || undefined}
      className={`fixed top-0 right-0 left-0 z-40 w-full pt-[env(safe-area-inset-top)] will-change-transform transition-[transform,opacity,background-color,border-color] duration-250 ease-out ${
        hidden
          ? '-translate-y-full opacity-0 pointer-events-none'
          : 'translate-y-0 opacity-100'
      } ${
        scrolled
          ? 'border-b border-[#1A1A1A] bg-[#000000]/94 md:bg-[#000000]/88 md:backdrop-blur-sm'
          : 'border-b border-transparent bg-gradient-to-b from-[#000000]/90 via-[#000000]/50 to-transparent'
      }`}
    >
      <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-2 px-3 sm:h-[70px] sm:gap-4 sm:px-8 lg:px-12">
        <div className="flex h-full min-w-0 items-center gap-3 lg:gap-6 xl:gap-8">
          <button
            type="button"
            onClick={() => {
              onTabChange('all')
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }}
            className="flex shrink-0 items-center gap-1.5 text-left focus:outline-none sm:gap-2.5"
          >
            <img
              src="/deepcut-logo.png"
              alt="DeepCut logo"
              className="h-5 w-auto object-contain sm:h-8"
            />
            <span className="font-brand text-[15px] font-normal text-white uppercase sm:text-[22px]">
              DEEPCUT
            </span>
            {isGames && (
              <span
                className={`border border-[#FF2A2A] px-1 py-0.5 font-mono text-[9px] font-semibold tracking-widest text-[#FF2A2A] uppercase sm:px-1.5 sm:text-[10px] ${
                  showInput ? 'hidden sm:inline-block' : ''
                }`}
              >
                Games
              </span>
            )}
          </button>

          {archiveCount > 0 && (
            <nav className="no-scrollbar hidden h-full items-center gap-0.5 overflow-x-auto lg:flex xl:gap-1" aria-label="Archive Filters">
              {tabs.map((tab) => {
                const active = activeTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-tour={tab.id === 'categories' ? 'nav-categories' : undefined}
                    onClick={() => onTabChange(tab.id)}
                    className={`relative flex h-full shrink-0 items-center whitespace-nowrap px-2.5 text-sm font-medium transition-colors duration-200 focus:outline-none xl:px-3 ${
                      active ? 'text-white' : 'text-[#B3B3B3] hover:text-white'
                    }`}
                  >
                    {tab.label}
                    {active && (
                      <motion.span
                        layoutId={`nav-underline-${section}`}
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute right-3 bottom-0 left-3 h-[2px] bg-[#FF2A2A]"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                )
              })}
            </nav>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {!isGames ? (
            <button
              type="button"
              data-tour="games-switch"
              onClick={() => onSectionChange('games')}
              className={`h-8 shrink-0 items-center gap-1 whitespace-nowrap border border-[#242424] bg-[#000000]/65 px-2 text-[11px] font-semibold text-[#D4D4D4] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs ${
                showInput ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 text-[#FF2A2A]" />
              <span>Games</span>
            </button>
          ) : (
            <button
              type="button"
              data-tour="games-switch"
              onClick={() => onSectionChange('cinema')}
              className={`h-8 shrink-0 items-center gap-1 whitespace-nowrap border border-[#242424] bg-[#000000]/65 px-2 text-[11px] font-semibold text-[#D4D4D4] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs ${
                showInput ? 'hidden sm:inline-flex' : 'inline-flex'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Cinema</span>
            </button>
          )}

          {archiveCount > 0 && (
            <div className="relative flex items-center">
              <AnimatePresence initial={false}>
                {showInput ? (
                  <motion.div
                    key="search-input"
                    initial={{ width: 34, opacity: 0.5 }}
                    animate={{ width: isMobile ? 140 : 210, opacity: 1 }}
                    exit={{ width: 34, opacity: 0 }}
                    transition={{ duration: 0.28, ease: EASE }}
                    className="flex items-center overflow-hidden border border-[#FF2A2A] bg-[#000000]/80 px-2.5 py-1 sm:px-3 sm:py-1.5"
                  >
                    <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#B3B3B3] sm:mr-2 sm:h-4 sm:w-4" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => onSearchChange(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.preventDefault()
                          onSearchChange('')
                          setSearchOpen(false)
                          e.currentTarget.blur()
                        }
                      }}
                      onBlur={() => {
                        if (!searchQuery) setSearchOpen(false)
                      }}
                      placeholder={isGames ? 'Filter games...' : 'Filter archive...'}
                      className="w-full bg-transparent text-base text-white placeholder-[#777777] focus:outline-none sm:text-sm"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => {
                          onSearchChange('')
                          setSearchOpen(false)
                        }}
                        className="ml-1 p-0.5 text-[#B3B3B3] hover:text-white"
                        aria-label="Clear filter"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </motion.div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#000000]/45 text-white transition-colors duration-200 hover:border-[#FF2A2A] sm:h-9 sm:w-9"
                    title={isGames ? 'Filter Games' : 'Filter Archive'}
                    aria-label={isGames ? 'Filter Games' : 'Filter Archive'}
                  >
                    <Search className="h-4 w-4" />
                  </button>
                )}
              </AnimatePresence>
            </div>
          )}

          <button
            type="button"
            data-tour="add-trigger"
            onClick={onOpenAdd}
            className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#E50914] bg-[#E50914] px-3.5 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:border-[#FF2A2A] hover:bg-[#FF2A2A] lg:flex xl:px-4"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>{isGames ? 'Add Game' : 'Add Title'}</span>
          </button>

          <button
            type="button"
            data-tour="settings-trigger"
            onClick={onOpenSettings}
            className="flex h-8 w-8 items-center justify-center border border-white/15 bg-[#000000]/45 text-[#CCCCCC] transition-colors duration-200 hover:border-[#FF2A2A] hover:text-white sm:h-9 sm:w-9"
            title="Settings & Backup"
            aria-label="Settings & Backup"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  )
}
