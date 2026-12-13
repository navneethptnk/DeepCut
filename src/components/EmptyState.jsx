import { Plus } from 'lucide-react'

export function EmptyState({ section = 'cinema', onAddFirst, onLoadSample }) {
  const isGames = section === 'games'
  return (
    <div className="flex min-h-[calc(100vh-70px)] items-center justify-center bg-[#000000] px-4 py-12">
      <div className="max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center sm:p-10">
        <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
          {isGames ? 'No games in your archive yet' : 'Nothing in your archive yet'}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[#888888]">
          {isGames
            ? 'Log PC, PS5, and Xbox games you’ve played to build your personal game archive.'
            : 'Add movies and shows you’ve watched to build your personal reference list.'}
        </p>

        <div className="mt-6 flex flex-col items-center justify-center gap-3">
          <button
            type="button"
            onClick={onAddFirst}
            className="inline-flex items-center gap-2 border border-[#FF2A2A] bg-[#E50914] px-6 py-3 text-sm font-bold text-white hover:bg-[#FF2A2A]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>{isGames ? 'Add Game' : 'Add Title'}</span>
          </button>

          <button
            type="button"
            onClick={onLoadSample}
            className="text-xs font-medium text-[#666666] underline-offset-4 hover:text-[#B3B3B3] hover:underline"
          >
            {isGames ? 'or load sample games' : 'or load sample suggestions'}
          </button>
        </div>
      </div>
    </div>
  )
}
