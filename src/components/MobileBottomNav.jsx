import { motion } from 'framer-motion'
import { Film, Gamepad2, Heart, Home, Layers, Plus, Tv } from 'lucide-react'

const CINEMA_ITEMS = [
  { id: 'all', label: 'Home', Icon: Home },
  { id: 'movie', label: 'Movies', Icon: Film },
  { id: 'tv', label: 'Shows', Icon: Tv },
  { id: 'categories', label: 'Categories', Icon: Layers },
]

const GAME_ITEMS = [
  { id: 'all', label: 'Games', Icon: Gamepad2 },
  { id: 'categories', label: 'Categories', Icon: Layers },
  { id: 'suggestions', label: 'Picks', Icon: Heart },
]

export function MobileBottomNav({
  section = 'cinema',
  activeTab,
  onTabChange,
  onOpenAdd,
  archiveCount,
}) {
  const isGames = section === 'games'
  const items = isGames ? GAME_ITEMS : CINEMA_ITEMS

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="fixed right-0 bottom-0 left-0 z-40 select-none border-t border-[#1A1A1A] bg-[#000000]/96 pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className={`mx-auto grid h-16 max-w-xl ${isGames ? 'grid-cols-4' : 'grid-cols-5'}`}>
        {items.map(({ id, label, Icon }) => {
          const active = activeTab === id
          return (
            <button
              key={id}
              type="button"
              data-tour={id === 'categories' ? 'mobile-categories' : undefined}
              disabled={archiveCount === 0 && id !== 'all'}
              onClick={() => {
                onTabChange(id)
                window.scrollTo({ top: 0, behavior: 'auto' })
              }}
              className={`relative flex flex-col items-center justify-center gap-1 transition-[transform,color,background-color] duration-150 active:scale-[0.96] active:bg-[#0D0D0D] disabled:pointer-events-none disabled:opacity-35 ${
                active ? 'text-white' : 'text-[#777777] active:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`ios-bottom-indicator-${section}`}
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute top-0 right-3 left-3 h-[2px] bg-[#FF2A2A]"
                  aria-hidden="true"
                />
              )}
              <Icon className="h-5 w-5 stroke-[1.9]" />
              <span className="text-[10px] font-medium tracking-wide">{label}</span>
            </button>
          )
        })}

        <button
          type="button"
          data-tour="add-trigger-mobile"
          onClick={onOpenAdd}
          className="relative flex flex-col items-center justify-center gap-1 text-[#FF2A2A] transition-[transform,background-color] duration-150 active:scale-[0.96] active:bg-[#140505]"
          aria-label={isGames ? 'Add Game' : 'Add Title'}
        >
          <Plus className="h-5 w-5 stroke-[2.4]" />
          <span className="text-[10px] font-semibold tracking-wide text-white">Add</span>
        </button>
      </div>
    </nav>
  )
}
