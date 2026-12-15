import { useState } from 'react'
import { AlertTriangle, Check, X } from 'lucide-react'
import { isValidHttpUrl } from '../utils/url'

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
            <span>Image could not be loaded — check the link or try another image URL</span>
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
  placeholder = 'https://...',
  aspect = 'poster',
  previewAlt = 'Artwork preview',
  hint = '',
}) {
  const trimmed = String(value || '').trim()
  const hasValue = trimmed.length > 0
  const isSyntaxValid = hasValue && isValidHttpUrl(trimmed)

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[#B3B3B3]">
        {label}
      </label>
      <div className="flex items-stretch gap-2">
        <input
          id={id}
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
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
            onClick={() => onChange('')}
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
          <span>URL must start with http:// or https://</span>
        </p>
      )}

      {isSyntaxValid && <LiveUrlPreview key={trimmed} url={trimmed} aspect={aspect} alt={previewAlt} />}
    </div>
  )
}
