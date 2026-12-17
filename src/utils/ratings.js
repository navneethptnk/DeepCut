export const RATING_TIERS = [
  {
    id: 'skip',
    label: 'Skip',
    score: 1,
    badgeClass: 'border-rose-500 bg-[#000000] text-rose-400',
    solidClass: 'border-rose-500 bg-rose-600 text-white',
    dotClass: 'bg-rose-400',
  },
  {
    id: 'timepass',
    label: 'Timepass',
    score: 2,
    badgeClass: 'border-amber-500 bg-[#000000] text-amber-300',
    solidClass: 'border-amber-400 bg-amber-500 text-black',
    dotClass: 'bg-amber-400',
  },
  {
    id: 'go_for_it',
    label: 'Go For It',
    score: 3,
    badgeClass: 'border-emerald-500 bg-[#000000] text-emerald-300',
    solidClass: 'border-emerald-400 bg-emerald-500 text-black',
    dotClass: 'bg-emerald-400',
  },
  {
    id: 'perfect',
    label: 'Perfect',
    score: 4,
    badgeClass: 'border-purple-400 bg-[#000000] text-purple-300',
    solidClass: 'border-purple-400 bg-purple-600 text-white',
    dotClass: 'bg-purple-400',
  },
]

const TIER_MAP = Object.fromEntries(RATING_TIERS.map((tier) => [tier.id, tier]))
const RATING_DISPLAY_STORAGE_KEY = 'deepcut.ratingDisplay.v1'
export const RATING_DISPLAY_EVENT = 'deepcut:rating-display-changed'

export function getRatingTier(tierId) {
  return TIER_MAP[tierId] || TIER_MAP.go_for_it
}

export function migrateNumericRatingToTier(numericValue) {
  const num = Number(numericValue)
  if (Number.isNaN(num)) return 'go_for_it'
  if (num < 5) return 'skip'
  if (num < 7.5) return 'timepass'
  if (num < 9.3) return 'go_for_it'
  return 'perfect'
}

export function normalizeUserRating(raw) {
  if (raw === null || raw === undefined || raw === '') return null
  const num = Number(raw)
  if (Number.isNaN(num) || num <= 0) return null
  const clamped = Math.min(5, Math.max(0.5, num))
  return Math.round(clamped * 2) / 2
}

export function convertTenScaleToUserRating(score10) {
  if (score10 === null || score10 === undefined || score10 === '') return null
  const num = Number(score10)
  if (Number.isNaN(num) || num <= 0) return null
  return normalizeUserRating(num / 2)
}

export function mapUserRatingToTier(userRating) {
  const normalized = normalizeUserRating(userRating)
  if (normalized === null) return null
  if (normalized >= 4.5) return 'perfect'
  if (normalized >= 3.5) return 'go_for_it'
  if (normalized >= 2.5) return 'timepass'
  return 'skip'
}

export function getRatingDisplayPreference() {
  try {
    const val = localStorage.getItem(RATING_DISPLAY_STORAGE_KEY)
    return val === 'ten' ? 'ten' : 'stars'
  } catch {
    return 'stars'
  }
}

export function setRatingDisplayPreference(mode) {
  const next = mode === 'ten' ? 'ten' : 'stars'
  try {
    localStorage.setItem(RATING_DISPLAY_STORAGE_KEY, next)
  } catch {
    // Ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(RATING_DISPLAY_EVENT, { detail: next }))
  }
  return next
}

export function formatUserRating(userRating, mode = getRatingDisplayPreference()) {
  const normalized = normalizeUserRating(userRating)
  if (normalized === null) return ''
  if (mode === 'ten') {
    return `${Math.round(normalized * 2)}/10`
  }
  const displayNum = Number.isInteger(normalized) ? String(normalized) : normalized.toFixed(1)
  return `${displayNum}★`
}

export function formatVerdictWithRating(
  tierId,
  userRating,
  mode = getRatingDisplayPreference()
) {
  const tier = getRatingTier(tierId)
  const score = formatUserRating(userRating, mode)
  return score ? `${tier.label} · ${score}` : tier.label
}
