import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { getRatingTier } from '../utils/ratings'
import { copyShareText } from '../utils/shareLink'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

export function ShareListModal({
  section = 'cinema',
  initialTitle = '',
  items = [],
  onCreateShareList,
  onClose,
  onToast,
}) {
  const [listTitle, setListTitle] = useState(initialTitle)
  const [selectedIds, setSelectedIds] = useState(() => items.map((item) => item.id))
  const [creating, setCreating] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [generated, setGenerated] = useState(null)
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef(null)

  useEffect(() => {
    const releaseScrollLock = acquireBodyScrollLock()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      releaseScrollLock()
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [onClose])

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selectedItems = useMemo(
    () => items.filter((item) => selectedSet.has(item.id)),
    [items, selectedSet]
  )
  const allSelected = items.length > 0 && selectedItems.length === items.length

  const toggleItem = (id) => {
    setErrorMsg('')
    setGenerated(null)
    setCopied(false)
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]
    )
  }

  const handleToggleAll = () => {
    setErrorMsg('')
    setGenerated(null)
    setCopied(false)
    if (allSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(items.map((item) => item.id))
    }
  }

  const handleCreateAndCopy = async (e) => {
    e.preventDefault()
    if (creating) return
    setErrorMsg('')

    const cleanTitle = listTitle.trim()
    if (!cleanTitle) {
      setErrorMsg('Please enter a title for your shared list.')
      return
    }
    if (selectedItems.length === 0) {
      setErrorMsg('Select at least 1 title to share.')
      return
    }

    setCreating(true)
    try {
      const result = await onCreateShareList({
        section,
        title: cleanTitle,
        items: selectedItems,
      })
      setGenerated(result)
      try {
        await copyShareText(result.url)
        setCopied(true)
        onToast?.('Share link copied to clipboard.')
      } catch {
        setCopied(false)
        onToast?.('Share link created — copy it below.')
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Could not create shared list link.')
    } finally {
      setCreating(false)
    }
  }

  const handleCopyAgain = async () => {
    if (!generated?.url) return
    try {
      await copyShareText(generated.url)
      setCopied(true)
      onToast?.('Share link copied to clipboard.')
      if (copyTimerRef.current) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 1800)
    } catch {
      onToast?.('Could not copy to clipboard.')
    }
  }

  const mediaSection = section === 'games' ? 'games' : 'cinema'

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      onClick={onClose}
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
        aria-label={`Share ${initialTitle || 'List'}`}
        className="flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden border border-[#242424] bg-[#000000] sm:my-auto"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#1A1A1A] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-[#FF2A2A]" />
            <span className="text-xs font-semibold tracking-wider text-white uppercase">
              Share List
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share list dialog"
            className="flex h-8 w-8 items-center justify-center border border-[#242424] bg-[#000000] text-[#888888] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleCreateAndCopy} className="flex min-h-0 flex-1 flex-col">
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
                htmlFor="share-list-title"
                className="mb-1.5 block text-xs font-medium text-[#B3B3B3]"
              >
                List Title
              </label>
              <input
                id="share-list-title"
                type="text"
                value={listTitle}
                onChange={(e) => {
                  setListTitle(e.target.value)
                  setGenerated(null)
                  setCopied(false)
                  if (errorMsg) setErrorMsg('')
                }}
                placeholder="e.g. My Best Horror Picks"
                className="w-full border border-[#2A2A2A] bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:border-[#FF2A2A] focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#B3B3B3]">
                  Titles ({selectedItems.length} of {items.length})
                </span>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleAll}
                    className="border border-[#242424] bg-[#000000] px-2.5 py-1 text-[11px] font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    {allSelected ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>

              <div className="max-h-60 space-y-1.5 overflow-y-auto border border-[#1A1A1A] bg-[#000000] p-2">
                {items.length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-[#777777]">
                    No titles available in this section yet.
                  </p>
                ) : (
                  items.map((item) => {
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
                            ? 'border-[#2A2A2A] bg-[#050505]'
                            : 'border-[#141414] bg-[#000000] opacity-60 hover:opacity-90'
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
                        className={`inline-flex shrink-0 items-center gap-1 border px-1.5 py-0.5 text-[10px] font-semibold ${tier.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                        <span>{tier.label}</span>
                      </span>
                    </button>
                    )
                  })
                )}
              </div>
            </div>

            <div className="flex items-start gap-2 border border-[#1A1A1A] bg-[#050505] px-3 py-2.5 text-[11px] leading-relaxed text-[#888888]">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
              <span>
                Shares only titles, posters, and verdicts — personal notes and watch dates are never
                included.
              </span>
            </div>

            {generated && (
              <div className="space-y-2 border border-[#242424] bg-[#000000] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider text-emerald-400 uppercase">
                    <Link2 className="h-3 w-3" />
                    <span>{copied ? 'Copied to clipboard' : 'Share link ready'}</span>
                  </span>
                  <span className="font-mono text-[10px] text-[#666666]">/?list={generated.slug}</span>
                </div>

                <input
                  type="text"
                  readOnly
                  value={generated.url}
                  onFocus={(e) => e.target.select()}
                  aria-label="Generated share link"
                  className="w-full border border-[#1A1A1A] bg-[#050505] px-2.5 py-1.5 font-mono text-xs text-[#E5E5E5] focus:border-[#FF2A2A] focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyAgain}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      copied
                        ? 'border-emerald-500 bg-[#000000] text-emerald-400'
                        : 'border-[#2A2A2A] bg-[#000000] text-white hover:border-[#FF2A2A]'
                    }`}
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy Again'}</span>
                  </button>

                  <a
                    href={generated.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 border border-[#2A2A2A] bg-[#000000] px-3 py-1.5 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Preview</span>
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#1A1A1A] px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#2A2A2A] bg-[#000000] px-4 py-2 text-xs font-semibold text-[#B3B3B3] hover:text-white"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={creating || selectedItems.length === 0}
              className="inline-flex items-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A] disabled:opacity-50"
            >
              {creating ? (
                <DeepCutLoader size={16} />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              <span>{creating ? 'Creating Link…' : 'Create & Copy Share Link'}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
