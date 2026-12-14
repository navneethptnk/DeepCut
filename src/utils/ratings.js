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

export function getComfortLabel(mediaType) {
  if (mediaType === 'tv') return 'My Comfort Show'
  if (mediaType === 'game') return 'My Comfort Game'
  return 'My Comfort Movie'
}
