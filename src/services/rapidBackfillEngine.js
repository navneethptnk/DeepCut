import {
  BACKFILL_GENRES,
  buildTmdbWithGenresParam,
  getBackfillGenreByFilterId,
  hasTmdbTvGenres,
  itemMatchesAnyCanonicalGenre,
  itemMatchesCanonicalGenre,
  normalizePreferredGenres,
} from '../utils/backfillGenres'
import {
  CINEMA_LANGUAGES,
  getIndustryForLanguage,
  isIndustryCategory,
  normalizeLanguageCode,
} from '../utils/languages'
import { upgradeArtworkUrl } from '../utils/mediaAspect'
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
const WIKIDATA_API_URL = 'https://www.wikidata.org/w/api.php'

const DISMISSED_STORAGE_KEY = 'deepcut.rapidbackfill.dismissed.v1'
const POSTER_CACHE_STORAGE_KEY = 'deepcut.rapidbackfill.posterCache.v2'

const LANGUAGE_TO_WIKIDATA_QID = {
  en: 'Q1860',
  hi: 'Q1568',
  te: 'Q8097',
  ta: 'Q5885',
  ml: 'Q36236',
  kn: 'Q33673',
  ko: 'Q9176',
  ja: 'Q5287',
  es: 'Q1321',
  fr: 'Q150',
}

const WIKIDATA_GENRE_QIDS = {
  Q130232: 'Drama',
  Q157443: 'Comedy',
  Q1146335: 'Comedy',
  Q853614: 'Comedy',
  Q2004225: 'Comedy',
  Q24925: 'Sci-Fi',
  Q471839: 'Sci-Fi',
  Q200092: 'Horror',
  Q959790: 'Crime',
  Q188473: 'Action',
  Q319221: 'Adventure',
  Q1054574: 'Romance',
  Q132311: 'Fantasy',
  Q2484376: 'Thriller',
  Q1200678: 'Mystery',
  Q202866: 'Animation',
  Q1361932: 'Family',
  Q93204: 'Documentary',
}

const CANONICAL_GENRE_TO_WIKIDATA_CLAUSES = {
  action: ['P136=Q188473'],
  comedy: ['P136=Q157443', 'P136=Q1146335'],
  horror: ['P136=Q200092'],
  romance: ['P136=Q1054574'],
  thriller: ['P136=Q2484376'],
  crime: ['P136=Q959790'],
  sci_fi: ['P136=Q24925', 'P136=Q471839'],
  drama: ['P136=Q130232'],
  mystery: ['P136=Q1200678'],
  fantasy: ['P136=Q132311', 'P136=Q319221'],
}

const GENRE_TO_WIKIDATA_STATEMENT = {
  Comedy: 'haswbstatement:P136=Q157443|P136=Q1146335',
  'Crime & Thriller': 'haswbstatement:P136=Q959790|P136=Q2484376|P136=Q1200678',
  'Sci-Fi': 'haswbstatement:P136=Q24925|P136=Q471839',
  Action: 'haswbstatement:P136=Q188473',
  Drama: 'haswbstatement:P136=Q130232',
  Thriller: 'haswbstatement:P136=Q2484376',
  Crime: 'haswbstatement:P136=Q959790',
  Mystery: 'haswbstatement:P136=Q1200678',
  Horror: 'haswbstatement:P136=Q200092',
  Romance: 'haswbstatement:P136=Q1054574',
  Adventure: 'haswbstatement:P136=Q319221',
  Fantasy: 'haswbstatement:P136=Q132311|P136=Q319221',
}

function buildWikidataGenreStatement(genreSlugs) {
  const normalized = normalizePreferredGenres(genreSlugs)
  if (normalized.length === 0) return ''
  const clauses = []
  const seen = new Set()
  for (const slug of normalized) {
    for (const clause of CANONICAL_GENRE_TO_WIKIDATA_CLAUSES[slug] || []) {
      if (!seen.has(clause)) {
        seen.add(clause)
        clauses.push(clause)
      }
    }
  }
  return clauses.length > 0 ? `haswbstatement:${clauses.join('|')}` : ''
}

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

const STEAM_SEARCH_STREAMS = {
  'For You': [
    { filter: 'topsellers', genres: ['Action', 'Adventure'] },
    { filter: '', genres: ['Action', 'Adventure'] },
  ],
  'All-Time Hits': [
    { filter: 'topsellers', genres: ['Action', 'Adventure'] },
    { filter: '', genres: ['Action', 'Adventure'] },
  ],
  'Open World': [
    { tags: '1695', filter: 'topsellers', genres: ['Open World'] },
    { tags: '1695', filter: '', genres: ['Open World'] },
  ],
  'RPG & Soulslike': [
    { tags: '29482', filter: 'topsellers', genres: ['Soulslike', 'RPG'] },
    { tags: '122', filter: 'topsellers', genres: ['RPG'] },
    { tags: '122', filter: '', genres: ['RPG'] },
    { tags: '29482', filter: '', genres: ['Soulslike', 'RPG'] },
  ],
  'Story-Driven': [
    { tags: '1742', filter: 'topsellers', genres: ['Story-Driven', 'Adventure'] },
    { tags: '1742', filter: '', genres: ['Story-Driven', 'Adventure'] },
  ],
  'Action & FPS': [
    { tags: '1663', filter: 'topsellers', genres: ['FPS', 'Action'] },
    { tags: '19', filter: 'topsellers', genres: ['Action'] },
    { tags: '1774', filter: '', genres: ['Shooter', 'Action'] },
    { tags: '19', filter: '', genres: ['Action'] },
  ],
  Indie: [
    { tags: '492', filter: 'topsellers', genres: ['Indie'] },
    { tags: '492', filter: '', genres: ['Indie'] },
  ],
}

const WIKIDATA_GAME_GENRE_QIDS = {
  Q744038: 'RPG',
  Q1422746: 'Action RPG',
  Q270948: 'Action',
  Q185029: 'FPS',
  Q867123: 'Open World',
  Q1547435: 'Survival Horror',
  Q319221: 'Adventure',
  Q828322: 'Platformer',
  Q1145760: 'Stealth',
  Q1289751: 'Strategy',
  Q860750: 'Racing',
  Q1165359: 'Fighting',
  Q4393107: 'Soulslike',
  Q1062003: 'Metroidvania',
  Q432100: 'Shooter',
}

const WIKIDATA_GAME_PLATFORM_QIDS = {
  Q1406: 'PC',
  Q16338: 'PC',
  Q63184502: 'PS5',
  Q5014725: 'PS4',
  Q98973368: 'Xbox Series X|S',
  Q106774595: 'Xbox Series X|S',
  Q106774636: 'Xbox Series X|S',
  Q13361286: 'Xbox One',
  Q19610114: 'Switch',
  Q131760979: 'Switch',
  Q48263: 'Xbox 360',
  Q10683: 'PS3',
}

const WIKIDATA_GAME_FILTER_STATEMENTS = {
  'For You': '',
  'All-Time Hits': '',
  'Open World': 'haswbstatement:P136=Q867123',
  'RPG & Soulslike': 'haswbstatement:P136=Q744038|P136=Q1422746|P136=Q4393107|P136=Q1529437',
  'Story-Driven': 'haswbstatement:P136=Q319221|P136=Q1547435|P136=Q744038',
  'Action & FPS': 'haswbstatement:P136=Q270948|P136=Q185029|P136=Q432100|P136=Q188473',
  Indie: 'haswbstatement:P136=Q2762504|P31=Q2762504',
}

const STEAM_FILTER_QUERIES = {
  'For You': [
    'action adventure',
    'rpg',
    'story rich',
    'open world',
    'fighting',
    'racing',
    'survival horror',
    'stealth',
    'strategy',
    'co-op',
    'shooter',
    'roguelike',
  ],
  'All-Time Hits': [
    'top rated',
    'classic',
    'masterpiece',
    'award',
    'remastered',
    'definitive',
    'collection',
    'director cut',
  ],
  'Open World': ['open world', 'sandbox', 'exploration', 'crafting', 'survival'],
  'RPG & Soulslike': ['souls', 'role playing', 'rpg', 'jrpg', 'dark fantasy', 'turn based'],
  'Story-Driven': ['narrative', 'story rich', 'detective', 'cinematic', 'mystery'],
  'Action & FPS': ['shooter', 'fps', 'action', 'tactical', 'fighting', 'racing', 'stealth'],
  Indie: ['indie', 'roguelike', 'metroidvania', 'pixel art', 'puzzle'],
}

