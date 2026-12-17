import { useId, useState } from 'react'
import { X } from 'lucide-react'
import { normalizeUserRating } from '../utils/ratings'

const STAR_PATH =
  'M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.31l-5.84 3.07 1.11-6.51-4.72-4.6 6.53-.95L12 2.4z'

function StarIcon({ fillRatio, starIndex }) {
  const gradId = useId()
  const pct = Math.round(Math.max(0, Math.min(1, fillRatio)) * 100)

  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${gradId}-${starIndex}`} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset={`${pct}%`} stopColor="#F59E0B" />
          <stop offset={`${pct}%`} stopColor="#2A2A2A" />
        </linearGradient>
      </defs>
      <path
        d={STAR_PATH}
        fill={`url(#${gradId}-${starIndex})`}
        stroke={pct > 0 ? '#F59E0B' : '#3A3A3A'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function StarRatingPicker({ value = null, onChange }) {
  const [hoverValue, setHoverValue] = useState(null)
  const normalized = normalizeUserRating(value)
  const activeValue = hoverValue ?? normalized ?? 0

  const handleSelect = (nextVal) => {
    if (normalized === nextVal) {
      onChange(null)
    } else {
      onChange(nextVal)
    }
  }

  const displayStar =
    activeValue > 0
      ? Number.isInteger(activeValue)
        ? String(activeValue)
        : activeValue.toFixed(1)
      : ''
  const displayTen = activeValue > 0 ? Math.round(activeValue * 2) : null

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border border-t-0 border-[#1A1A1A] bg-[#050505] px-3 py-2">
      <div className="flex items-center gap-2.5">
        <span className="font-mono text-[10px] font-semibold tracking-wider text-[#666666] uppercase">
          Score
        </span>

        <div
          className="flex items-center gap-0.5"
          role="group"
          aria-label="Star and 10-point rating"
          onMouseLeave={() => setHoverValue(null)}
        >
          {[1, 2, 3, 4, 5].map((star) => {
            const fillRatio =
              activeValue >= star ? 1 : activeValue >= star - 0.5 ? 0.5 : 0
            return (
              <div key={star} className="relative flex h-6 w-5 items-center justify-center sm:w-6">
                <StarIcon fillRatio={fillRatio} starIndex={star} />
                <button
                  type="button"
                  aria-label={`Rate ${star - 0.5} stars (${(star - 0.5) * 2}/10)`}
                  onMouseEnter={() => setHoverValue(star - 0.5)}
                  onFocus={() => setHoverValue(star - 0.5)}
                  onBlur={() => setHoverValue(null)}
                  onClick={() => handleSelect(star - 0.5)}
                  className="absolute inset-y-0 left-0 w-1/2 cursor-pointer focus:outline-none"
                />
                <button
                  type="button"
                  aria-label={`Rate ${star} stars (${star * 2}/10)`}
                  onMouseEnter={() => setHoverValue(star)}
                  onFocus={() => setHoverValue(star)}
                  onBlur={() => setHoverValue(null)}
                  onClick={() => handleSelect(star)}
                  className="absolute inset-y-0 right-0 w-1/2 cursor-pointer focus:outline-none"
                />
              </div>
            )
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {activeValue > 0 ? (
          <span className="font-mono text-[11px] font-semibold text-[#CCCCCC]">
            {displayStar}★ <span className="text-[#555555]">·</span>{' '}
            <span className="text-[#888888]">{displayTen}/10</span>
          </span>
        ) : (
          <span className="text-[11px] text-[#555555]">Optional (★ / 10)</span>
        )}

        {normalized !== null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Clear score"
            title="Clear score"
            className="flex h-5 w-5 items-center justify-center border border-[#242424] text-[#777777] transition-colors hover:border-[#FF2A2A] hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  )
}
