import { ArrowRightLeft, Plus } from 'lucide-react'

export function EmptyState({ section = 'cinema', onAddFirst, onOpenMigration }) {
  const isGames = section === 'games'
  return (
    <div className="flex min-h-[calc(100dvh-70px)] items-center justify-center bg-[#000000] px-4 pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-12 sm:pt-[calc(env(safe-area-inset-top)+5.5rem)]">
      <div className="max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center sm:p-10">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          {isGames ? 'No games in your archive yet' : 'Nothing in your archive yet'}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#888888]">
          {isGames
            ? 'Log PC, PS5, and Xbox games you’ve played to build your personal game archive.'
            : 'Add movies and shows you’ve watched, or migrate your vault from Letterboxd & IMDb.'}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            data-tour="empty-add-trigger"
            onClick={onAddFirst}
            className="inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-6 py-3 text-sm font-bold text-white hover:bg-[#FF2A2A]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>{isGames ? 'Add Game' : 'Add Title'}</span>
          </button>

          {onOpenMigration && (
            <button
              type="button"
              onClick={onOpenMigration}
              className="inline-flex items-center gap-2 border border-[#2A2A2A] bg-[#000000] px-5 py-3 text-sm font-semibold text-[#E5E5E5] transition-colors hover:border-[#FF2A2A] hover:text-white"
            >
              <ArrowRightLeft className="h-4 w-4 text-[#FF2A2A]" />
              <span>{isGames ? 'Import CSV' : 'Migrate from Letterboxd'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