const STEAM_BACKFILL_EXCLUDE_RE =
  /\b(demo|soundtrack|ost|artbook|season\s+pass|character\s+pass|dlc|expansion\s+pass|upgrade\s+pack|playtest|dedicated\s+server|benchmark|sdk|wallpaper|pack|bundle)\b/i

const TASTE_DELTAS = {
  perfect: 3,
  go_for_it: 2,
  timepass: 0.5,
  skip: -1,
  dismiss: -2,
}

let inMemoryPosterCache = null
const wikidataQueryCache = new Map()
const steamArtProbeCache = new Map()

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
    const trimmed = entries.length > 600 ? Object.fromEntries(entries.slice(-600)) : cache
    safeStorageSet(POSTER_CACHE_STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // Ignore quota errors
  }
}

function normalizeTitleKey(title) {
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
    if (
      source === 'tmdb' ||
      source === 'anilist' ||
      source === 'steam' ||
      source === 'rawg' ||
      source === 'imdb-public'
    ) {
      keys.push(`ext:${source}:${String(item.externalId)}`)
    }
  }
  if (item.imdbId) {
    keys.push(`imdb:${String(item.imdbId)}`)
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

function dismissBackfillTitle(item) {
  const current = new Set(readDismissedList())
  current.add(
    `item:${item.uid || `${item.mediaType}-${normalizeTitleKey(item.title)}-${item.releaseYear}`}`
  )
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

function markSessionSeen(session, item) {
  for (const key of getItemIdentityKeys(item)) {
    session.seenKeys.add(key)
  }
}

function markSessionActed(session, item) {
  for (const key of getItemIdentityKeys(item)) {
    session.actedKeys.add(key)
  }
}

export function resetSessionFilterFeed(session) {
  session.seenKeys.clear()
  session.cursors = {}
  session.langOffsets = {}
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
    recentLikes: [],
    tappedCount: 0,
    cursors: {},
    langOffsets: {},
  }
}

export function getBackfillFilters(section, preferredLanguages = [], preferredGenres = []) {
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
      return industry
        ? { id: industry, label: industry, kind: 'industry', languageCode: normalized }
        : null
    })
    .filter(Boolean)

  const preferredGenreSet = new Set(normalizePreferredGenres(preferredGenres))
  const orderedGenres =
    preferredGenreSet.size > 0
      ? [
          ...BACKFILL_GENRES.filter((g) => preferredGenreSet.has(g.id)),
          ...BACKFILL_GENRES.filter((g) => !preferredGenreSet.has(g.id)),
        ]
      : BACKFILL_GENRES

  const genreChips = orderedGenres.map((genre) => ({
    id: genre.label,
    label: genre.label,
    kind: 'genre',
    genreSlug: genre.id,
    preferred: preferredGenreSet.has(genre.id),
  }))

  return [
    { id: 'For You', label: 'For You', kind: 'vibe' },
    { id: 'All-Time Hits', label: 'All-Time Hits', kind: 'vibe' },
    ...industryChips,
    { id: 'Movies', label: 'Movies', kind: 'type' },
    { id: 'TV Shows', label: 'TV Shows', kind: 'type' },
    { id: 'Anime', label: 'Anime', kind: 'type' },
    { id: '2010s', label: '2010s', kind: 'era' },
    { id: '2000s', label: '2000s', kind: 'era' },
    { id: '90s & Classics', label: '90s & Classics', kind: 'era' },
    ...genreChips,
  ]
}

