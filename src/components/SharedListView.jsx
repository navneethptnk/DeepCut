import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, Film, Gamepad2, Plus, Tv } from 'lucide-react'
import { fetchSharedListBySlug } from '../services/archiveRepository'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { getRatingTier, RATING_TIERS } from '../utils/ratings'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'

function matchesVaultEntry(candidate, existing) {
  if (!candidate || !existing) return false
  if (
    candidate.externalId &&
    existing.externalId &&
    candidate.source &&
    existing.source === candidate.source &&
    String(existing.externalId) === String(candidate.externalId)
  ) {
    return true
  }
  const candTitle = String(candidate.title || '').trim().toLowerCase()
  const existTitle = String(existing.title || '').trim().toLowerCase()
  if (!candTitle || candTitle !== existTitle) return false
  if (candidate.mediaType && existing.mediaType && candidate.mediaType !== existing.mediaType) {
    return false
  }
  const candYear = String(candidate.releaseYear || '').trim()
  const existYear = String(existing.releaseYear || '').trim()
  if (candYear && existYear && candYear !== existYear) return false
  return true
}

export function SharedListView({
  slug,
  isAuthenticated = false,
  vaultReady = true,
  archive = [],
  gamesArchive = [],
  bucketList = [],
  gamesBucketList = [],
  onSaveToBucket,
  onExitList,
}) {
  const [fetchState, setFetchState] = useState({ slug: '', list: null, error: false })
  const [verdictFilter, setVerdictFilter] = useState('all')
  const [savedKeys, setSavedKeys] = useState(() => new Set())

  const loading = fetchState.slug !== slug
  const list = fetchState.slug === slug ? fetchState.list : null
  const loadError = fetchState.slug === slug ? fetchState.error : false

  useEffect(() => {
    let active = true

    fetchSharedListBySlug(slug)
      .then((data) => {
        if (!active) return
        setFetchState({ slug, list: data, error: !data })
      })
      .catch(() => {
        if (!active) return
        setFetchState({ slug, list: null, error: true })
      })

    return () => {
      active = false
    }
  }, [slug])

  useEffect(() => {
    if (list?.title) {
      document.title = `${list.title} — DeepCut Shared List`
    } else {
      document.title = 'DeepCut — Shared List'
    }
  }, [list])

  const filteredItems = useMemo(() => {
    if (!list?.items) return []
    if (verdictFilter === 'all') return list.items
    return list.items.filter((item) => item.ratingTier === verdictFilter)
  }, [list, verdictFilter])

  const isGames = list?.section === 'games'
  const viewerArchive = isGames ? gamesArchive : archive
  const viewerBucket = isGames ? gamesBucketList : bucketList

  const handleAddBucket = (item, itemKey) => {
    if (!onSaveToBucket || !list) return
    onSaveToBucket(item, list.section)
    setSavedKeys((prev) => {
      const next = new Set(prev)
      next.add(itemKey)
      return next
    })
  }

  if (loading) {
    return <DeepCutLoader fullscreen size={56} label="DEEPCUT" />
  }

  return (
    <div className="min-h-dvh bg-[#000000] text-white">
      <header className="sticky top-0 z-30 border-b border-[#1A1A1A] bg-[#000000]/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-3 px-4 sm:h-[70px] sm:px-8 lg:px-12">
          <button
            type="button"
            onClick={onExitList}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src="/deepcut-logo.png"
              alt="DeepCut"
              className="h-6 w-auto object-contain sm:h-7"
            />
            <span className="font-brand text-xs text-white uppercase sm:text-sm">DEEPCUT</span>
          </button>

          <button
            type="button"
            onClick={onExitList}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-[#242424] bg-[#000000] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
          >
            {isAuthenticated ? (
              <>
                <ArrowLeft className="h-3.5 w-3.5 text-[#FF2A2A]" />
                <span>My Vault</span>
              </>
            ) : (
              <span>Sign In / Open DeepCut</span>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1680px] px-4 py-8 pb-[calc(env(safe-area-inset-bottom)+3rem)] sm:px-8 lg:px-12">
        {loadError || !list ? (
          <div className="mx-auto mt-12 max-w-md border border-[#1A1A1A] bg-[#000000] p-8 text-center">
            <p className="font-display text-lg font-bold text-white">
              This shared list is unavailable or was removed.
            </p>
            <p className="mt-2 text-xs text-[#888888]">
              The link may have expired or been revoked by its owner.
            </p>
            <button
              type="button"
              onClick={onExitList}
              className="mt-5 inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white hover:bg-[#FF2A2A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to DeepCut</span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border-b border-[#1A1A1A] pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#140505] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-white uppercase">
                  {isGames ? (
                    <>
                      <Gamepad2 className="h-3 w-3 text-[#FF2A2A]" />
                      <span>GAMES</span>
                    </>
                  ) : (
                    <>
                      <Film className="h-3 w-3 text-[#FF2A2A]" />
                      <span>CINEMA</span>
                    </>
                  )}
                </span>
                <span className="font-mono text-[11px] font-semibold tracking-wider text-[#777777] uppercase">
                  {list.items.length} {list.items.length === 1 ? 'TITLE' : 'TITLES'}
                </span>
              </div>

              <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-white uppercase sm:text-4xl">
                {list.title}
              </h1>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={verdictFilter === 'all'}
                  onClick={() => setVerdictFilter('all')}
                  className={`border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    verdictFilter === 'all'
                      ? 'border-[#FF2A2A] bg-[#140505] text-white'
                      : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                  }`}
                >
                  All ({list.items.length})
                </button>
                {RATING_TIERS.slice()
                  .reverse()
                  .map((tier) => {
                    const count = list.items.filter((i) => i.ratingTier === tier.id).length
                    const active = verdictFilter === tier.id
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setVerdictFilter(tier.id)}
                        className={`inline-flex items-center gap-1.5 border px-2.5 py-1 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-[#FF2A2A] bg-[#140505] text-white'
                            : 'border-[#1A1A1A] bg-[#000000] text-[#888888] hover:text-white'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                        <span>
                          {tier.label} ({count})
                        </span>
                      </button>
                    )
                  })}
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <div className="border border-[#1A1A1A] bg-[#000000] py-12 text-center text-xs text-[#888888]">
                No titles match this verdict filter.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:gap-4">
                {filteredItems.map((item, idx) => {
                  const tier = getRatingTier(item.ratingTier)
                  const mediaSection = isGames ? 'games' : 'cinema'
                  const sources = buildOrderedArtworkSources(
                    [item.posterUrl, item.backdropCardUrl],
                    'poster',
                    mediaSection,
                    item
                  )
                  const itemKey =
                    item.id ||
                    (item.externalId
                      ? `${item.mediaType || 'movie'}:${item.externalId}`
                      : `${item.mediaType || 'movie'}:${String(item.title || '').toLowerCase()}:${item.releaseYear || 'na'}`)
                  const reactKey = `${itemKey}-${idx}`
                  const inArchive =
                    isAuthenticated && viewerArchive.some((e) => matchesVaultEntry(item, e))
                  const inBucket =
                    isAuthenticated &&
                    (savedKeys.has(itemKey) || viewerBucket.some((e) => matchesVaultEntry(item, e)))

                  const typeLabel =
                    item.mediaType === 'game' ? (
                      <>
                        <Gamepad2 className="h-3 w-3" />
                        <span>Game</span>
                      </>
                    ) : item.mediaType === 'tv' ? (
                      <>
                        <Tv className="h-3 w-3" />
                        <span>Series</span>
                      </>
                    ) : (
                      <>
                        <Film className="h-3 w-3" />
                        <span>Film</span>
                      </>
                    )

                  return (
                    <article
                      key={reactKey}
                      className="flex flex-col border border-[#1A1A1A] bg-[#000000]"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden border-b border-[#1A1A1A]">
                        <CinemaImage
                          src={sources[0] || null}
                          fallbackSrc={sources.slice(1)}
                          alt={item.title}
                          expectedOrientation="portrait"
                          className="h-full w-full"
                          imgClassName="object-cover object-center"
                        />
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-2.5">
                        <div>
                          <h2 className="truncate font-display text-sm font-bold text-white">
                            {item.title}
                          </h2>
                          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[#888888]">
                            {item.releaseYear && <span>{item.releaseYear}</span>}
                            {item.releaseYear && <span>·</span>}
                            <span className="inline-flex items-center gap-1">{typeLabel}</span>
                          </p>
                        </div>

                        <div className="mt-2.5 space-y-2">
                          <span
                            className={`inline-flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-bold uppercase ${tier.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                            <span>{tier.label}</span>
                          </span>

                          {isAuthenticated && (
                            <button
                              type="button"
                              disabled={!vaultReady || inArchive || inBucket}
                              onClick={() => handleAddBucket(item, itemKey)}
                              className={`flex w-full items-center justify-center gap-1 border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                                !vaultReady || inArchive || inBucket
                                  ? 'border-[#1A1A1A] bg-[#050505] text-[#666666]'
                                  : 'border-[#242424] bg-[#000000] text-white hover:border-[#FF2A2A]'
                              }`}
                            >
                              {!vaultReady ? (
                                <span>Syncing...</span>
                              ) : inArchive ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" />
                                  <span>In Archive</span>
                                </>
                              ) : inBucket ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" />
                                  <span>In Bucket List</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="h-3 w-3 text-[#FF2A2A]" />
                                  <span>Bucket List</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
