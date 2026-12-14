import {
  CINEMA_LANGUAGES,
  getIndustryForLanguage,
  isIndustryCategory,
  normalizeLanguageCode,
} from '../utils/languages'
import {
  CURATED_ANIME_CATALOG,
  CURATED_CINEMA_CATALOG,
  CURATED_GAMES_CATALOG,
} from './rapidBackfillCatalog'

const TMDB_BASE_URL = 'https://api.themoviedb.org/3'
const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p'
const TVMAZE_BASE_URL = 'https://api.tvmaze.com'
const ANILIST_URL = 'https://graphql.anilist.co'
const RAWG_BASE_URL = 'https://api.rawg.io/api'

const DISMISSED_STORAGE_KEY = 'deepcut.rapidbackfill.dismissed.v1'
const POSTER_CACHE_STORAGE_KEY = 'deepcut.rapidbackfill.posterCache.v1'

const TMDB_GENRE_IDS = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  10770: 'TV Movie',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action',
  10765: 'Sci-Fi',
  10768: 'Drama',
}

const TMDB_NAME_TO_GENRE_ID = {
  Comedy: 35,
  Crime: 80,
  Thriller: 53,
  'Sci-Fi': 878,
  Action: 28,
  Drama: 18,
  Mystery: 9648,
  Horror: 27,
  Romance: 10749,
  Adventure: 12,
  Fantasy: 14,
}

const RAWG_FILTER_PARAMS = {
  'For You': { ordering: '-added' },
  'All-Time Hits': { ordering: '-metacritic,-added' },
  'Open World': { tags: 'open-world', ordering: '-added' },
  'RPG & Soulslike': { genres: 'role-playing-games-rpg', ordering: '-added' },
  'Story-Driven': { tags: 'story-rich,singleplayer', ordering: '-added' },
  'Action & FPS': { genres: 'action,shooter', ordering: '-added' },
  Indie: { genres: 'indie', ordering: '-added' },
}

const STEAM_FILTER_QUERIES = {
  'For You': ['action adventure', 'rpg', 'story rich'],
  'All-Time Hits': ['top rated', 'classic', 'masterpiece'],
  'Open World': ['open world', 'sandbox'],
  'RPG & Soulslike': ['souls', 'role playing', 'rpg'],
  'Story-Driven': ['narrative', 'story rich'],
  'Action & FPS': ['shooter', 'fps', 'action'],
  Indie: ['indie', 'roguelike', 'metroidvania'],
}

const TASTE_DELTAS = {
  perfect: 3,
  go_for_it: 2,
  timepass: 0.5,
  skip: -1,
  dismiss: -2,
}

let inMemoryPosterCache = null

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function loadPosterCache() {
  if (inMemoryPosterCache) return inMemoryPosterCache
  try {
    const raw = safeStorageGet(POSTER_CACHE_STORAGE_KEY)
    inMemoryPosterCache = raw ? JSON.parse(raw) : {}
  } catch {
    inMemoryPosterCache = {}
  }
  return inMemoryPosterCache
}

function savePosterCache(cache) {
  inMemoryPosterCache = cache
  try {
    const entries = Object.entries(cache)
    const trimmed = entries.length > 250 ? Object.fromEntries(entries.slice(-250)) : cache
    safeStorageSet(POSTER_CACHE_STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // Ignore quota errors
  }
}

export function normalizeTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
}

function getDecadeBucket(year) {
  const num = Number(year)
  if (!num || Number.isNaN(num)) return ''
  if (num >= 2020) return '2020s'
  if (num >= 2010) return '2010s'
  if (num >= 2000) return '2000s'
  return '90s & Classics'
}

function getItemIdentityKeys(item) {
  const keys = []
  const source = item.source || ''
  const mediaType = item.mediaType || 'movie'
  if (item.externalId !== undefined && item.externalId !== null && item.externalId !== '') {
    keys.push(`ext:${source}:${mediaType}:${String(item.externalId)}`)
    keys.push(`ext:${mediaType}:${String(item.externalId)}`)
    if (source === 'tmdb' || source === 'anilist' || source === 'steam' || source === 'rawg') {
      keys.push(`ext:${source}:${String(item.externalId)}`)
    }
  }
  const titleNorm = normalizeTitleKey(item.title)
  const year = String(item.releaseYear || '').trim()
  if (titleNorm && year) {
    keys.push(`ty:${titleNorm}::${year}`)
  }
  if (titleNorm) {
    keys.push(`tm:${titleNorm}::${mediaType}`)
  }
  return keys
}