function resolveApiKeys(settings) {
  return {
    tmdbApiKey: (settings?.tmdbApiKey || import.meta.env.VITE_TMDB_API_KEY || '').trim(),
    rawgApiKey: (settings?.rawgApiKey || import.meta.env.VITE_RAWG_API_KEY || '').trim(),
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 8500, options = {}) {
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

function scoreCandidateWithProfile(item, session, preferredLanguages = []) {
  let score = (item.popularity || 50) * 0.15

  if (item._fromRelated) {
    score += 22
  }

  for (const genre of item.genres || []) {
    score += (session.genreWeights.get(genre.toLowerCase()) || 0) * 2.5
  }

  const decade = getDecadeBucket(item.releaseYear)
  if (decade) {
    score += (session.decadeWeights.get(decade) || 0) * 1.6
  }

  if (item.mediaType) {
    score += (session.mediaTypeWeights.get(item.mediaType) || 0) * 1.8
  }

  if (item.originalLanguage) {
    score += (session.languageWeights.get(item.originalLanguage) || 0) * 2.2
    const langIdx = preferredLanguages.indexOf(item.originalLanguage)
    if (langIdx >= 0) {
      score += Math.max(0, 3 - langIdx * 0.35)
    }
  }

  if (item.source) {
    score += (session.sourceWeights.get(item.source) || 0) * 0.4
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
  const tmdbGenreIds = Array.isArray(entry.genre_ids) ? entry.genre_ids : []
  const posterUrl = entry.poster_path ? `${TMDB_IMG_BASE}/w780${entry.poster_path}` : null
  const backdropCardUrl = entry.backdrop_path ? `${TMDB_IMG_BASE}/w1280${entry.backdrop_path}` : null
  const backdropHeroUrl = entry.backdrop_path ? `${TMDB_IMG_BASE}/original${entry.backdrop_path}` : null

  return {
    uid: `tmdb-${mediaType}-${entry.id}`,
    source: 'tmdb',
    externalId: entry.id,
    mediaType,
    originalLanguage: normalizeLanguageCode(entry.original_language),
    title: title || 'Untitled',
    releaseYear: rawDate ? rawDate.slice(0, 4) : '',
    genres,
    tmdbGenreIds,
    overview: entry.overview || '',
    posterUrl,
    fallbackPosterUrl: posterUrl,
    backdropCardUrl,
    backdropHeroUrl,
    tmdbRating:
      typeof entry.vote_average === 'number' && entry.vote_average > 0
        ? Number(entry.vote_average.toFixed(1))
        : null,
    popularity:
      typeof entry.popularity === 'number'
        ? Math.min(100, entry.popularity * 0.5 + (entry.vote_average || 6) * 5)
        : 70,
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
  const backdropUrl = entry.bannerImage || null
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
  const verticalArt1x = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`
  const landscapeArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`
  const headerFallback = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`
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
    fallbackPosterUrl: extra.thumbUrl || verticalArt1x || landscapeArt,
    backdropCardUrl: landscapeArt,
    backdropHeroUrl: heroArt || headerFallback,
    thumbFallback: extra.thumbUrl || null,
    popularity: extra.popularity || 80,
  }
}

function decodeBasicHtmlEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&reg;/g, '')
    .replace(/&trade;/g, '')
}

function parseSteamSearchHtml(html, defaultGenres) {
  const parsed = []
  if (!html || typeof html !== 'string') return parsed

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const anchors = doc.querySelectorAll('a[data-ds-appid]')
    for (const anchor of anchors) {
      const rawAppId = (anchor.getAttribute('data-ds-appid') || '').trim()
      if (!/^\d+$/.test(rawAppId)) continue
      const appId = Number(rawAppId)
      const cleanTitle = (anchor.querySelector('.title')?.textContent || '')
        .replace(/[™®©]/g, '')
        .trim()
      if (!cleanTitle || STEAM_BACKFILL_EXCLUDE_RE.test(cleanTitle)) continue
      const relText = anchor.querySelector('.search_released')?.textContent || ''
      const yearMatch = relText.match(/\b(19\d\d|20[0-3]\d)\b/)
      const thumbUrl = anchor.querySelector('img')?.getAttribute('src') || null
      parsed.push(
        mapSteamGame(appId, cleanTitle, {
          releaseYear: yearMatch ? yearMatch[1] : '',
          genres: defaultGenres,
          thumbUrl,
          popularity: 76,
        })
      )
    }
    return parsed
  }

  const rowRe =
    /<a\b[^>]*data-ds-appid="([^"]+)"[\s\S]*?<img[^>]*src="([^"]+)"[\s\S]*?<span class="title">([\s\S]*?)<\/span>[\s\S]*?search_released[^>]*>([\s\S]*?)<\/div>/gi
  let match
  while ((match = rowRe.exec(html)) !== null) {
    const rawAppId = match[1].trim()
    if (!/^\d+$/.test(rawAppId)) continue
    const appId = Number(rawAppId)
    const cleanTitle = decodeBasicHtmlEntities(match[3])
      .replace(/<[^>]+>/g, '')
      .replace(/[™®©]/g, '')
      .trim()
    if (!cleanTitle || STEAM_BACKFILL_EXCLUDE_RE.test(cleanTitle)) continue
    const yearMatch = match[4].match(/\b(19\d\d|20[0-3]\d)\b/)
    parsed.push(
      mapSteamGame(appId, cleanTitle, {
        releaseYear: yearMatch ? yearMatch[1] : '',
        genres: defaultGenres,
        thumbUrl: match[2] || null,
        popularity: 76,
      })
    )
  }
  return parsed
}

async function headCheckWithTimeout(url, timeoutMs = 1500) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { method: 'HEAD', signal: controller.signal })
    return res.status
  } finally {
    clearTimeout(timer)
  }
}

async function verifySteamArtBatch(items) {
  if (!Array.isArray(items) || items.length === 0) return []
  const checked = await Promise.all(
    items.map(async (item) => {
      const appId = String(item.externalId || '')
      if (!appId) return item
      let status = steamArtProbeCache.get(appId)
      if (!status) {
        try {
          const portraitStatus = await headCheckWithTimeout(item.posterUrl, 1500)
          if (portraitStatus >= 200 && portraitStatus < 400) {
            status = 'portrait'
          } else if (portraitStatus === 404 && item.backdropCardUrl) {
            const cardStatus = await headCheckWithTimeout(item.backdropCardUrl, 1500).catch(() => 0)
            if (cardStatus >= 200 && cardStatus < 400) {
              status = 'landscape'
            } else {
              const headerUrl = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`
              const headerStatus = await headCheckWithTimeout(headerUrl, 1500).catch(() => 0)
              status = headerStatus >= 200 && headerStatus < 400 ? 'header' : 'thumb_only'
            }
          } else {
            status = 'unknown'
          }
        } catch {
          status = 'unknown'
        }
        steamArtProbeCache.set(appId, status)
      }

      if (status === 'thumb_only') return null
      if (status === 'header') {
        const headerUrl = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`
        return {
          ...item,
          posterUrl: headerUrl,
          fallbackPosterUrl: item.thumbFallback || headerUrl,
          backdropCardUrl: headerUrl,
          backdropHeroUrl: headerUrl,
        }
      }
      if (status === 'landscape' && item.backdropCardUrl) {
        return {
          ...item,
          posterUrl: item.backdropCardUrl,
          fallbackPosterUrl: item.thumbFallback || item.backdropCardUrl,
        }
      }
      return item
    })
  )
  return checked.filter(Boolean)
}

async function fetchSteamStoreBatch(filter, session) {
  const streams = STEAM_SEARCH_STREAMS[filter] || STEAM_SEARCH_STREAMS['For You']
  const availableIndices = streams
    .map((_, idx) => idx)
    .filter((idx) => !session.cursors[`steamStreamDone:${filter}:${idx}`])

  if (availableIndices.length === 0) {
    return { items: [], hasMore: false, ok: true }
  }

  const topAvailable = availableIndices.filter((idx) => streams[idx].filter === 'topsellers')
  const poolIndices = topAvailable.length > 0 ? topAvailable : availableIndices
  const tick = session.cursors[`steamStreamTick:${filter}`] || 0
  session.cursors[`steamStreamTick:${filter}`] = tick + 1

  const streamIdx = poolIndices[tick % poolIndices.length]
  const stream = streams[streamIdx]
  const offsetKey = `steam:${filter}:s${streamIdx}`
  const start = session.langOffsets[offsetKey] || 0
  session.langOffsets[offsetKey] = start + 25

  const params = new URLSearchParams({
    start: String(start),
    count: '25',
    category1: '998',
    supportedlang: 'english',
    infinite: '1',
  })
  if (stream.tags) params.set('tags', stream.tags)
  if (stream.filter) params.set('filter', stream.filter)

  try {
    const data = await fetchJsonWithTimeout(
      `/api/steam-store/search/results/?${params.toString()}`,
      7500
    )
    const rawItems = parseSteamSearchHtml(data?.results_html || '', stream.genres)
    const verifiedItems = await verifySteamArtBatch(rawItems)

    const totalCount = Number(data?.total_count || 0)
    const streamHasMore = totalCount > 0 ? start + 25 < totalCount : rawItems.length >= 20
    if (!streamHasMore) {
      session.cursors[`steamStreamDone:${filter}:${streamIdx}`] = 1
    }

    const anyStreamLeft = streams.some(
      (_, idx) => !session.cursors[`steamStreamDone:${filter}:${idx}`]
    )
    return {
      items: verifiedItems,
      hasMore: anyStreamLeft,
      ok: true,
    }
  } catch {
    return { items: [], hasMore: false, ok: false }
  }
}

async function fetchWikidataGamesPage({ filter = 'For You', offset = 0 }) {
  const genreClause = WIKIDATA_GAME_FILTER_STATEMENTS[filter]
  if (genreClause === undefined && filter !== 'For You' && filter !== 'All-Time Hits') {
    return { items: [], totalHits: 0, hasMore: false, ok: true }
  }

  const srsearch = [
    'haswbstatement:P31=Q7889',
    'haswbstatement:P1733',
    'haswbstatement:P495',
    genreClause || '',
  ]
    .filter(Boolean)
    .join(' ')

  const cacheKey = `games::${srsearch}::${offset}`
  if (wikidataQueryCache.has(cacheKey)) {
    return wikidataQueryCache.get(cacheKey)
  }

  const searchUrl = `${WIKIDATA_API_URL}?action=query&list=search&srsearch=${encodeURIComponent(
    srsearch
  )}&srlimit=24&sroffset=${offset}&srsort=incoming_links_desc&format=json&origin=*`

  try {
    const searchData = await fetchJsonWithTimeout(searchUrl, 8500)
    const searchHits = Array.isArray(searchData?.query?.search) ? searchData.query.search : []
    const totalHits = Number(searchData?.query?.searchinfo?.totalhits || 0)
    const ids = searchHits.map((x) => x.title).filter(Boolean)
    if (ids.length === 0) {
      const emptyRes = { items: [], totalHits, hasMore: false, ok: true }
      wikidataQueryCache.set(cacheKey, emptyRes)
      return emptyRes
    }

    const entUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(
      ids.join('|')
    )}&props=labels|sitelinks|claims&languages=en|en-gb|en-us&sitefilter=enwiki&format=json&origin=*`
    const entData = await fetchJsonWithTimeout(entUrl, 8500)
    const entities = entData?.entities || {}

    const rawEntries = []
    for (let i = 0; i < ids.length; i += 1) {
      const qid = ids[i]
      const ent = entities[qid]
      if (!ent) continue
      const claims = ent.claims || {}
      const rawSteamId = String(claims.P1733?.[0]?.mainsnak?.datavalue?.value || '').trim()
      if (!/^\d+$/.test(rawSteamId)) continue

      const wikiTitle = ent.sitelinks?.enwiki?.title?.replace(/\s*\([^)]*\)$/, '').trim()
      const title = (
        ent.labels?.en?.value ||
        ent.labels?.['en-gb']?.value ||
        ent.labels?.['en-us']?.value ||
        wikiTitle ||
        ''
      )
        .replace(/[™®©]/g, '')
        .trim()
      if (!title || STEAM_BACKFILL_EXCLUDE_RE.test(title)) continue

      const pubTime = claims.P577?.[0]?.mainsnak?.datavalue?.value?.time || ''
      const yearMatch = pubTime.match(/\+?(\d{4})/)
      const releaseYear = yearMatch ? yearMatch[1] : ''

      const platforms = []
      for (const claim of claims.P400 || []) {
        const pQid = claim?.mainsnak?.datavalue?.value?.id
        const mapped = pQid ? WIKIDATA_GAME_PLATFORM_QIDS[pQid] : null
        if (mapped && !platforms.includes(mapped)) platforms.push(mapped)
      }
      if (!platforms.includes('PC')) platforms.unshift('PC')

      const genres = []
      for (const claim of claims.P136 || []) {
        const gQid = claim?.mainsnak?.datavalue?.value?.id
        const mapped = gQid ? WIKIDATA_GAME_GENRE_QIDS[gQid] : null
        if (mapped && !genres.includes(mapped)) genres.push(mapped)
        if (genres.length >= 4) break
      }

      rawEntries.push(
        mapSteamGame(Number(rawSteamId), title, {
          releaseYear,
          platforms,
          genres: genres.length > 0 ? genres : ['Action'],
          popularity: Math.max(55, 95 - offset * 0.08 - i * 0.6),
        })
      )
    }

    const verified = await verifySteamArtBatch(rawEntries)
    const result = {
      items: verified,
      totalHits,
      hasMore: offset + ids.length < totalHits,
      ok: true,
    }
    wikidataQueryCache.set(cacheKey, result)
    return result
  } catch {
    return { items: [], totalHits: 0, hasMore: false, ok: false }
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

function matchesCinemaFilter(item, filter, preferredLanguages = [], preferredGenres = []) {
  if (filter === 'Anime') {
    return Boolean(item.isAnime || item.source === 'anilist' || (item.genres || []).includes('Anime'))
  }

  if (preferredLanguages.length > 0 && !preferredLanguages.includes(item.originalLanguage)) {
    return false
  }
  if (item.isAnime || item.source === 'anilist' || isTmdbEntryAnime(item)) {
    return false
  }

  const selectedGenre = getBackfillGenreByFilterId(filter)
  if (selectedGenre) {
    return itemMatchesCanonicalGenre(item, selectedGenre.id)
  }

  const normalizedPreferredGenres = normalizePreferredGenres(preferredGenres)
  const shouldApplyPreferredGenres =
    normalizedPreferredGenres.length > 0 &&
    !(filter === 'TV Shows' && !hasTmdbTvGenres(normalizedPreferredGenres))

  if (shouldApplyPreferredGenres && !itemMatchesAnyCanonicalGenre(item, normalizedPreferredGenres)) {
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
  if (filter === 'Movies') return item.mediaType === 'movie'
  if (filter === 'TV Shows') return item.mediaType === 'tv'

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

function getCalibratedMinVotes(langCode, mediaType, activeGenreSlugs, isSingleGenreChip) {
  const langConfig = CINEMA_LANGUAGES[langCode] || { tmdbMinVotes: 250 }
  const baseVotes = langConfig.tmdbMinVotes

  if (mediaType === 'tv') {
    const scale = isSingleGenreChip ? 0.25 : 0.35
    return Math.max(15, Math.round(baseVotes * scale))
  }

  if (isSingleGenreChip) {
    return Math.max(15, Math.round(baseVotes * 0.45))
  }

  if (activeGenreSlugs.length > 0 && langCode !== 'en') {
    return Math.max(15, Math.round(baseVotes * 0.65))
  }

  return baseVotes
}

function buildTmdbDiscoverParams(filter, mediaType, langCode, page, preferredGenres = []) {
  const selectedGenre = getBackfillGenreByFilterId(filter)
  const normalizedPreferred = normalizePreferredGenres(preferredGenres)
  const activeGenreSlugs = selectedGenre
    ? [selectedGenre.id]
    : filter === 'TV Shows' && !hasTmdbTvGenres(normalizedPreferred)
      ? []
      : normalizedPreferred

  const minVotes = getCalibratedMinVotes(
    langCode,
    mediaType,
    activeGenreSlugs,
    Boolean(selectedGenre)
  )

  const params = new URLSearchParams({
    with_original_language: langCode,
    include_adult: 'false',
    language: 'en-US',
    page: String(page),
    'vote_count.gte': String(minVotes),
    sort_by: filter === 'All-Time Hits' ? 'vote_average.desc' : 'popularity.desc',
  })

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
  }

  const withGenresParam = buildTmdbWithGenresParam(activeGenreSlugs, mediaType)
  if (withGenresParam) {
    params.set('with_genres', withGenresParam)
  }

  return params.toString()
}

function getTargetLanguagesForFilter(filter, preferredLanguages) {
  if (isIndustryCategory(filter)) {
    const matched = Object.values(CINEMA_LANGUAGES).find((entry) => entry.industry === filter)
    if (matched) return [matched.code]
  }
  return preferredLanguages
}

function interleaveByLanguage(perLangBuckets, session) {
  const ordered = [...perLangBuckets].sort(
    (a, b) =>
      (session.languageWeights.get(b.langCode) || 0) -
      (session.languageWeights.get(a.langCode) || 0)
  )

  const interleaved = []
  const maxLen = Math.max(0, ...ordered.map((b) => b.items.length))
  for (let i = 0; i < maxLen; i += 1) {
    for (const bucket of ordered) {
      if (bucket.items[i]) interleaved.push(bucket.items[i])
    }
  }
  return interleaved
}

async function fetchTmdbBalancedDiscover({
  apiKey,
  filter,
  preferredLanguages,
  preferredGenres = [],
  page,
  session,
}) {
  const targetLanguages = getTargetLanguagesForFilter(filter, preferredLanguages)
  if (targetLanguages.length === 0) return { items: [], hasMore: false }

  const tvWeight = session.mediaTypeWeights.get('tv') || 0
  const movieWeight = session.mediaTypeWeights.get('movie') || 0
  const preferTvInMix = tvWeight > movieWeight

  const selectedGenre = getBackfillGenreByFilterId(filter)
  const normalizedPreferred = normalizePreferredGenres(preferredGenres)
  const activeGenreSlugs = selectedGenre
    ? [selectedGenre.id]
    : filter === 'TV Shows' && !hasTmdbTvGenres(normalizedPreferred)
      ? []
      : normalizedPreferred

  const includeMovies = filter !== 'TV Shows'
  const canQueryTvForGenres = hasTmdbTvGenres(activeGenreSlugs)
  const includeTv =
    filter !== 'Movies' &&
    canQueryTvForGenres &&
    (filter === 'TV Shows' ||
      filter === 'For You' ||
      filter === 'All-Time Hits' ||
      Boolean(selectedGenre) ||
      isIndustryCategory(filter) ||
      preferTvInMix)

  let anyMore = false
  const perLangBatches = await Promise.all(
    targetLanguages.map(async (langCode) => {
      const requests = []
      if (includeMovies && filter !== 'TV Shows') {
        requests.push(
          fetchJsonWithTimeout(
            `${TMDB_BASE_URL}/discover/movie?api_key=${encodeURIComponent(apiKey)}&${buildTmdbDiscoverParams(filter, 'movie', langCode, page, preferredGenres)}`
          )
            .then((d) => {
              if ((d.total_pages || 1) > page) anyMore = true
              return (d.results || []).map((r) => mapTmdbItem(r, 'movie'))
            })
            .catch(() => [])
        )
      }
      if (includeTv && filter !== 'Movies') {
        requests.push(
          fetchJsonWithTimeout(
            `${TMDB_BASE_URL}/discover/tv?api_key=${encodeURIComponent(apiKey)}&${buildTmdbDiscoverParams(filter, 'tv', langCode, page, preferredGenres)}`
          )
            .then((d) => {
              if ((d.total_pages || 1) > page) anyMore = true
              return (d.results || []).map((r) => mapTmdbItem(r, 'tv'))
            })
            .catch(() => [])
        )
      }
      const chunks = await Promise.all(requests)
      const combined = chunks
        .flat()
        .filter((item) =>
          item.posterUrl && matchesCinemaFilter(item, filter, preferredLanguages, preferredGenres)
        )
      combined.sort(
        (a, b) =>
          scoreCandidateWithProfile(b, session, preferredLanguages) -
          scoreCandidateWithProfile(a, session, preferredLanguages)
      )
      return { langCode, items: combined }
    })
  )

  return {
    items: interleaveByLanguage(perLangBatches, session),
    hasMore: anyMore,
  }
}

async function fetchAniListBatch(page = 1) {
  const graphqlQuery = `
    query ($page: Int) {
      Page(page: $page, perPage: 24) {
        pageInfo {
          hasNextPage
        }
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
    if (!response.ok) return { items: [], hasMore: false }
    const payload = await response.json()
    const pageData = payload?.data?.Page
    const items = Array.isArray(pageData?.media) ? pageData.media : []
    return {
      items: items.map(mapAniListItem).filter((item) => Boolean(item.posterUrl)),
      hasMore: Boolean(pageData?.pageInfo?.hasNextPage),
    }
  } catch {
    return { items: [], hasMore: false }
  } finally {
    clearTimeout(timer)
  }
}

async function fetchTvMazeBatch(page = 0, preferredLanguages = []) {
  try {
    const data = await fetchJsonWithTimeout(`${TVMAZE_BASE_URL}/shows?page=${page}`, 8000)
    if (!Array.isArray(data)) return { items: [], hasMore: false }
    const filtered = data
      .filter((show) => {
        if (!show.image?.original && !show.image?.medium) return false
        const lang = normalizeLanguageCode(show.language)
        return preferredLanguages.length === 0 || preferredLanguages.includes(lang)
      })
      .sort((a, b) => (b.weight || 0) - (a.weight || 0))
      .slice(0, 50)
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
        backdropCardUrl: null,
        backdropHeroUrl: null,
        tmdbRating:
          typeof show.rating?.average === 'number' ? Number(show.rating.average.toFixed(1)) : null,
        popularity: show.weight ? Math.min(100, show.weight) : 70,
        isAnime: false,
      }))
    return { items: filtered, hasMore: data.length >= 200 }
  } catch {
    return { items: [], hasMore: false }
  }
}

async function resolveImdbImageHit(title, imdbId, year) {
  const cleanTitle = String(title || '').trim()
  const targetNorm = normalizeTitleKey(cleanTitle)
  const candidatesToTry = []
  if (!imdbId && year) {
    candidatesToTry.push(`${cleanTitle} ${year}`)
  }
  candidatesToTry.push(cleanTitle)
  const withoutColon = cleanTitle.split(':')[0].trim()
  if (withoutColon && withoutColon.length >= 4 && withoutColon !== cleanTitle) {
    candidatesToTry.push(withoutColon)
  }

  for (const queryTerm of candidatesToTry) {
    const slug = queryTerm
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
    const firstChar = slug[0]
    if (!firstChar || !/[a-z0-9]/.test(firstChar)) continue

    try {
      const data = await fetchJsonWithTimeout(
        `/api/imdb/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`,
        5000
      )
      const list = Array.isArray(data?.d) ? data.d : []
      const hit =
        (imdbId ? list.find((x) => x.id === imdbId && x.i?.imageUrl) : null) ||
        (year
          ? list.find(
              (x) =>
                x.i?.imageUrl &&
                normalizeTitleKey(x.l) === targetNorm &&
                Math.abs(Number(x.y || 0) - Number(year)) <= 1
            )
          : null) ||
        list.find(
          (x) =>
            x.i?.imageUrl &&
            ['movie', 'tvSeries', 'tvMiniSeries', 'tvMovie'].includes(x.qid) &&
            normalizeTitleKey(x.l) === targetNorm
        ) ||
        (year
          ? list.find(
              (x) =>
                x.i?.imageUrl &&
                ['movie', 'tvSeries', 'tvMiniSeries'].includes(x.qid) &&
                String(x.y) === String(year) &&
                normalizeTitleKey(x.l).startsWith(targetNorm)
            )
          : null)

      if (hit?.i?.imageUrl) {
        return hit
      }
    } catch {
      // Try next title variant
    }
  }
  return null
}

async function resolveZeroKeyCinemaPoster(entry) {
  const cache = loadPosterCache()
  const cacheKey = entry.imdbId
    ? `imdb:${entry.imdbId}`
    : `${entry.mediaType}:${normalizeTitleKey(entry.title)}:${entry.releaseYear}`

  if (cache[cacheKey]?.posterUrl) {
    return {
      ...entry,
      uid: cache[cacheKey].uid || entry.uid || `curated-${entry.mediaType}-${normalizeTitleKey(entry.title)}`,
      source: cache[cacheKey].source || entry.source || 'imdb-public',
      externalId: cache[cacheKey].externalId || entry.imdbId || entry.title,
      posterUrl: upgradeArtworkUrl(cache[cacheKey].posterUrl, 'poster'),
      fallbackPosterUrl: cache[cacheKey].fallbackPosterUrl || cache[cacheKey].posterUrl,
      backdropCardUrl: cache[cacheKey].backdropCardUrl || null,
      backdropHeroUrl: cache[cacheKey].backdropHeroUrl || null,
    }
  }

  // For English TV shows without pre-resolved IMDb hit, check TVMaze first (no 404 lookup spam on regional serials)
  if (entry.mediaType === 'tv' && !entry.imdbId) {
    try {
      const shows = await fetchJsonWithTimeout(
        `${TVMAZE_BASE_URL}/search/shows?q=${encodeURIComponent(entry.title)}`,
        5000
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
          backdropCardUrl: null,
          backdropHeroUrl: null,
        }
        cache[cacheKey] = resolved
        savePosterCache(cache)
        return { ...entry, ...resolved }
      }
    } catch {
      // Fall through to IMDb public suggestion lookup
    }
  }

  const hit = await resolveImdbImageHit(entry.title, entry.imdbId, entry.releaseYear)
  if (!hit?.i?.imageUrl) return null

  const rawImg = hit.i.imageUrl
  const w = Number(hit.i.width || 0)
  const h = Number(hit.i.height || 0)
  const isLandscape = w > 0 && h > 0 && w > h * 1.15
  const sizedPoster = upgradeArtworkUrl(rawImg, 'poster')
  const imdbId = /^tt\d+$/i.test(String(hit.id || '')) ? hit.id : ''
  const cardImg = isLandscape
    ? upgradeArtworkUrl(rawImg, 'card')
    : imdbId
      ? `https://images.metahub.space/background/medium/${imdbId}/img`
      : null
  const heroImg = isLandscape
    ? upgradeArtworkUrl(rawImg, 'hero')
    : imdbId
      ? `https://images.metahub.space/background/large/${imdbId}/img`
      : null

  const resolved = {
    uid: `imdb-${entry.mediaType}-${hit.id}`,
    source: 'imdb-public',
    externalId: hit.id,
    posterUrl: sizedPoster,
    fallbackPosterUrl: rawImg,
    backdropCardUrl: cardImg,
    backdropHeroUrl: heroImg,
  }
  cache[cacheKey] = resolved
  savePosterCache(cache)

  return {
    ...entry,
    ...resolved,
  }
}

async function fetchWikidataPage({
  langCode,
  mediaKind = 'movie',
  genreFilter = '',
  genreSlugs = [],
  offset = 0,
}) {
  const langQid = LANGUAGE_TO_WIKIDATA_QID[langCode]
  if (!langQid) return { items: [], totalHits: 0, hasMore: false }

  const typeClause =
    mediaKind === 'tv'
      ? 'haswbstatement:P31=Q5398426|P31=Q1259759'
      : 'haswbstatement:P31=Q11424'
  const genreClause =
    buildWikidataGenreStatement(genreSlugs) || GENRE_TO_WIKIDATA_STATEMENT[genreFilter] || ''
  const srsearch = [typeClause, `haswbstatement:P364=${langQid}`, 'haswbstatement:P345', genreClause]
    .filter(Boolean)
    .join(' ')

  const cacheKey = `${srsearch}::${offset}`
  if (wikidataQueryCache.has(cacheKey)) {
    return wikidataQueryCache.get(cacheKey)
  }

  const searchUrl = `${WIKIDATA_API_URL}?action=query&list=search&srsearch=${encodeURIComponent(
    srsearch
  )}&srlimit=24&sroffset=${offset}&srsort=incoming_links_desc&format=json&origin=*`

  try {
    const searchData = await fetchJsonWithTimeout(searchUrl, 8500)
    const searchHits = Array.isArray(searchData?.query?.search) ? searchData.query.search : []
    const totalHits = Number(searchData?.query?.searchinfo?.totalhits || 0)
    const ids = searchHits.map((x) => x.title).filter(Boolean)
    if (ids.length === 0) {
      const emptyRes = { items: [], totalHits, hasMore: false, ok: true }
      wikidataQueryCache.set(cacheKey, emptyRes)
      return emptyRes
    }

    const entUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(
      ids.join('|')
    )}&props=labels|claims|sitelinks&format=json&origin=*`
    const entData = await fetchJsonWithTimeout(entUrl, 8500)
    const entities = entData?.entities || {}

    const rawEntries = []
    for (let i = 0; i < ids.length; i += 1) {
      const qid = ids[i]
      const ent = entities[qid]
      if (!ent) continue
      const claims = ent.claims || {}
      const imdbId = claims.P345?.[0]?.mainsnak?.datavalue?.value || ''
      if (!imdbId || !/^tt\d+$/.test(imdbId)) continue

      const wikiTitle = ent.sitelinks?.enwiki?.title?.replace(/\s*\([^)]*\)$/, '').trim()
      const origTitle = claims.P1476?.[0]?.mainsnak?.datavalue?.value?.text
      const title =
        ent.labels?.en?.value ||
        ent.labels?.['en-gb']?.value ||
        ent.labels?.['en-us']?.value ||
        wikiTitle ||
        origTitle ||
        ''
      if (!title) continue

      const pubTime = claims.P577?.[0]?.mainsnak?.datavalue?.value?.time || ''
      const yearMatch = pubTime.match(/\+?(\d{4})/)
      const releaseYear = yearMatch ? yearMatch[1] : ''

      const genres = []
      for (const claim of claims.P136 || []) {
        const gQid = claim?.mainsnak?.datavalue?.value?.id
        const mapped = gQid ? WIKIDATA_GENRE_QIDS[gQid] : null
        if (mapped && !genres.includes(mapped)) genres.push(mapped)
        if (genres.length >= 4) break
      }

      // Skip pure documentaries on mainstream Cinema feeds unless user explicitly wants them
      if (genres.includes('Documentary') && genres.length === 1) continue

      const isAnime = langCode === 'ja' && genres.includes('Animation')
      rawEntries.push({
        uid: `imdb-${mediaKind}-${imdbId}`,
        source: 'imdb-public',
        externalId: imdbId,
        imdbId,
        wikidataId: qid,
        mediaType: mediaKind,
        originalLanguage: langCode,
        title,
        releaseYear,
        genres: genres.length > 0 ? genres : mediaKind === 'tv' ? ['Drama'] : ['Drama'],
        popularity: Math.max(45, 92 - offset * 0.1 - i * 0.8),
        isAnime,
      })
    }

    const result = {
      items: rawEntries,
      totalHits,
      hasMore: offset + ids.length < totalHits,
    }
    wikidataQueryCache.set(cacheKey, result)
    return result
  } catch {
    return { items: [], totalHits: 0, hasMore: false }
  }
}

async function fetchWikidataZeroKeyBalanced({
  filter,
  preferredLanguages,
  preferredGenres = [],
  session,
  exclusionIndex,
  targetCount = 24,
}) {
  const targetLanguages = getTargetLanguagesForFilter(filter, preferredLanguages)
  if (targetLanguages.length === 0) return { items: [], hasMore: false }

  const tvWeight = session.mediaTypeWeights.get('tv') || 0
  const movieWeight = session.mediaTypeWeights.get('movie') || 0
  const preferTvInMix = tvWeight > movieWeight + 1

  const selectedGenre = getBackfillGenreByFilterId(filter)
  const normalizedPreferred = normalizePreferredGenres(preferredGenres)
  const activeGenreSlugs = selectedGenre
    ? [selectedGenre.id]
    : filter === 'TV Shows' && !hasTmdbTvGenres(normalizedPreferred)
      ? []
      : normalizedPreferred
  const allowTv = filter === 'TV Shows' || hasTmdbTvGenres(activeGenreSlugs)

  // Pick top liked genre to softly weave adaptive suggestions on 'For You' when All Genres is active
  let topAdaptiveGenre = ''
  if (filter === 'For You' && activeGenreSlugs.length === 0 && session.genreWeights.size > 0) {
    const sortedGenres = Array.from(session.genreWeights.entries())
      .filter(([, w]) => w > 1.5)
      .sort((a, b) => b[1] - a[1])
    const topName = sortedGenres[0]?.[0] || ''
    const matchedKey = Object.keys(GENRE_TO_WIKIDATA_STATEMENT).find(
      (k) => k.toLowerCase() === topName
    )
    if (matchedKey) topAdaptiveGenre = matchedKey
  }

  let anyMore = false
  const perLangResolved = await Promise.all(
    targetLanguages.map(async (langCode) => {
      const wantTv =
        allowTv &&
        (filter === 'TV Shows' ||
          ((filter === 'For You' || isIndustryCategory(filter)) &&
            !session.cursors[`wd:${langCode}:tvExhausted`] &&
            ((session.cursors[`${langCode}:mixTick`] || 0) % (preferTvInMix ? 2 : 3) === 1)))

      const mediaKind = filter === 'Movies' ? 'movie' : wantTv ? 'tv' : 'movie'
      session.cursors[`${langCode}:mixTick`] = (session.cursors[`${langCode}:mixTick`] || 0) + 1

      const genreKey =
        activeGenreSlugs.length === 0 &&
        topAdaptiveGenre &&
        (session.cursors[`${langCode}:mixTick`] || 0) % 2 === 0
          ? topAdaptiveGenre
          : ''

      const genreOffsetTag =
        activeGenreSlugs.length > 0 ? activeGenreSlugs.join(',') : genreKey || 'all'
      const offsetKey = `wd:${langCode}:${mediaKind}:${genreOffsetTag}`
      const offset = session.langOffsets[offsetKey] || 0
      session.langOffsets[offsetKey] = offset + 24

      let pageRes = await fetchWikidataPage({
        langCode,
        mediaKind,
        genreFilter: genreKey,
        genreSlugs: activeGenreSlugs,
        offset,
      })

      if (mediaKind === 'tv' && !pageRes.hasMore) {
        session.cursors[`wd:${langCode}:tvExhausted`] = 1
      }
      if (pageRes.hasMore) anyMore = true

      // Keep industry/mixed feeds endless using movies whenever TV series list finishes or is sparse
      if (
        mediaKind === 'tv' &&
        (!pageRes.hasMore || pageRes.items.length < 8) &&
        filter !== 'TV Shows'
      ) {
        const fallbackOffsetKey = `wd:${langCode}:movie:${genreOffsetTag}`
        const fallbackOffset = session.langOffsets[fallbackOffsetKey] || 0
        session.langOffsets[fallbackOffsetKey] = fallbackOffset + 24
        const movieRes = await fetchWikidataPage({
          langCode,
          mediaKind: 'movie',
          genreFilter: genreKey,
          genreSlugs: activeGenreSlugs,
          offset: fallbackOffset,
        })
        if (movieRes.hasMore) anyMore = true
        pageRes = {
          items: [...pageRes.items, ...movieRes.items],
          totalHits: movieRes.totalHits,
          hasMore: pageRes.hasMore || movieRes.hasMore,
        }
      }

      // Filter candidates BEFORE resolving posters so we don't waste poster lookups on already-archived titles
      const candidates = pageRes.items.filter(
        (entry) =>
          matchesCinemaFilter(entry, filter, preferredLanguages, preferredGenres) &&
          !isItemExcluded(entry, exclusionIndex, session.seenKeys, session.actedKeys)
      )

      const maxToResolve = Math.max(8, Math.ceil(targetCount / targetLanguages.length) + 6)
      const resolved = await Promise.all(
        candidates.slice(0, maxToResolve).map(resolveZeroKeyCinemaPoster)
      )
      const valid = resolved.filter(Boolean)
      valid.sort(
        (a, b) =>
          scoreCandidateWithProfile(b, session, preferredLanguages) -
          scoreCandidateWithProfile(a, session, preferredLanguages)
      )
      return { langCode, items: valid }
    })
  )

  return {
    items: interleaveByLanguage(perLangResolved, session),
    hasMore: anyMore,
  }
}

async function fetchRelatedRecommendations(
  item,
  settings,
  section,
  preferredLanguages,
  preferredGenres = []
) {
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
      .slice(0, 6)
      .map((g) => ({
        ...mapSteamGame(g.steamAppId, g.title, g),
        _fromRelated: true,
      }))

    if (curatedMatches.length >= 6) return curatedMatches

    const genreTagMap = [
      ['soulslike', '29482'],
      ['open world', '1695'],
      ['rpg', '122'],
      ['role', '122'],
      ['story', '1742'],
      ['narrative', '1742'],
      ['fps', '1663'],
      ['shooter', '1774'],
      ['indie', '492'],
      ['horror', '1667'],
      ['stealth', '1687'],
      ['strategy', '9'],
      ['fighting', '1743'],
      ['racing', '699'],
      ['action', '19'],
    ]
    const matchedTag =
      genreTagMap.find(([needle]) =>
        Array.from(itemGenres).some((g) => g.includes(needle))
      )?.[1] || '19'

    try {
      const start = Math.floor(Math.random() * 4) * 25
      const steamData = await fetchJsonWithTimeout(
        `/api/steam-store/search/results/?start=${start}&count=25&category1=998&supportedlang=english&tags=${matchedTag}&filter=topsellers&infinite=1`,
        6500
      )
      const parsed = parseSteamSearchHtml(
        steamData?.results_html || '',
        item.genres?.length ? item.genres.slice(0, 3) : ['Action']
      ).filter((g) => normalizeTitleKey(g.title) !== normalizeTitleKey(item.title))
      const verified = await verifySteamArtBatch(parsed.slice(0, 10))
      return [...curatedMatches, ...verified.map((g) => ({ ...g, _fromRelated: true }))].slice(
        0,
        10
      )
    } catch {
      return curatedMatches
    }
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

  // Keyed TMDB recommendations + genre discover (movies & TV shows)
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
              preferredLanguages.includes(candidate.originalLanguage)) &&
            itemMatchesAnyCanonicalGenre(candidate, preferredGenres)
        )

      if (recs.length >= 4) return recs.slice(0, 10)

      const itemFirstGenre = getBackfillGenreByFilterId(item.genres?.[0])
      const fallbackGenreParam = buildTmdbWithGenresParam(
        preferredGenres.length > 0
          ? preferredGenres
          : itemFirstGenre
            ? [itemFirstGenre.id]
            : [],
        endpoint
      )
      const genreId =
        fallbackGenreParam || (TMDB_NAME_TO_GENRE_ID[item.genres?.[0]] ? String(TMDB_NAME_TO_GENRE_ID[item.genres?.[0]]) : '')
      if (genreId && item.originalLanguage) {
        const discUrl = `${TMDB_BASE_URL}/discover/${endpoint}?api_key=${encodeURIComponent(
          tmdbApiKey
        )}&with_original_language=${encodeURIComponent(item.originalLanguage)}&with_genres=${encodeURIComponent(genreId)}&sort_by=popularity.desc&page=1`
        const discData = await fetchJsonWithTimeout(discUrl, 7000)
        const discItems = (discData.results || [])
          .map((r) => ({ ...mapTmdbItem(r, endpoint), _fromRelated: true }))
          .filter(
            (c) =>
              c.posterUrl &&
              !isTmdbEntryAnime(c) &&
              itemMatchesAnyCanonicalGenre(c, preferredGenres)
          )
        return [...recs, ...discItems].slice(0, 10)
      }
      return recs
    } catch {
      return []
    }
  }

  // Zero-key cinema & TV show adaptive related recommendations:
  // 1) Curated matches (same language + genre + favoring same mediaType)
  const itemGenres = new Set((item.genres || []).map((g) => g.toLowerCase()))
  const matchingCurated = CURATED_CINEMA_CATALOG.filter((entry) => {
    if (normalizeTitleKey(entry.title) === normalizeTitleKey(item.title)) return false
    if (preferredLanguages.length > 0 && !preferredLanguages.includes(entry.originalLanguage)) {
      return false
    }
    const sameLang = entry.originalLanguage === item.originalLanguage
    const sharedGenre = entry.genres.some((g) => itemGenres.has(g.toLowerCase()))
    const sameKind = entry.mediaType === item.mediaType
    return (
      sameLang &&
      (sharedGenre || sameKind) &&
      itemMatchesAnyCanonicalGenre(entry, preferredGenres)
    )
  })
    .sort((a, b) => Number(b.mediaType === item.mediaType) - Number(a.mediaType === item.mediaType))
    .slice(0, 4)

  const resolvedCurated = (await Promise.all(matchingCurated.map(resolveZeroKeyCinemaPoster))).filter(
    Boolean
  )

  // 2) Live Wikidata genre + language + mediaType recommendations so related queue never dries up
  const langCode = item.originalLanguage || preferredLanguages[0] || 'en'
  const matchedGenreKey =
    (item.genres || []).find((g) => Boolean(GENRE_TO_WIKIDATA_STATEMENT[g])) || ''
  const wdRes = await fetchWikidataPage({
    langCode,
    mediaKind: item.mediaType === 'tv' ? 'tv' : 'movie',
    genreFilter: preferredGenres.length > 0 ? '' : matchedGenreKey,
    genreSlugs: preferredGenres,
    offset: Math.floor(Math.random() * 2) * 24,
  })
  const wdCandidates = wdRes.items
    .filter(
      (c) =>
        normalizeTitleKey(c.title) !== normalizeTitleKey(item.title) &&
        !isTmdbEntryAnime(c) &&
        itemMatchesAnyCanonicalGenre(c, preferredGenres)
    )
    .slice(0, 6)
  const resolvedWd = (await Promise.all(wdCandidates.map(resolveZeroKeyCinemaPoster))).filter(Boolean)

  return [...resolvedCurated, ...resolvedWd]
    .slice(0, 10)
    .map((x) => ({ ...x, _fromRelated: true }))
}

export async function recordBackfillInteraction({
  session,
  item,
  action,
  settings,
  section,
  preferredLanguages = [],
  preferredGenres = [],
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
    bumpMapWeight(session.mediaTypeWeights, item.mediaType, delta * 0.9)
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
    session.recentLikes = [item, ...(session.recentLikes || [])].slice(0, 6)
    fetchRelatedRecommendations(item, settings, section, preferredLanguages, preferredGenres)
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
  preferredGenres = [],
  exclusionIndex,
  session,
  batchSize = 18,
}) {
  const { tmdbApiKey, rawgApiKey } = resolveApiKeys(settings)
  const normalizedPreferredGenres =
    section === 'cinema' ? normalizePreferredGenres(preferredGenres) : []
  const selectedGenreChip = section === 'cinema' ? getBackfillGenreByFilterId(filter) : null
  const cursorGenreScope = selectedGenreChip
    ? `chip:${selectedGenreChip.id}`
    : normalizedPreferredGenres.join(',')
  const cursorKey = `${section}:${filter}:${preferredLanguages.join(',')}:${cursorGenreScope}`
  const localSeen = new Set()
  const uniqueBatch = []
  let moreAvailable = true

  const collectCandidates = (candidates) => {
    const relatedPool = candidates.filter((item) => item._fromRelated)
    const regularPool = candidates.filter((item) => !item._fromRelated)
    relatedPool.sort(
      (a, b) =>
        scoreCandidateWithProfile(b, session, preferredLanguages) -
        scoreCandidateWithProfile(a, session, preferredLanguages)
    )
    const orderedPool = [...relatedPool, ...regularPool]

    for (const candidate of orderedPool) {
      if (!candidate || (!candidate.posterUrl && !candidate.backdropCardUrl)) continue
      if (isItemExcluded(candidate, exclusionIndex, session.seenKeys, session.actedKeys)) continue
      const keys = getItemIdentityKeys(candidate)
      if (keys.some((k) => localSeen.has(k))) continue
      for (const k of keys) localSeen.add(k)
      markSessionSeen(session, candidate)
      uniqueBatch.push(candidate)
      if (uniqueBatch.length >= batchSize) break
    }
  }

  // Drain pending adaptive related suggestions first (appended below scroll fold)
  if (session.relatedQueue.length > 0) {
    const validRelated = session.relatedQueue.filter((item) => {
      if (section === 'games') return item.mediaType === 'game' && matchesGamesFilter(item, filter)
      return (
        item.mediaType !== 'game' &&
        matchesCinemaFilter(item, filter, preferredLanguages, normalizedPreferredGenres)
      )
    })
    session.relatedQueue = session.relatedQueue.filter((item) => !validRelated.includes(item))
    collectCandidates(validRelated)
  }

  // Pull up to 6 provider passes per batch so skipped/archived/missing-poster items never truncate a feed
  for (let pass = 0; pass < 6 && uniqueBatch.length < batchSize && moreAvailable; pass += 1) {
    const currentPage = (session.cursors[cursorKey] || 0) + 1
    session.cursors[cursorKey] = currentPage
    const pool = []
    let passHasMore = false

    if (section === 'games') {
      let rawgHasMore = false
      if (rawgApiKey && !session.cursors[`rawgExhausted:${filter}`]) {
        const rawgPage = (session.cursors[`rawgPage:${filter}`] || 0) + 1
        session.cursors[`rawgPage:${filter}`] = rawgPage
        try {
          const cfg = RAWG_FILTER_PARAMS[filter] || RAWG_FILTER_PARAMS['For You']
          const params = new URLSearchParams({
            key: rawgApiKey,
            platforms: '4,187,18,1,186',
            page_size: '24',
            page: String(rawgPage),
            ordering: cfg.ordering,
          })
          if (cfg.genres) params.set('genres', cfg.genres)
          if (cfg.tags) params.set('tags', cfg.tags)

          const data = await fetchJsonWithTimeout(`${RAWG_BASE_URL}/games?${params.toString()}`, 8000)
          const rawgItems = (data.results || [])
            .filter((g) => g.background_image)
            .map(mapRawgGame)
          pool.push(...rawgItems)
          if (data.next) {
            rawgHasMore = true
          } else {
            session.cursors[`rawgExhausted:${filter}`] = 1
          }
        } catch {
          // Fall through to Steam + Wikidata pipeline
        }
      }

      let hasMoreCurated = false
      if (!session.cursors[`games:curatedDone:${filter}`]) {
        const curatedGames = CURATED_GAMES_CATALOG.map((g) =>
          mapSteamGame(g.steamAppId, g.title, g)
        )
          .filter(
            (g) =>
              matchesGamesFilter(g, filter) &&
              !isItemExcluded(g, exclusionIndex, session.seenKeys, session.actedKeys)
          )
          .sort(
            (a, b) =>
              scoreCandidateWithProfile(b, session, preferredLanguages) -
              scoreCandidateWithProfile(a, session, preferredLanguages)
          )
        if (curatedGames.length === 0) {
          session.cursors[`games:curatedDone:${filter}`] = 1
        } else {
          pool.push(...curatedGames)
          if (curatedGames.length > batchSize) {
            hasMoreCurated = true
          } else {
            session.cursors[`games:curatedDone:${filter}`] = 1
          }
        }
      }

      let steamRes = { items: [], hasMore: false, ok: false }
      let wdHasMore = false
      const wdSupported = WIKIDATA_GAME_FILTER_STATEMENTS[filter] !== undefined

      if (filter === 'All-Time Hits') {
        const shouldFetchWd = wdSupported && !session.cursors[`wdGamesDone:${filter}`]
        let wdPromise = Promise.resolve({ items: [], hasMore: false })
        if (shouldFetchWd) {
          const wdOffsetKey = `wdGames:${filter}`
          const wdOffset = session.langOffsets[wdOffsetKey] || 0
          session.langOffsets[wdOffsetKey] = wdOffset + 24
          wdPromise = fetchWikidataGamesPage({ filter, offset: wdOffset })
        }

        const [sRes, wdRes] = await Promise.all([
          fetchSteamStoreBatch(filter, session),
          wdPromise,
        ])
        steamRes = sRes
        wdHasMore = wdRes.hasMore
        if (shouldFetchWd && wdRes.ok && !wdRes.hasMore) {
          session.cursors[`wdGamesDone:${filter}`] = 1
        }
        // Lead All-Time Hits with Wikidata cultural classics + Steam top sellers
        pool.push(...wdRes.items, ...steamRes.items)
      } else {
        steamRes = await fetchSteamStoreBatch(filter, session)
        pool.push(...steamRes.items)
        const shouldFetchWikidata =
          wdSupported &&
          !session.cursors[`wdGamesDone:${filter}`] &&
          (!steamRes.ok || pool.length < batchSize || currentPage % 2 === 0)

        if (shouldFetchWikidata) {
          const wdOffsetKey = `wdGames:${filter}`
          const wdOffset = session.langOffsets[wdOffsetKey] || 0
          session.langOffsets[wdOffsetKey] = wdOffset + 24
          const wdRes = await fetchWikidataGamesPage({ filter, offset: wdOffset })
          pool.push(...wdRes.items)
          wdHasMore = wdRes.hasMore
          if (wdRes.ok && !wdRes.hasMore) session.cursors[`wdGamesDone:${filter}`] = 1
        }
      }

      // Legacy storesearch fallback if Steam search/results is unavailable and pool needs items
      if (!steamRes.ok && !wdHasMore && uniqueBatch.length + pool.length < batchSize) {
        const queries = STEAM_FILTER_QUERIES[filter] || STEAM_FILTER_QUERIES['For You']
        const term = queries[(currentPage - 1) % queries.length]
        try {
          const steamData = await fetchJsonWithTimeout(
            `/api/steam/storesearch/?term=${encodeURIComponent(term)}&l=english&cc=US&category1=998`,
            6000
          )
          const fallbackItems = (steamData?.items || [])
            .filter((entry) => entry?.name && !STEAM_BACKFILL_EXCLUDE_RE.test(entry.name))
            .slice(0, 24)
            .map((entry) =>
              mapSteamGame(entry.id, entry.name.replace(/[™®©]/g, '').trim() || 'Untitled', {
                genres: filter === 'For You' || filter === 'All-Time Hits' ? ['Action'] : [filter],
                popularity: 68,
              })
            )
          pool.push(...fallbackItems)
          if (fallbackItems.length > 0 && currentPage < queries.length) {
            passHasMore = true
          }
        } catch {
          // Ignore fallback failure
        }
      }

      passHasMore = passHasMore || rawgHasMore || steamRes.hasMore || wdHasMore || hasMoreCurated
    } else if (filter === 'Anime') {
      const aniRes = await fetchAniListBatch(currentPage)
      pool.push(...aniRes.items)
      if (aniRes.hasMore) passHasMore = true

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
      // 1. Keyed TMDB balanced multi-language discovery (when TMDB key configured)
      if (tmdbApiKey) {
        const tmdbRes = await fetchTmdbBalancedDiscover({
          apiKey: tmdbApiKey,
          filter,
          preferredLanguages,
          preferredGenres: normalizedPreferredGenres,
          page: currentPage,
          session,
        })
        pool.push(...tmdbRes.items)
        if (tmdbRes.hasMore) passHasMore = true
      }

      // 2. Curated instant-hits seed on Page 1 (always prioritized first so recognizable classics lead)
      if (currentPage === 1) {
        const matchingCurated = CURATED_CINEMA_CATALOG.filter(
          (entry) =>
            matchesCinemaFilter(entry, filter, preferredLanguages, normalizedPreferredGenres) &&
            !isItemExcluded(entry, exclusionIndex, session.seenKeys, session.actedKeys)
        )

        matchingCurated.sort(
          (a, b) =>
            scoreCandidateWithProfile(b, session, preferredLanguages) -
            scoreCandidateWithProfile(a, session, preferredLanguages)
        )

        const targetLangs = getTargetLanguagesForFilter(filter, preferredLanguages)
        const balancedCurated = []
        if (targetLangs.length > 1) {
          const byLang = new Map()
          for (const lang of targetLangs) byLang.set(lang, [])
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

        const resolvedCurated = await Promise.all(
          balancedCurated.slice(0, batchSize).map(resolveZeroKeyCinemaPoster)
        )
        pool.push(...resolvedCurated.filter(Boolean))
      }

      // 3. Endless Wikidata + IMDb/TVMaze multi-language discovery (movies + TV shows)
      if (!tmdbApiKey || pool.length < batchSize) {
        const wdRes = await fetchWikidataZeroKeyBalanced({
          filter,
          preferredLanguages,
          preferredGenres: normalizedPreferredGenres,
          session,
          exclusionIndex,
          targetCount: batchSize - Math.min(batchSize, pool.length) + 12,
        })
        pool.push(...wdRes.items)
        if (wdRes.hasMore) passHasMore = true

        // Supplement TV Shows / For You with TVMaze English live index when English is active and TV genres apply
        const targetLangs = getTargetLanguagesForFilter(filter, preferredLanguages)
        const allowTvMazeForGenres =
          filter === 'TV Shows' ||
          hasTmdbTvGenres(selectedGenreChip ? [selectedGenreChip.id] : normalizedPreferredGenres)
        if (
          targetLangs.includes('en') &&
          allowTvMazeForGenres &&
          (filter === 'TV Shows' || filter === 'For You' || filter === 'Hollywood') &&
          pool.length < batchSize
        ) {
          const tvMazeRes = await fetchTvMazeBatch(currentPage - 1, targetLangs)
          pool.push(
            ...tvMazeRes.items.filter((item) =>
              matchesCinemaFilter(item, filter, preferredLanguages, normalizedPreferredGenres)
            )
          )
          if (tvMazeRes.hasMore) passHasMore = true
        }
      }
    }

    collectCandidates(pool)
    moreAvailable = passHasMore
  }

  return {
    items: uniqueBatch,
    hasMore: moreAvailable,
  }
}
