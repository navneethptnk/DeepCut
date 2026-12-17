import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { AlertCircle, Check, ListPlus, Search, X } from 'lucide-react'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { getRatingTier } from '../utils/ratings'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

export function PlaylistEditorModal({
  section = 'cinema',
  items = [],
  initialPlaylist = null,
  onSave,
  onClose,
}) {
  const isEditing = Boolean(initialPlaylist?.id)
  const [name, setName] = useState(initialPlaylist?.name || '')
  const [selectedIds, setSelectedIds] = useState(() => {
    if (!Array.isArray(initialPlaylist?.itemIds)) return []
    const validItemIds = new Set(items.map((item) => item.id))
    return Array.from(new Set(initialPlaylist.itemIds.filter((id) => validItemIds.has(id))))
  })
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const onCloseRef = useRef(onClose)
  const savingRef = useRef(saving)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    savingRef.current = saving
  }, [saving])

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        if (!savingRef.current) onCloseRef.current?.()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    const releaseScrollLock = acquireBodyScrollLock()
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      releaseScrollLock()
    }
  }, [])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((item) => {
      const text = [
        item.title,
        item.releaseYear,
        ...(item.genres || []),
        ...(item.platforms || []),
      ]
        .join(' ')
        .toLowerCase()
      return text.includes(q)
    })
  }, [items, query])

  const toggleItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]
    )
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (saving) return
    setErrorMsg('')

    const cleanName = name.trim()
    if (!cleanName) {
      setErrorMsg('Playlist name is required.')
      return
    }

    setSaving(true)
    try {
      await onSave({
        id: initialPlaylist?.id || null,
        name: cleanName,
        itemIds: selectedIds,
      })
      onClose()
    } catch (err) {
      setErrorMsg(err?.message || 'Could not save playlist.')
      setSaving(false)
    }
  }

  const mediaSection = section === 'games' ? 'games' : 'cinema'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      onClick={() => {
        if (!saving) onClose()
      }}
      className="fixed inset-0 z-[65] flex items-start justify-center overflow-y-auto overscroll-contain bg-[#000000]/85 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:items-center sm:px-6 sm:py-8"
    >
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        transition={{ duration: 0.24, ease: EASE }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={isEditing ? 'Edit Playlist' : 'Create Playlist'}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#1A1A1A] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ListPlus className="h-4 w-4 text-[#FF2A2A]" />
            <span className="text-xs font-semibold tracking-wider text-white uppercase">
              {isEditing ? 'Edit Playlist' : 'New Playlist'}
            </span>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              if (!saving) onClose()
            }}
            aria-label="Close playlist editor"
            className="flex h-8 w-8 items-center justify-center border border-[#242424] bg-[#000000] text-[#888888] transition-colors hover:border-[#FF2A2A] hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-5">
            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 border border-[#FF2A2A] bg-[#140505] px-3 py-2 text-xs text-[#FF8A8A]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#FF2A2A]" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="playlist-name-input"
                className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
              >
                Playlist Name *
              </label>
              <input
                id="playlist-name-input"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  if (errorMsg) setErrorMsg('')
                }}
                placeholder={section === 'games' ? 'e.g. Co-op Nights' : 'e.g. Late Night Sci-Fi'}
                className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#B3B3B3]">
                  Select Titles ({selectedIds.length} selected)
                </span>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[11px] font-medium text-[#888888] hover:text-white"
                  >
                    Clear selection
                  </button>
                )}
              </div>

              <div className="relative mb-2">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#666666]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Filter archived titles"
                  placeholder="Filter your archived titles..."
                  className="w-full border border-[#242424] bg-[#000000] py-1.5 pr-8 pl-8 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear filter"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#666666] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="max-h-64 space-y-1.5 overflow-y-auto border border-[#1A1A1A] bg-[#000000] p-2">
                {filteredItems.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#666666]">
                    {items.length === 0
                      ? 'Add titles to your archive first to include them in a playlist.'
                      : 'No titles match that filter.'}
                  </p>
                ) : (
                  filteredItems.map((item) => {
                    const checked = selectedSet.has(item.id)
                    const tier = getRatingTier(item.ratingTier)
                    const thumbSources = buildOrderedArtworkSources(
                      [item.posterUrl, item.backdropCardUrl],
                      'poster',
                      mediaSection,
                      item
                    )

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() => toggleItem(item.id)}
                        className={`flex w-full items-center gap-2.5 border p-2 text-left transition-colors ${
                          checked
                            ? 'border-[#FF2A2A]/70 bg-[#140505]'
                            : 'border-[#141414] bg-[#000000] hover:border-[#2A2A2A]'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center border ${
                            checked
                              ? 'border-[#FF2A2A] bg-[#FF2A2A] text-white'
                              : 'border-[#333333] bg-[#000000]'
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>

                        <CinemaImage
                          src={thumbSources[0] || null}
                          fallbackSrc={thumbSources.slice(1)}
                          alt=""
                          expectedOrientation="portrait"
                          className="aspect-[2/3] w-8 shrink-0 border border-[#1A1A1A]"
                        />

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">{item.title}</p>
                          <p className="truncate text-[11px] text-[#777777]">
                            {[
                              item.releaseYear,
                              item.mediaType === 'game'
                                ? 'Game'
                                : item.mediaType === 'tv'
                                  ? 'Series'
                                  : 'Film',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>

                        <span
                          className={`h-2 w-2 shrink-0 ${tier.dotClass}`}
                          title={tier.label}
                          aria-hidden="true"
                        />
                      </button>
                    )
                  })
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#1A1A1A] px-5 py-3.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                if (!saving) onClose()
              }}
              className="border border-[#2A2A2A] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#B3B3B3] hover:text-white disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
            >
              {saving ? (
                <DeepCutLoader size={16} />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )}
              <span>{saving ? 'Saving…' : isEditing ? 'Save Playlist' : 'Create Playlist'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
