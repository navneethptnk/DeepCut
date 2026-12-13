import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Check,
  Copy,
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
import {
  buildShareTargets,
  canUseNativeShare,
  copyShareText,
  triggerNativeShare,
} from '../utils/shareLink'
import { CinemaImage } from './CinemaImage'

const EASE = [0.22, 1, 0.36, 1]

export function ShareModal({ item, onClose, onToast }) {
  const [copiedMode, setCopiedMode] = useState(null)

  const targets = useMemo(() => buildShareTargets(item), [item])
  const tier = getRatingTier(item.ratingTier)
  const nativeSupported = canUseNativeShare()

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [onClose])

  const handleCopy = async (mode, value, toastMessage) => {
    try {
      await copyShareText(value)
      setCopiedMode(mode)
      onToast?.(toastMessage)
      window.setTimeout(() => {
        setCopiedMode((current) => (current === mode ? null : current))
      }, 1800)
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

  const handleSystemShare = async () => {
    const result = await triggerNativeShare(item)
    if (result.method === 'native') {
      onToast?.(`Shared "${item.title}".`)
      onClose()
    } else if (result.method !== 'cancelled') {
      onToast?.('System share menu is unavailable in this browser.')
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
      className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-[#000000]/85 px-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+0.75rem)] sm:px-6"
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
        className="w-full max-w-md border border-[#242424] bg-[#000000]"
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
          <div className="flex items-center gap-3.5 border border-[#1A1A1A] bg-[#000000] p-3">
            <div className="aspect-[2/3] w-12 shrink-0 overflow-hidden border border-[#1A1A1A]">
              <CinemaImage
                src={item.posterUrl || item.backdropCardUrl}
                alt={item.title}
                className="h-full w-full"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-bold text-white">{item.title}</p>
              <p className="mt-0.5 truncate text-xs text-[#888888]">
                {[item.releaseYear, item.certification, item.runtimeDisplay]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <span
                className={`mt-1.5 inline-flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-bold uppercase ${tier.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 ${tier.dotClass}`} />
                {tier.label}
              </span>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-semibold tracking-wider text-[#666666] uppercase">
              Share via
            </p>
            <div className="grid grid-cols-3 gap-2">
              {appTargets.map((target) => {
                const Icon = target.icon
                if (target.onClick) {
                  return (
                    <button
                      key={target.id}
                      type="button"
                      onClick={target.onClick}
                      className={`flex flex-col items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-2 py-3 text-xs font-medium text-[#CCCCCC] transition-colors ${target.accent}`}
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
                    className={`flex flex-col items-center justify-center gap-1.5 border border-[#242424] bg-[#000000] px-2 py-3 text-xs font-medium text-[#CCCCCC] transition-colors ${target.accent}`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{target.label}</span>
                  </a>
                )
              })}
            </div>
          </div>

          <div className="border border-[#1A1A1A] bg-[#000000] p-3">
            <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-[#A3A3A3]">
              {targets.shareText}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                handleCopy(
                  'link',
                  targets.shareUrl,
                  `Copied share link for "${item.title}".`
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
                  <span>Copy Note + Link</span>
                </>
              )}
            </button>
          </div>

          {nativeSupported && (
            <button
              type="button"
              onClick={handleSystemShare}
              className="flex w-full items-center justify-center gap-2 border border-[#1A1A1A] bg-[#000000] px-3 py-2 text-xs font-medium text-[#888888] transition-colors hover:border-[#2A2A2A] hover:text-white"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Open System Share Sheet</span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
