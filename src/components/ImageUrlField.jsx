import { useEffect, useState } from 'react'
import { AlertTriangle, Check, Loader2, X } from 'lucide-react'
import {
  isResolvableExternalPageUrl,
  isValidHttpUrl,
  normalizeImageInputUrl,
  resolveExternalImageUrl,
} from '../utils/url'

function LiveUrlPreview({ url, aspect, alt }) {
  const [status, setStatus] = useState('loading')

  const boxClass =
    aspect === 'backdrop'
      ? 'aspect-video w-36 shrink-0 border bg-[#000000]'
      : 'aspect-[2/3] w-20 shrink-0 border bg-[#000000]'

  return (
    <div className="mt-2.5 flex items-start gap-3">
      <div
        className={`relative overflow-hidden ${boxClass} ${
          status === 'error' ? 'border-[#FF2A2A]/60 bg-[#140505]' : 'border-[#1A1A1A]'
        }`}
      >
        {status !== 'error' ? (
          <img
            src={url}
            alt={alt || 'Artwork preview'}
            referrerPolicy="no-referrer"
            onLoad={() => setStatus('loaded')}
            onError={() => setStatus('error')}
            className={`h-full w-full object-cover object-center transition-opacity duration-150 ${
              status === 'loaded' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center p-1.5 text-center">
            <AlertTriangle className="h-4 w-4 text-[#FF2A2A]" />
          </div>
        )}
        {status === 'loading' && (
          <div className="absolute inset-0 bg-[#0A0A0A]" aria-hidden="true" />
        )}
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        {status === 'error' ? (
          <p className="flex items-start gap-1.5 border border-[#FF2A2A]/60 bg-[#140505] px-2.5 py-2 text-xs leading-snug text-[#FF8A8A]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
            <span>
              Could not load image from this URL. Try copying the direct image link or Wikipedia
              page/file URL.
            </span>
          </p>
        ) : status === 'loaded' ? (
          <p className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-400">
            <Check className="h-3 w-3" />
            <span>Preview loaded</span>
          </p>
        ) : (
          <p className="text-[11px] text-[#777777]">Loading preview…</p>
        )}
      </div>
    </div>
  )
}

export function ImageUrlField({
  id,
  label,
  value,
  onChange,
  placeholder = 'https://upload.wikimedia.org/... or Wikipedia link',
  aspect = 'poster',
  previewAlt = 'Artwork preview',
  hint = '',
}) {
  const [resolveState, setResolveState] = useState({ forUrl: '', failed: false })
  const [resolvedForUrl, setResolvedForUrl] = useState('')

  const trimmed = String(value || '').trim()
  const normalized = normalizeImageInputUrl(trimmed)
  const hasValue = trimmed.length > 0
  const isSyntaxValid = hasValue && isValidHttpUrl(trimmed)
  const needsPageResolve = isSyntaxValid && isResolvableExternalPageUrl(normalized)
  const isResolving = needsPageResolve && resolveState.forUrl !== normalized
  const resolveFailed =
    needsPageResolve && resolveState.forUrl === normalized && resolveState.failed

  useEffect(() => {
    if (!isSyntaxValid) return undefined

    if (normalized && normalized !== trimmed && !needsPageResolve) {
      const timer = window.setTimeout(() => {
        onChange(normalized)
      }, 0)
      return () => window.clearTimeout(timer)
    }

    if (!needsPageResolve || resolveState.forUrl === normalized) return undefined

    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const directUrl = await resolveExternalImageUrl(normalized)
        if (!active) return
        if (directUrl && directUrl !== normalized && !isResolvableExternalPageUrl(directUrl)) {
          setResolvedForUrl(directUrl)
          setResolveState({ forUrl: directUrl, failed: false })
          onChange(directUrl)
        } else {
          setResolveState({ forUrl: normalized, failed: true })
        }
      } catch {
        if (active) setResolveState({ forUrl: normalized, failed: true })
      }
    }, 180)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [trimmed, normalized, isSyntaxValid, needsPageResolve, resolveState.forUrl, onChange])

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <input
          id={id}
          type="text"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            setResolvedForUrl('')
            onChange(e.target.value)
          }}
          placeholder={placeholder}
          className={`min-w-0 flex-1 border bg-[#000000] px-3 py-2 text-base text-white placeholder-[#555555] focus:outline-none sm:text-sm ${
            hasValue && !isSyntaxValid
              ? 'border-[#FF2A2A]'
              : 'border-[#2A2A2A] focus:border-[#FF2A2A]'
          }`}
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              setResolvedForUrl('')
              setResolveState({ forUrl: '', failed: false })
              onChange('')
            }}
            aria-label={`Clear ${label}`}
            className="inline-flex shrink-0 items-center gap-1 border border-[#242424] bg-[#000000] px-3 text-xs font-medium text-[#B3B3B3] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        )}
      </div>

      {hint && <p className="mt-1 text-[11px] text-[#666666]">{hint}</p>}

      {hasValue && !isSyntaxValid && (
        <p className="mt-1.5 flex items-center gap-1.5 border border-[#FF2A2A]/60 bg-[#140505] px-2.5 py-1.5 text-xs text-[#FF8A8A]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
          <span>Enter a valid http:// or https:// image or Wikipedia link</span>
        </p>
      )}

      {isResolving && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-[#A3A3A3]">
          <Loader2 className="h-3 w-3 animate-spin text-[#FF2A2A]" />
          <span>Resolving direct poster image…</span>
        </p>
      )}

      {resolveFailed && !isResolving && (
        <p className="mt-1.5 flex items-start gap-1.5 border border-[#FF2A2A]/60 bg-[#140505] px-2.5 py-2 text-xs leading-snug text-[#FF8A8A]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF2A2A]" />
          <span>
            No poster image found on that page — open the poster image and copy its direct link.
          </span>
        </p>
      )}

      {resolvedForUrl === normalized && normalized && !isResolving && (
        <p className="mt-1.5 text-[11px] text-[#888888]">
          Extracted direct image URL automatically.
        </p>
      )}

      {isSyntaxValid && !isResolving && !needsPageResolve && (
        <LiveUrlPreview
          key={normalized}
          url={normalized}
          aspect={aspect}
          alt={previewAlt}
        />
      )}
    </div>
  )
}
