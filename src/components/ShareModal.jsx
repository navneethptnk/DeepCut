import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  Sparkles,
  X,
} from 'lucide-react'
import { getRatingTier } from '../utils/ratings'
import { buildOrderedArtworkSources } from '../utils/mediaAspect'
import { acquireBodyScrollLock } from '../utils/bodyScrollLock'
import { generateShareCardBlob } from '../utils/shareCardImage'
import {
  buildShareTargets,
  canUseNativeShare,
  copyShareText,
  triggerNativeShare,
} from '../utils/shareLink'
import { CinemaImage } from './CinemaImage'
import { DeepCutLoader } from './DeepCutLoader'

const EASE = [0.22, 1, 0.36, 1]

export function ShareModal({ item, onClose, onToast }) {
  const [copiedMode, setCopiedMode] = useState(null)
  const [cardBusy, setCardBusy] = useState('')
  const [includeNote, setIncludeNote] = useState(false)
  const copyTimeoutRef = useRef(null)
  const preparedCardRef = useRef(null)

  const hasPersonalNote = Boolean(item.memoryNote?.trim())
  const targets = useMemo(
    () => buildShareTargets(item, { includeNote }),
    [item, includeNote]
  )
  const posterSources = useMemo(
    () =>
      buildOrderedArtworkSources(
        [item.posterUrl, item.backdropCardUrl],
        'poster',
        item.mediaType === 'game' ? 'games' : 'cinema',
        item
      ),
    [item]
  )
  const tier = getRatingTier(item.ratingTier)
  const nativeSupported = canUseNativeShare()
  const typeLabel =
    item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film'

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
      if (copyTimeoutRef.current) {
        window.clearTimeout(copyTimeoutRef.current)
      }
    }
  }, [onClose])

  const scheduleCopiedReset = (mode) => {
    if (copyTimeoutRef.current) {
      window.clearTimeout(copyTimeoutRef.current)
    }
    copyTimeoutRef.current = window.setTimeout(() => {
      setCopiedMode((current) => (current === mode ? null : current))
      copyTimeoutRef.current = null
    }, 1800)
  }

  const handleCopy = async (mode, value, toastMessage) => {
    try {
      await copyShareText(value)
      setCopiedMode(mode)
      onToast?.(toastMessage)
      scheduleCopiedReset(mode)
    } catch {
      onToast?.('Could not copy to clipboard.')
    }
  }

  const handleGeminiShare = async () => {
    try {
      await copyShareText(targets.fullMessage)
      onToast?.('Copied suggestion — paste into Gemini.')
    } catch {
      onToast?.('Opening Gemini.')
    }
    window.open(targets.geminiUrl, '_blank', 'noopener,noreferrer')
  }

  const buildCardFile = useCallback(async () => {
    const blob = await generateShareCardBlob(item)
    const slug = String(item.title || 'deepcut')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    return {
      blob,
      fileName: `deepcut-${slug || 'card'}.png`,
      file: new File([blob], `deepcut-${slug || 'card'}.png`, { type: 'image/png' }),
    }
  }, [item])

  useEffect(() => {
    let cancelled = false
    preparedCardRef.current = null
    if (!nativeSupported) return undefined

    buildCardFile()
      .then((built) => {
        if (!cancelled) {
          preparedCardRef.current = built
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [buildCardFile, nativeSupported])

  const saveCardBlob = (blob, fileName) => {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    onToast?.(`Saved share card for "${item.title}".`)
  }

  const handleDownloadCard = async () => {
    if (cardBusy) return
    setCardBusy('download')
    try {
      const built = preparedCardRef.current || (await buildCardFile())
      preparedCardRef.current = built
      saveCardBlob(built.blob, built.fileName)
    } catch {
      onToast?.('Could not generate share card image.')
    } finally {
      setCardBusy('')
    }
  }

  const handleCopyCardImage = async () => {
    if (cardBusy) return
    setCardBusy('copy-image')
    try {
      const built = preparedCardRef.current || (await buildCardFile())
      preparedCardRef.current = built
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': built.blob })])
        setCopiedMode('card')
        onToast?.('Copied poster card image — paste directly into WhatsApp.')
        scheduleCopiedReset('card')
      } else {
        saveCardBlob(built.blob, built.fileName)
      }
    } catch {
      onToast?.('Image clipboard blocked — use Save Card instead.')
    } finally {
      setCardBusy('')
    }
  }

  const handleSystemShare = async () => {
    if (cardBusy) return
    setCardBusy('native')
    try {
      // Reuse prebuilt card file so navigator.share keeps transient user activation on iOS/mobile Safari.
      const cardFile = preparedCardRef.current?.file || null
      const result = await triggerNativeShare(item, cardFile, { includeNote })
      if (result.method === 'native') {
        onToast?.(`Shared "${item.title}".`)
        onClose()
      } else if (result.method !== 'cancelled') {
        onToast?.('System share menu is unavailable in this browser.')
      }
    } finally {
      setCardBusy('')
    }
  }

  const appTargets = [
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: targets.whatsappUrl,
      icon: MessageCircle,
      accent: 'hover:border-emerald-500 hover:text-emerald-300',
    },
    {
      id: 'gemini',
      label: 'Gemini',
      onClick: handleGeminiShare,
      icon: Sparkles,
      accent: 'hover:border-sky-400 hover:text-sky-300',
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: targets.telegramUrl,
      icon: Send,
      accent: 'hover:border-cyan-400 hover:text-cyan-300',
    },
    {
      id: 'messages',
      label: 'Messages',
      href: targets.smsUrl,
      icon: MessageSquare,
      accent: 'hover:border-[#FF2A2A] hover:text-white',
    },
    {
      id: 'email',
      label: 'Email',
      href: targets.emailUrl,
      icon: Mail,
      accent: 'hover:border-[#FF2A2A] hover:text-white',
    },
    {
      id: 'x',
      label: 'X / Post',
      href: targets.xUrl,
      icon: Share2,
      accent: 'hover:border-white hover:text-white',
    },
  ]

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
        aria-label={`Share ${item.title}`}
        className="w-full max-w-md border border-[#242424] bg-[#000000] sm:my-auto"
      >
        <div className="flex items-center justify-between border-b border-[#1A1A1A] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-[#FF2A2A]" />
            <span className="text-xs font-semibold tracking-wider text-white uppercase">
              Share Suggestion
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="flex h-8 w-8 items-center justify-center border border-[#242424] bg-[#000000] text-[#888888] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Neat WhatsApp Share Card Preview */}
          <div className="border border-[#242424] bg-[#000000]">
            <div className="flex items-center justify-between border-b border-[#1A1A1A] bg-[#050505] px-3.5 py-2">
              <span className="font-mono text-[10px] font-bold tracking-wider text-[#FF2A2A] uppercase">
                Hey, here&apos;s my recommendation
              </span>
              <span className="font-brand text-[10px] text-[#888888] uppercase">DEEPCUT</span>
            </div>

            <div className="flex gap-3.5 p-3.5">
              <div className="aspect-[2/3] w-20 shrink-0 overflow-hidden border border-[#1A1A1A]">
                <CinemaImage
                  src={posterSources[0] || null}
                  fallbackSrc={posterSources.slice(1)}
                  alt={item.title}
                  expectedOrientation="portrait"
                  className="h-full w-full"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-sm font-extrabold text-white sm:text-base">
                  {item.title}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[#888888]">
                  {[typeLabel, item.releaseYear, item.certification, item.runtimeDisplay]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <span
                  className={`mt-1.5 inline-flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-bold uppercase ${tier.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                  {tier.label}
                </span>
                {item.overview && (
                  <p className="mt-2 line-clamp-2 text-[11px] leading-relaxed text-[#B3B3B3]">
                    {item.overview}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="border border-[#1A1A1A] bg-[#000000] p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="font-mono text-[10px] tracking-wider text-[#666666] uppercase">
                WhatsApp Message Preview
              </p>
              {hasPersonalNote && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[10px] text-[#AAAAAA] select-none">
                  <input
                    type="checkbox"
                    checked={includeNote}
                    onChange={(e) => setIncludeNote(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#FF2A2A]"
                  />
                  <span>Include personal note</span>
                </label>
              )}
            </div>
            <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-[#CCCCCC]">
              {targets.shareText}
            </p>
            <p className="mt-1.5 truncate font-mono text-[10px] text-[#777777]">
              Open in DeepCut · {targets.shareUrl}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href={targets.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 border border-emerald-500 bg-emerald-600 px-3 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-500"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Share on WhatsApp</span>
            </a>

            <button
              type="button"
              disabled={Boolean(cardBusy)}
              onClick={handleCopyCardImage}
              className="inline-flex items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A] disabled:opacity-50"
            >
              {cardBusy === 'copy-image' ? (
                <DeepCutLoader size={14} />
              ) : copiedMode === 'card' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5 text-[#FF2A2A]" />
              )}
              <span>{copiedMode === 'card' ? 'Card Copied' : 'Copy Poster Card'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(cardBusy)}
              onClick={handleDownloadCard}
              className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-2 text-xs font-semibold text-[#CCCCCC] transition-colors hover:border-[#FF2A2A] hover:text-white disabled:opacity-50"
            >
              {cardBusy === 'download' ? (
                <DeepCutLoader size={14} />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Save Card PNG</span>
            </button>

            <button
              type="button"
              onClick={() =>
                handleCopy(
                  'link',
                  targets.shareUrl,
                  `Copied DeepCut link for "${item.title}".`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FF2A2A]"
            >
              {copiedMode === 'link' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Link Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                handleCopy(
                  'full',
                  targets.fullMessage,
                  `Copied recommendation for "${item.title}".`
                )
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 border border-[#FF2A2A] bg-[#E50914] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#FF2A2A]"
            >
              {copiedMode === 'full' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Message</span>
                </>
              )}
            </button>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-[#666666] uppercase">
              More Apps
            </p>
            <div className="grid grid-cols-3 gap-2">
              {appTargets
                .filter((t) => t.id !== 'whatsapp')
                .map((target) => {
                  const Icon = target.icon
                  if (target.onClick) {
                    return (
                      <button
                        key={target.id}
                        type="button"
                        onClick={target.onClick}
                        className={`flex flex-col items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-2 py-2.5 text-xs font-medium text-[#CCCCCC] transition-colors ${target.accent}`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{target.label}</span>
                      </button>
                    )
                  }
                  return (
                    <a
                      key={target.id}
                      href={target.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex flex-col items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-2 py-2.5 text-xs font-medium text-[#CCCCCC] transition-colors ${target.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{target.label}</span>
                    </a>
                  )
                })}
            </div>
          </div>

          {nativeSupported && (
            <button
              type="button"
              disabled={Boolean(cardBusy)}
              onClick={handleSystemShare}
              className="flex w-full items-center justify-center gap-2 border border-[#1A1A1A] bg-[#000000] px-3 py-2 text-xs font-medium text-[#888888] transition-colors hover:border-[#2A2A2A] hover:text-white disabled:opacity-50"
            >
              {cardBusy === 'native' ? (
                <DeepCutLoader size={14} />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
              <span>Share Card via System Sheet</span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
