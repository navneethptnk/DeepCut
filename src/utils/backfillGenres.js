export const BACKFILL_GENRES = [
  {
    id: 'action',
    label: 'Action',
    movieIds: [28],
    tvIds: [10759],
    terms: ['action', 'action & adventure'],
  },
  {
    id: 'comedy',
    label: 'Comedy',
    movieIds: [35],
    tvIds: [35],
    terms: ['comedy'],
  },
  {
    id: 'horror',
    label: 'Horror',
    movieIds: [27],
    tvIds: [],
    terms: ['horror'],
  },
  {
    id: 'romance',
    label: 'Romance',
    movieIds: [10749],
    tvIds: [],
    terms: ['romance'],
  },
  {
    id: 'thriller',
    label: 'Thriller',
    movieIds: [53],
    tvIds: [9648],
    terms: ['thriller', 'suspense'],
  },
  {
    id: 'crime',
    label: 'Crime',
    movieIds: [80],
    tvIds: [80],
    terms: ['crime'],
  },
  {
    id: 'sci_fi',
    label: 'Sci-Fi',
    movieIds: [878],
    tvIds: [10765],
    terms: ['sci-fi', 'science fiction', 'sci-fi & fantasy'],
  },
  {
    id: 'drama',
    label: 'Drama',
    movieIds: [18],
    tvIds: [18],
    terms: ['drama'],
  },
  {
    id: 'mystery',
    label: 'Mystery',
    movieIds: [9648],
    tvIds: [9648],
    terms: ['mystery'],
  },
  {
    id: 'fantasy',
    label: 'Fantasy',
    movieIds: [14, 12],
    tvIds: [10765],
    terms: ['fantasy', 'adventure', 'sci-fi & fantasy', 'action & adventure'],
  },
]

export const BACKFILL_GENRE_MAP = Object.fromEntries(
  BACKFILL_GENRES.map((genre) => [genre.id, genre])
)

const ALIAS_TO_SLUG = {
  action: 'action',
  'action & adventure': 'action',
  comedy: 'comedy',
  horror: 'horror',
  romance: 'romance',
  thriller: 'thriller',
  crime: 'crime',
  sci_fi: 'sci_fi',
  'sci-fi': 'sci_fi',
  scifi: 'sci_fi',
  'science fiction': 'sci_fi',
  drama: 'drama',
  mystery: 'mystery',
  fantasy: 'fantasy',
  'fantasy & adventure': 'fantasy',
  adventure: 'fantasy',
}

/**
 * Normalizes a genre slug or display label into a canonical Backfill genre slug.
 */
export function normalizeBackfillGenreSlug(input) {
  if (!input || typeof input !== 'string') return ''
  const key = input.trim().toLowerCase()
  return ALIAS_TO_SLUG[key] || ''
}

/**
 * Deduplicates and validates an array of preferred genre slugs.
 * Empty array means "All Genres".
 */
export function normalizePreferredGenres(rawGenres) {
  if (!Array.isArray(rawGenres)) return []
  const seen = new Set()
  const normalized = []
  for (const raw of rawGenres) {
    const slug = normalizeBackfillGenreSlug(raw)
    if (slug && !seen.has(slug)) {
      seen.add(slug)
      normalized.push(slug)
    }
  }
  return normalized
}

/**
 * Resolves a Rapid Backfill filter chip ID/label to its canonical genre definition.
 */
export function getBackfillGenreByFilterId(filterId) {
  const slug = normalizeBackfillGenreSlug(filterId)
  return slug ? BACKFILL_GENRE_MAP[slug] || null : null
}

/**
 * Builds TMDB's OR-joined `with_genres` parameter (`id1|id2|...`) separately for movie vs tv.
 * Returns empty string when no TMDB genre IDs apply for that mediaType.
 */
export function buildTmdbWithGenresParam(genreSlugs, mediaType = 'movie') {
  const normalized = normalizePreferredGenres(
    Array.isArray(genreSlugs) ? genreSlugs : [genreSlugs]
  )
  if (normalized.length === 0) return ''

  const ids = []
  const seen = new Set()
  const field = mediaType === 'tv' ? 'tvIds' : 'movieIds'
  for (const slug of normalized) {
    const def = BACKFILL_GENRE_MAP[slug]
    if (!def) continue
    for (const id of def[field]) {
      if (!seen.has(id)) {
        seen.add(id)
        ids.push(id)
      }
    }
  }
  return ids.join('|')
}

/**
 * Returns true if selecting `genreSlugs` (or All when empty) can return TMDB TV discover results.
 */
export function hasTmdbTvGenres(genreSlugs) {
  const normalized = normalizePreferredGenres(genreSlugs)
  if (normalized.length === 0) return true
  return normalized.some((slug) => (BACKFILL_GENRE_MAP[slug]?.tvIds?.length || 0) > 0)
}

/**
 * Checks whether a normalized or raw backfill item matches a canonical genre slug.
 */
export function itemMatchesCanonicalGenre(item, slug) {
  const def = BACKFILL_GENRE_MAP[slug]
  if (!def || !item) return false

  if (Array.isArray(item.tmdbGenreIds) && item.tmdbGenreIds.length > 0) {
    const targetIds = item.mediaType === 'tv' ? def.tvIds : def.movieIds
    if (targetIds.some((id) => item.tmdbGenreIds.includes(id))) {
      return true
    }
  }

  const genresLower = (item.genres || []).map((g) => String(g || '').toLowerCase())
  if (def.terms.some((term) => genresLower.some((g) => g === term || g.includes(term)))) {
    return true
  }

  // On TV items, TMDB maps Thriller to Mystery (9648) and Fantasy to Sci-Fi & Fantasy (10765)
  if (item.mediaType === 'tv') {
    if (slug === 'thriller' && genresLower.some((g) => g.includes('mystery'))) return true
    if (slug === 'fantasy' && genresLower.some((g) => g.includes('sci-fi'))) return true
  }

  return false
}

/**
 * Checks whether an item matches at least one canonical genre in `genreSlugs` (or true when empty).
 */
export function itemMatchesAnyCanonicalGenre(item, genreSlugs) {
  const normalized = normalizePreferredGenres(genreSlugs)
  if (normalized.length === 0) return true
  return normalized.some((slug) => itemMatchesCanonicalGenre(item, slug))
}