function readDismissedList() {
  try {
    const raw = safeStorageGet(DISMISSED_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function getDismissedCount() {
  const list = readDismissedList()
  return list.filter((entry) => typeof entry === 'string' && entry.startsWith('item:')).length || list.length
}

export function dismissBackfillTitle(item) {
  const current = new Set(readDismissedList())
  current.add(`item:${item.uid || `${item.mediaType}-${normalizeTitleKey(item.title)}-${item.releaseYear}`}`)
  for (const key of getItemIdentityKeys(item)) {
    current.add(key)
  }
  safeStorageSet(DISMISSED_STORAGE_KEY, JSON.stringify(Array.from(current)))
}

export function resetDismissedBackfillTitles() {
  try {
    localStorage.removeItem(DISMISSED_STORAGE_KEY)
  } catch {
    // Ignore errors
  }
}

export function buildExclusionIndex({
  archive = [],
  gamesArchive = [],
  bucketList = [],
  gamesBucketList = [],
}) {
  const exactSet = new Set()
  const titleOnlyWithoutYear = new Set()
  const allItems = [...archive, ...gamesArchive, ...bucketList, ...gamesBucketList]

  for (const entry of allItems) {
    for (const key of getItemIdentityKeys(entry)) {
      exactSet.add(key)
    }
    const titleNorm = normalizeTitleKey(entry.title)
    if (titleNorm && !entry.releaseYear) {
      titleOnlyWithoutYear.add(`${titleNorm}::${entry.mediaType || 'movie'}`)
    }
  }

  for (const dismissedKey of readDismissedList()) {
    exactSet.add(dismissedKey)
  }

  return { exactSet, titleOnlyWithoutYear }
}

export function isItemExcluded(item, exclusionIndex, sessionSeenKeys, sessionActedKeys) {
  if (!item || !item.title) return true
  const keys = getItemIdentityKeys(item)
  for (const key of keys) {
    if (exclusionIndex.exactSet.has(key)) return true
    if (sessionSeenKeys && sessionSeenKeys.has(key)) return true
    if (sessionActedKeys && sessionActedKeys.has(key)) return true
  }
  const titleNorm = normalizeTitleKey(item.title)
  const mediaType = item.mediaType || 'movie'
  if (titleNorm && exclusionIndex.titleOnlyWithoutYear.has(`${titleNorm}::${mediaType}`)) {
    return true
  }
  return false
}

export function markSessionSeen(session, item) {
  for (const key of getItemIdentityKeys(item)) {
    session.seenKeys.add(key)
  }
}

export function markSessionActed(session, item) {
  for (const key of getItemIdentityKeys(item)) {
    session.actedKeys.add(key)
  }
}

export function resetSessionFilterFeed(session) {
  session.seenKeys.clear()
  session.cursors = {}
}

export function createTasteSession() {
  return {
    genreWeights: new Map(),
    decadeWeights: new Map(),
    mediaTypeWeights: new Map(),
    languageWeights: new Map(),
    sourceWeights: new Map(),
    seenKeys: new Set(),
    actedKeys: new Set(),
    relatedQueue: [],
    tappedCount: 0,
    cursors: {},
  }
}

export function getBackfillFilters(section, preferredLanguages = []) {
  if (section === 'games') {
    return [
      { id: 'For You', label: 'For You', kind: 'vibe' },
      { id: 'All-Time Hits', label: 'All-Time Hits', kind: 'vibe' },
      { id: 'Open World', label: 'Open World', kind: 'genre' },
      { id: 'RPG & Soulslike', label: 'RPG & Soulslike', kind: 'genre' },
      { id: 'Story-Driven', label: 'Story-Driven', kind: 'genre' },
      { id: 'Action & FPS', label: 'Action & FPS', kind: 'genre' },
      { id: 'Indie', label: 'Indie', kind: 'genre' },
    ]
  }

  const industryChips = (preferredLanguages || [])
    .map((code) => {
      const normalized = normalizeLanguageCode(code)
      const industry = getIndustryForLanguage(normalized)
      return industry ? { id: industry, label: industry, kind: 'industry', languageCode: normalized } : null
    })
    .filter(Boolean)

  return [
    { id: 'For You', label: 'For You', kind: 'vibe' },
    { id: 'All-Time Hits', label: 'All-Time Hits', kind: 'vibe' },
    ...industryChips,
    { id: '2010s', label: '2010s', kind: 'era' },
    { id: '2000s', label: '2000s', kind: 'era' },
    { id: '90s & Classics', label: '90s & Classics', kind: 'era' },
    { id: 'TV Shows', label: 'TV Shows', kind: 'type' },
    { id: 'Anime', label: 'Anime', kind: 'type' },
    { id: 'Comedy', label: 'Comedy', kind: 'genre' },
    { id: 'Crime & Thriller', label: 'Crime & Thriller', kind: 'genre' },
    { id: 'Sci-Fi', label: 'Sci-Fi', kind: 'genre' },
  ]
}

function resolveApiKeys(settings) {
  return {
    tmdbApiKey: (settings?.tmdbApiKey || import.meta.env.VITE_TMDB_API_KEY || '').trim(),
    rawgApiKey: (settings?.rawgApiKey || import.meta.env.VITE_RAWG_API_KEY || '').trim(),
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...options, signal: controller.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

function bumpMapWeight(map, key, delta) {
  if (!key) return
  map.set(key, (map.get(key) || 0) + delta)
}

export function scoreCandidateWithProfile(item, session, preferredLanguages = []) {
  let score = (item.popularity || 50) * 0.15

  if (item._fromRelated) {
    score += 18
  }

  for (const genre of item.genres || []) {
    score += (session.genreWeights.get(genre.toLowerCase()) || 0) * 2.4
  }

  const decade = getDecadeBucket(item.releaseYear)
  if (decade) {
    score += (session.decadeWeights.get(decade) || 0) * 1.6
  }

  if (item.mediaType) {
    score += (session.mediaTypeWeights.get(item.mediaType) || 0) * 1.4
  }

  if (item.originalLanguage) {
    score += (session.languageWeights.get(item.originalLanguage) || 0) * 2.2
    const langIdx = preferredLanguages.indexOf(item.originalLanguage)
    if (langIdx >= 0) {
      score += Math.max(0, 3 - langIdx * 0.4)
    }
  }

  if (item.source) {
    score += (session.sourceWeights.get(item.source) || 0) * 0.5
  }

  return score
}

function mapTmdbItem(entry, mediaTypeFallback) {
  const mediaType = entry.media_type === 'tv' || mediaTypeFallback === 'tv' ? 'tv' : 'movie'
  const title = mediaType === 'tv' ? entry.name : entry.title
  const rawDate = mediaType === 'tv' ? entry.first_air_date : entry.release_date
  const genres = Array.isArray(entry.genre_ids)
    ? entry.genre_ids.map((id) => TMDB_GENRE_IDS[id]).filter(Boolean).slice(0, 4)
    : []
  const posterUrl = entry.poster_path ? `${TMDB_IMG_BASE}/w500${entry.poster_path}` : null
  const backdropUrl = entry.backdrop_path ? `${TMDB_IMG_BASE}/w780${entry.backdrop_path}` : posterUrl

  return {
    uid: `tmdb-${mediaType}-${entry.id}`,
    source: 'tmdb',
    externalId: entry.id,
    mediaType,
    originalLanguage: normalizeLanguageCode(entry.original_language),
    title: title || 'Untitled',
    releaseYear: rawDate ? rawDate.slice(0, 4) : '',
    genres,
    overview: entry.overview || '',
    posterUrl,
    fallbackPosterUrl: posterUrl,
    backdropCardUrl: backdropUrl,
    backdropHeroUrl: entry.backdrop_path ? `${TMDB_IMG_BASE}/original${entry.backdrop_path}` : backdropUrl,
    tmdbRating:
      typeof entry.vote_average === 'number' && entry.vote_average > 0
        ? Number(entry.vote_average.toFixed(1))
        : null,
    popularity: typeof entry.popularity === 'number' ? Math.min(100, entry.popularity * 0.5 + (entry.vote_average || 6) * 5) : 70,
    isAnime: false,
  }
}

function isTmdbEntryAnime(item) {
  return (
    item.originalLanguage === 'ja' &&
    (item.genres || []).some((g) => g.toLowerCase() === 'animation')
  )
}

function mapAniListItem(entry) {
  const mediaType = entry.format === 'MOVIE' ? 'movie' : 'tv'
  const title = entry.title?.english || entry.title?.romaji || 'Untitled'
  const posterUrl = entry.coverImage?.extraLarge || entry.coverImage?.large || null
  const backdropUrl = entry.bannerImage || posterUrl
  const cleanDesc = (entry.description || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\(Source:[^)]+\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()

  const rawGenres = Array.isArray(entry.genres) ? entry.genres.slice(0, 3) : []
  const genres = ['Anime', ...rawGenres.filter((g) => g.toLowerCase() !== 'anime')]

  return {
    uid: `anilist-${mediaType}-${entry.id}`,
    source: 'anilist',
    externalId: entry.id,
    mediaType,
    originalLanguage:
      entry.countryOfOrigin === 'KR' ? 'ko' : entry.countryOfOrigin === 'CN' ? 'zh' : 'ja',
    title,
    releaseYear: entry.seasonYear ? String(entry.seasonYear) : '',
    genres,
    overview: cleanDesc || 'No synopsis available.',
    posterUrl,
    fallbackPosterUrl: posterUrl,
    backdropCardUrl: backdropUrl,
    backdropHeroUrl: backdropUrl,
    tmdbRating:
      typeof entry.averageScore === 'number' && entry.averageScore > 0
        ? Number((entry.averageScore / 10).toFixed(1))
        : null,
    popularity: typeof entry.popularity === 'number' ? Math.min(100, entry.popularity / 2500) : 80,
    isAnime: true,
  }
}

function mapSteamGame(appId, title, extra = {}) {
  const verticalArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`
  const landscapeArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`
  const heroArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`
  return {
    uid: `steam-game-${appId}`,
    source: 'steam',
    externalId: appId,
    mediaType: 'game',
    originalLanguage: '',
    title,
    releaseYear: extra.releaseYear || '',
    platforms: extra.platforms || ['PC'],
    genres: extra.genres || ['Action'],
    overview: extra.overview || '',
    posterUrl: verticalArt,
    fallbackPosterUrl: landscapeArt,
    backdropCardUrl: landscapeArt,
    backdropHeroUrl: heroArt,
    popularity: extra.popularity || 80,
  }
}

function mapRawgGame(g) {
  return {
    uid: `rawg-game-${g.id}`,
    source: 'rawg',
    externalId: g.id,
    mediaType: 'game',
    originalLanguage: '',
    title: g.name,
    releaseYear: g.released ? g.released.slice(0, 4) : '',
    platforms: (g.platforms || [])
      .map((entry) => {
        const name = entry?.platform?.name || ''
        if (name === 'PC') return 'PC'
        if (name === 'PlayStation 5') return 'PS5'
        if (name === 'PlayStation 4') return 'PS4'
        if (name === 'Xbox Series S/X') return 'Xbox Series X|S'
        if (name === 'Xbox One') return 'Xbox One'
        if (name === 'Nintendo Switch') return 'Switch'
        return null
      })
      .filter(Boolean),
    genres: (g.genres || []).map((x) => x.name).slice(0, 3),
    overview: '',
    posterUrl: g.background_image || null,
    fallbackPosterUrl: g.background_image || null,
    backdropCardUrl: g.background_image || null,
    backdropHeroUrl: g.background_image || null,
    popularity: typeof g.added === 'number' ? Math.min(100, g.added / 200) : 75,
  }
}

function matchesCinemaFilter(item, filter, preferredLanguages = []) {
  if (filter === 'Anime') {
    return Boolean(item.isAnime || item.source === 'anilist' || (item.genres || []).includes('Anime'))
  }

  // Strictly enforce preferredLanguages for all non-Anime cinema filters
  if (preferredLanguages.length > 0 && !preferredLanguages.includes(item.originalLanguage)) {
    return false
  }
  // Keep Anime strictly separate outside Anime chip
  if (item.isAnime || item.source === 'anilist' || isTmdbEntryAnime(item)) {
    return false
  }

  if (filter === 'For You' || filter === 'All-Time Hits') return true

  if (isIndustryCategory(filter)) {
    return getIndustryForLanguage(item.originalLanguage) === filter
  }

  const year = Number(item.releaseYear)
  if (filter === '2010s') return year >= 2010 && year <= 2019
  if (filter === '2000s') return year >= 2000 && year <= 2009
  if (filter === '90s & Classics') return year > 0 && year < 2000
  if (filter === 'TV Shows') return item.mediaType === 'tv'

  const genresLower = (item.genres || []).map((g) => g.toLowerCase())
  if (filter === 'Comedy') return genresLower.some((g) => g.includes('comedy'))
  if (filter === 'Crime & Thriller') {
    return genresLower.some((g) => g.includes('crime') || g.includes('thriller') || g.includes('mystery'))
  }
  if (filter === 'Sci-Fi') {
    return genresLower.some((g) => g.includes('sci-fi') || g.includes('science fiction'))
  }
  return true
}

function matchesGamesFilter(item, filter) {
  if (filter === 'For You' || filter === 'All-Time Hits') return true
  const genresLower = (item.genres || []).map((g) => g.toLowerCase())
  if (filter === 'Open World') return genresLower.some((g) => g.includes('open world'))
  if (filter === 'RPG & Soulslike') {
    return genresLower.some((g) => g.includes('rpg') || g.includes('soulslike') || g.includes('role'))
  }
  if (filter === 'Story-Driven') {
    return genresLower.some((g) => g.includes('story') || g.includes('narrative') || g.includes('adventure'))
  }
  if (filter === 'Action & FPS') {
    return genresLower.some((g) => g.includes('fps') || g.includes('shooter') || g.includes('action'))
  }
  if (filter === 'Indie') return genresLower.some((g) => g.includes('indie'))
  return true
}

function buildTmdbDiscoverParams(filter, mediaType, langCode, page) {
  const langConfig = CINEMA_LANGUAGES[langCode] || { tmdbMinVotes: 250 }
  const minVotes =
    mediaType === 'tv'
      ? Math.max(20, Math.round(langConfig.tmdbMinVotes * 0.35))
      : langConfig.tmdbMinVotes

  const params = new URLSearchParams({
    with_original_language: langCode,
    include_adult: 'false',
    language: 'en-US',
    page: String(page),
    'vote_count.gte': String(minVotes),
    sort_by: filter === 'All-Time Hits' ? 'vote_average.desc' : 'popularity.desc',
  })

  // Keep live-action Japanese Cinema distinct from Anime
  if (langCode === 'ja') {
    params.set('without_genres', '16')
  }

  const dateKey = mediaType === 'tv' ? 'first_air_date' : 'primary_release_date'
  if (filter === '2010s') {
    params.set(`${dateKey}.gte`, '2010-01-01')
    params.set(`${dateKey}.lte`, '2019-12-31')
  } else if (filter === '2000s') {
    params.set(`${dateKey}.gte`, '2000-01-01')
    params.set(`${dateKey}.lte`, '2009-12-31')
  } else if (filter === '90s & Classics') {
    params.set(`${dateKey}.gte`, '1970-01-01')
    params.set(`${dateKey}.lte`, '1999-12-31')
  } else if (filter === 'Comedy') {
    params.set('with_genres', '35')
  } else if (filter === 'Crime & Thriller') {
    params.set('with_genres', mediaType === 'tv' ? '80,9648' : '80,53')
  } else if (filter === 'Sci-Fi') {
    params.set('with_genres', mediaType === 'tv' ? '10765' : '878')
  }

  return params.toString()
}

async function fetchTmdbBalancedDiscover({
  apiKey,
  filter,
  preferredLanguages,
  page,
  session,
}) {
  let targetLanguages = preferredLanguages
  if (isIndustryCategory(filter)) {
    const matched = Object.values(CINEMA_LANGUAGES).find((entry) => entry.industry === filter)
    if (matched) targetLanguages = [matched.code]
  }
  if (targetLanguages.length === 0) return []

  const includeMovies = filter !== 'TV Shows'
  const includeTv = filter === 'TV Shows' || filter === 'For You' || filter === 'All-Time Hits' || filter === 'Comedy' || filter === 'Crime & Thriller' || filter === 'Sci-Fi' || isIndustryCategory(filter)

  const perLangBatches = await Promise.all(
    targetLanguages.map(async (langCode) => {
      const requests = []
      if (includeMovies) {
        requests.push(
          fetchJsonWithTimeout(
            `${TMDB_BASE_URL}/discover/movie?api_key=${encodeURIComponent(apiKey)}&${buildTmdbDiscoverParams(filter, 'movie', langCode, page)}`
          )
            .then((d) => (d.results || []).map((r) => mapTmdbItem(r, 'movie')))
            .catch(() => [])
        )
      }
      if (includeTv) {
        requests.push(
          fetchJsonWithTimeout(
            `${TMDB_BASE_URL}/discover/tv?api_key=${encodeURIComponent(apiKey)}&${buildTmdbDiscoverParams(filter, 'tv', langCode, page)}`
          )
            .then((d) => (d.results || []).map((r) => mapTmdbItem(r, 'tv')))
            .catch(() => [])
        )
      }
      const chunks = await Promise.all(requests)
      const combined = chunks
        .flat()
        .filter((item) => item.posterUrl && matchesCinemaFilter(item, filter, preferredLanguages))
      combined.sort((a, b) => scoreCandidateWithProfile(b, session, preferredLanguages) - scoreCandidateWithProfile(a, session, preferredLanguages))
      return { langCode, items: combined }
    })
  )

  // Order languages gently by taste weight while interleaving round-robin so every language surfaces
  perLangBatches.sort(
    (a, b) =>
      (session.languageWeights.get(b.langCode) || 0) -
      (session.languageWeights.get(a.langCode) || 0)
  )

  const interleaved = []
  const maxLen = Math.max(0, ...perLangBatches.map((b) => b.items.length))
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of perLangBatches) {
      if (bucket.items[i]) interleaved.push(bucket.items[i])
    }
  }
  return interleaved
}

async function fetchAniListBatch(page = 1) {
  const graphqlQuery = `
    query ($page: Int) {
      Page(page: $page, perPage: 24) {
        media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) {
          id
          format
          countryOfOrigin
          seasonYear
          genres
          averageScore
          popularity
          description(asHtml: false)
          title {
            romaji
            english
          }
          coverImage {
            extraLarge
            large
          }
          bannerImage
        }
      }
    }
  `

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  try {
    const response = await fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: graphqlQuery, variables: { page } }),
      signal: controller.signal,
    })
    if (!response.ok) return []
    const payload = await response.json()
    const items = Array.isArray(payload?.data?.Page?.media) ? payload.data.Page.media : []
    return items.map(mapAniListItem).filter((item) => Boolean(item.posterUrl))
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}

async function fetchTvMazeBatch(page = 0, preferredLanguages = []) {
  try {
    const data = await fetchJsonWithTimeout(`${TVMAZE_BASE_URL}/shows?page=${page}`, 8000)
    if (!Array.isArray(data)) return []
    return data
      .filter((show) => {
        if (!show.image?.original && !show.image?.medium) return false
        const lang = normalizeLanguageCode(show.language)
        return preferredLanguages.length === 0 || preferredLanguages.includes(lang)
      })
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 60)
      .map((show) => ({
        uid: `tvmaze-tv-${show.id}`,
        source: 'tvmaze',
        externalId: show.id,
        mediaType: 'tv',
        originalLanguage: normalizeLanguageCode(show.language),
        title: show.name || 'Untitled',
        releaseYear: show.premiered ? show.premiered.slice(0, 4) : '',
        genres: Array.isArray(show.genres) ? show.genres.slice(0, 4) : [],
        overview: (show.summary || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
        posterUrl: show.image?.original || show.image?.medium,
        fallbackPosterUrl: show.image?.medium || show.image?.original,
        backdropCardUrl: show.image?.original || show.image?.medium,
        backdropHeroUrl: show.image?.original || show.image?.medium,
        tmdbRating:
          typeof show.rating?.average === 'number' ? Number(show.rating.average.toFixed(1)) : null,
        popularity: show.weight ? Math.min(100, show.weight) : 70,
        isAnime: false,
      }))
  } catch {
    return []
  }
}

async function resolveZeroKeyCinemaPoster(entry) {
  const cache = loadPosterCache()
  const cacheKey = `${entry.mediaType}:${normalizeTitleKey(entry.title)}:${entry.releaseYear}`
  if (cache[cacheKey]?.posterUrl) {
    return {
      ...entry,
      uid: cache[cacheKey].uid || `curated-${entry.mediaType}-${normalizeTitleKey(entry.title)}`,
      source: cache[cacheKey].source || 'imdb-public',
      externalId: cache[cacheKey].externalId || entry.title,
      posterUrl: cache[cacheKey].posterUrl,
      fallbackPosterUrl: cache[cacheKey].fallbackPosterUrl || cache[cacheKey].posterUrl,
      backdropCardUrl: cache[cacheKey].posterUrl,
      backdropHeroUrl: cache[cacheKey].posterUrl,
    }
  }

  if (entry.mediaType === 'tv') {
    try {
      const shows = await fetchJsonWithTimeout(
        `${TVMAZE_BASE_URL}/search/shows?q=${encodeURIComponent(entry.title)}`,
        5500
      )
      const hit = Array.isArray(shows)
        ? shows.find((s) => s.show?.image?.original || s.show?.image?.medium)?.show
        : null
      if (hit) {
        const posterUrl = hit.image?.original || hit.image?.medium
        const resolved = {
          uid: `tvmaze-tv-${hit.id}`,
          source: 'tvmaze',
          externalId: hit.id,
          posterUrl,
          fallbackPosterUrl: hit.image?.medium || posterUrl,
        }
        cache[cacheKey] = resolved
        savePosterCache(cache)
        return {
          ...entry,
          ...resolved,
          backdropCardUrl: posterUrl,
          backdropHeroUrl: posterUrl,
        }
      }
    } catch {
      // Fall through to IMDb public suggestion lookup
    }
  }

  const slug = entry.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  const firstChar = slug[0]
  if (!firstChar || !/[a-z0-9]/.test(firstChar)) return null

  try {
    const data = await fetchJsonWithTimeout(
      `/api/imdb/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`,
      5500
    )
    const list = Array.isArray(data?.d) ? data.d : []
    const year = String(entry.releaseYear || '').trim()
    const hit =
      list.find((x) => x.i?.imageUrl && year && String(x.y) === year) ||
      list.find((x) => x.i?.imageUrl && ['movie', 'tvSeries', 'tvMiniSeries'].includes(x.qid)) ||
      list.find((x) => x.i?.imageUrl)

    if (!hit?.i?.imageUrl) return null
    const rawImg = hit.i.imageUrl
    const sizedImg = rawImg.includes('._V1_.jpg')
      ? rawImg.replace('._V1_.jpg', '._V1_UX500_.jpg')
      : rawImg

    const resolved = {
      uid: `imdb-${entry.mediaType}-${hit.id}`,
      source: 'imdb-public',
      externalId: hit.id,
      posterUrl: sizedImg,
      fallbackPosterUrl: rawImg,
    }
    cache[cacheKey] = resolved
    savePosterCache(cache)

    return {
      ...entry,
      ...resolved,
      backdropCardUrl: rawImg,
      backdropHeroUrl: rawImg,
    }
  } catch {
    return null
  }
}

async function fetchRelatedRecommendations(item, settings, section, preferredLanguages) {
  const { tmdbApiKey, rawgApiKey } = resolveApiKeys(settings)

  if (section === 'games') {
    if (rawgApiKey && item.source === 'rawg' && item.genres?.length > 0) {
      const slug = item.genres[0].toLowerCase().replace(/[^a-z0-9]+/g, '-')
      try {
        const data = await fetchJsonWithTimeout(
          `${RAWG_BASE_URL}/games?key=${encodeURIComponent(rawgApiKey)}&genres=${encodeURIComponent(slug)}&platforms=4,187,18,1,186&page_size=12`
        )
        return (data.results || [])
          .filter((g) => g.background_image && g.id !== item.externalId)
          .map((g) => ({ ...mapRawgGame(g), _fromRelated: true }))
      } catch {
        // Fall through to curated similarity
      }
    }

    const itemGenres = new Set((item.genres || []).map((g) => g.toLowerCase()))
    const curatedMatches = CURATED_GAMES_CATALOG.filter(
      (g) =>
        normalizeTitleKey(g.title) !== normalizeTitleKey(item.title) &&
        g.genres.some((genre) => itemGenres.has(genre.toLowerCase()))
    )
      .slice(0, 8)
      .map((g) => ({
        ...mapSteamGame(g.steamAppId, g.title, g),
        _fromRelated: true,
      }))
    return curatedMatches
  }

  // Cinema Anime recommendations via AniList
  if (item.source === 'anilist' && item.externalId) {
    const query = `
      query ($id: Int) {
        Media(id: $id, type: ANIME) {
          recommendations(sort: RATING_DESC, perPage: 10) {
            nodes {
              mediaRecommendation {
                id
                format
                countryOfOrigin
                seasonYear
                genres
                averageScore
                popularity
                description(asHtml: false)
                title { romaji english }
                coverImage { extraLarge large }
                bannerImage
              }
            }
          }
        }
      }
    `
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 8000)
      const response = await fetch(ANILIST_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables: { id: Number(item.externalId) } }),
        signal: controller.signal,
      })
      clearTimeout(timer)
      if (response.ok) {
        const json = await response.json()
        const nodes = json?.data?.Media?.recommendations?.nodes || []
        return nodes
          .map((n) => n?.mediaRecommendation)
          .filter(Boolean)
          .map((m) => ({ ...mapAniListItem(m), _fromRelated: true }))
          .filter((x) => Boolean(x.posterUrl))
      }
    } catch {
      return []
    }
  }

  // Keyed TMDB recommendations + genre discover
  if (tmdbApiKey && item.source === 'tmdb' && item.externalId) {
    const endpoint = item.mediaType === 'tv' ? 'tv' : 'movie'
    try {
      const recUrl = `${TMDB_BASE_URL}/${endpoint}/${encodeURIComponent(
        item.externalId
      )}/recommendations?api_key=${encodeURIComponent(tmdbApiKey)}&language=en-US&page=1`
      const recData = await fetchJsonWithTimeout(recUrl, 7000)
      const recs = (recData.results || [])
        .map((r) => ({ ...mapTmdbItem(r, endpoint), _fromRelated: true }))
        .filter(
          (candidate) =>
            candidate.posterUrl &&
            !isTmdbEntryAnime(candidate) &&
            (preferredLanguages.length === 0 ||
              preferredLanguages.includes(candidate.originalLanguage))
        )

      if (recs.length >= 4) return recs.slice(0, 10)

      // Supplement with same-language, same-genre TMDB discover
      const genreId = TMDB_NAME_TO_GENRE_ID[item.genres?.[0]]
      if (genreId && item.originalLanguage) {
        const discUrl = `${TMDB_BASE_URL}/discover/${endpoint}?api_key=${encodeURIComponent(
          tmdbApiKey
        )}&with_original_language=${encodeURIComponent(item.originalLanguage)}&with_genres=${genreId}&sort_by=popularity.desc&page=1`
        const discData = await fetchJsonWithTimeout(discUrl, 7000)
        const discItems = (discData.results || [])
          .map((r) => ({ ...mapTmdbItem(r, endpoint), _fromRelated: true }))
          .filter((c) => c.posterUrl && !isTmdbEntryAnime(c))
        return [...recs, ...discItems].slice(0, 10)
      }
      return recs
    } catch {
      return []
    }
  }

  // Zero-key cinema similarity matching from curated catalog
  const itemGenres = new Set((item.genres || []).map((g) => g.toLowerCase()))
  const matchingCurated = CURATED_CINEMA_CATALOG.filter((entry) => {
    if (normalizeTitleKey(entry.title) === normalizeTitleKey(item.title)) return false
    if (preferredLanguages.length > 0 && !preferredLanguages.includes(entry.originalLanguage)) {
      return false
    }
    const sameLang = entry.originalLanguage === item.originalLanguage
    const sharedGenre = entry.genres.some((g) => itemGenres.has(g.toLowerCase()))
    return sameLang && sharedGenre
  }).slice(0, 6)

  const resolved = await Promise.all(matchingCurated.map(resolveZeroKeyCinemaPoster))
  return resolved.filter(Boolean).map((x) => ({ ...x, _fromRelated: true }))
}

export async function recordBackfillInteraction({
  session,
  item,
  action,
  settings,
  section,
  preferredLanguages = [],
}) {
  const delta = TASTE_DELTAS[action] ?? 0
  session.tappedCount += 1
  markSessionActed(session, item)

  const genreScale = action === 'timepass' ? 0.5 : 1
  for (const genre of item.genres || []) {
    bumpMapWeight(session.genreWeights, genre.toLowerCase(), delta * genreScale)
  }

  const decade = getDecadeBucket(item.releaseYear)
  if (decade) {
    bumpMapWeight(session.decadeWeights, decade, delta * genreScale)
  }

  if (item.mediaType) {
    bumpMapWeight(session.mediaTypeWeights, item.mediaType, delta * 0.6)
  }

  if (item.originalLanguage) {
    bumpMapWeight(session.languageWeights, item.originalLanguage, delta)
  }

  if (item.source) {
    bumpMapWeight(session.sourceWeights, item.source, delta * 0.4)
  }

  if (action === 'dismiss') {
    dismissBackfillTitle(item)
  }

  if (action === 'perfect' || action === 'go_for_it') {
    fetchRelatedRecommendations(item, settings, section, preferredLanguages)
      .then((relatedItems) => {
        if (Array.isArray(relatedItems) && relatedItems.length > 0) {
          session.relatedQueue.push(...relatedItems)
        }
      })
      .catch(() => {})
  }
}

export async function fetchBackfillBatch({
  section,
  filter,
  settings,
  preferredLanguages = [],
  exclusionIndex,
  session,
  batchSize = 18,
}) {
  const { tmdbApiKey, rawgApiKey } = resolveApiKeys(settings)
  const cursorKey = `${section}:${filter}:${preferredLanguages.join(',')}`
  const currentPage = (session.cursors[cursorKey] || 0) + 1
  session.cursors[cursorKey] = currentPage

  let pool = []

  // Pull pending adaptive related items first (they are only added on "Load More" / new batches so visible cards never jump)
  if (session.relatedQueue.length > 0) {
    const validRelated = session.relatedQueue.filter((item) => {
      if (section === 'games') return item.mediaType === 'game' && matchesGamesFilter(item, filter)
      return item.mediaType !== 'game' && matchesCinemaFilter(item, filter, preferredLanguages)
    })
    session.relatedQueue = session.relatedQueue.filter((item) => !validRelated.includes(item))
    pool.push(...validRelated)
  }

  if (section === 'games') {
    if (rawgApiKey) {
      try {
        const cfg = RAWG_FILTER_PARAMS[filter] || RAWG_FILTER_PARAMS['For You']
        const params = new URLSearchParams({
          key: rawgApiKey,
          platforms: '4,187,18,1,186',
          page_size: '24',
          page: String(currentPage),
          ordering: cfg.ordering,
        })
        if (cfg.genres) params.set('genres', cfg.genres)
        if (cfg.tags) params.set('tags', cfg.tags)

        const data = await fetchJsonWithTimeout(`${RAWG_BASE_URL}/games?${params.toString()}`, 8000)
        const rawgItems = (data.results || [])
          .filter((g) => g.background_image)
          .map(mapRawgGame)
        pool.push(...rawgItems)
      } catch {
        // Fall through to curated + Steam pipeline
      }
    }

    // Curated Steam-backed iconic games (sorted by live taste profile)
    if (currentPage <= 3) {
      const curatedGames = CURATED_GAMES_CATALOG.map((g) =>
        mapSteamGame(g.steamAppId, g.title, g)
      )
        .filter((g) => matchesGamesFilter(g, filter))
        .sort(
          (a, b) =>
            scoreCandidateWithProfile(b, session, preferredLanguages) -
            scoreCandidateWithProfile(a, session, preferredLanguages)
        )
      pool.push(...curatedGames)
    }

    // Live Steam search for deeper infinite scrolling
    if (pool.length < batchSize + 6 || currentPage > 1) {
      const queries = STEAM_FILTER_QUERIES[filter] || STEAM_FILTER_QUERIES['For You']
      const term = queries[(currentPage - 1) % queries.length]
      try {
        const steamData = await fetchJsonWithTimeout(
          `/api/steam/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US`,
          6000
        )
        const steamItems = (steamData?.items || [])
          .slice(0, 18)
          .map((entry) =>
            mapSteamGame(entry.id, entry.name || 'Untitled', {
              genres: filter === 'For You' || filter === 'All-Time Hits' ? ['Action'] : [filter],
              popularity: 68,
            })
          )
        pool.push(...steamItems)
      } catch {
        // Ignore Steam lookup failure
      }
    }
  } else if (filter === 'Anime') {
    const aniListItems = await fetchAniListBatch(currentPage)
    pool.push(...aniListItems)

    if (currentPage === 1 && pool.length < batchSize) {
      const curatedAnime = await Promise.all(
        CURATED_ANIME_CATALOG.map(resolveZeroKeyCinemaPoster)
      )
      pool.push(
        ...curatedAnime.filter(Boolean).map((item) => ({
          ...item,
          source: 'anilist',
          isAnime: true,
        }))
      )
    }
  } else {
    // Cinema discovery strictly scoped to preferredLanguages
    if (tmdbApiKey) {
      const tmdbItems = await fetchTmdbBalancedDiscover({
        apiKey: tmdbApiKey,
        filter,
        preferredLanguages,
        page: currentPage,
        session,
      })
      pool.push(...tmdbItems)
    }

    // Zero-key / supplemental curated catalog resolved via IMDb public suggestion & TVMaze
    if (!tmdbApiKey || pool.length < batchSize) {
      const matchingCurated = CURATED_CINEMA_CATALOG.filter(
        (entry) =>
          matchesCinemaFilter(entry, filter, preferredLanguages) &&
          !isItemExcluded(entry, exclusionIndex, session.seenKeys, session.actedKeys)
      )

      matchingCurated.sort(
        (a, b) =>
          scoreCandidateWithProfile(b, session, preferredLanguages) -
          scoreCandidateWithProfile(a, session, preferredLanguages)
      )

      // Balance curated items across preferred languages when multiple languages are chosen
      const balancedCurated = []
      if (preferredLanguages.length > 1 && !isIndustryCategory(filter)) {
        const byLang = new Map()
        for (const lang of preferredLanguages) byLang.set(lang, [])
        for (const item of matchingCurated) {
          if (byLang.has(item.originalLanguage)) byLang.get(item.originalLanguage).push(item)
        }
        const buckets = Array.from(byLang.values())
        const maxLen = Math.max(0, ...buckets.map((b) => b.length))
        for (let i = 0; i < maxLen; i += 1) {
          for (const bucket of buckets) {
            if (bucket[i]) balancedCurated.push(bucket[i])
          }
        }
      } else {
        balancedCurated.push(...matchingCurated)
      }

      const sliceToResolve = balancedCurated.slice(0, batchSize + 8)
      const resolvedCurated = await Promise.all(sliceToResolve.map(resolveZeroKeyCinemaPoster))
      pool.push(...resolvedCurated.filter(Boolean))

      // Also pull TVMaze live catalog for deeper scrolling / TV Shows filter
      if (pool.length < batchSize || filter === 'TV Shows') {
        const tvMazeItems = await fetchTvMazeBatch(currentPage - 1, preferredLanguages)
        pool.push(...tvMazeItems.filter((item) => matchesCinemaFilter(item, filter, preferredLanguages)))
      }
    }
  }

  // Deduplicate, enforce valid posterUrl, rank by adaptive profile, and take batchSize
  const uniqueBatch = []
  const localSeen = new Set()

  // Keep interleaved language balance intact while promoting adaptive related hits in the new batch
  const relatedPool = pool.filter((item) => item._fromRelated)
  const regularPool = pool.filter((item) => !item._fromRelated)
  relatedPool.sort(
    (a, b) =>
      scoreCandidateWithProfile(b, session, preferredLanguages) -
      scoreCandidateWithProfile(a, session, preferredLanguages)
  )
  const orderedPool = [...relatedPool, ...regularPool]

  for (const candidate of orderedPool) {
    if (!candidate.posterUrl) continue
    if (isItemExcluded(candidate, exclusionIndex, session.seenKeys, session.actedKeys)) continue
    const keys = getItemIdentityKeys(candidate)
    if (keys.some((k) => localSeen.has(k))) continue
    for (const k of keys) localSeen.add(k)
    uniqueBatch.push(candidate)
    if (uniqueBatch.length >= batchSize) break
  }

  for (const chosen of uniqueBatch) {
    markSessionSeen(session, chosen)
  }

  return {
    items: uniqueBatch,
    hasMore: uniqueBatch.length > 0 && (Boolean(tmdbApiKey) || section === 'games' || filter === 'Anime' || currentPage < 6),
  }
}
