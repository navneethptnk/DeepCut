import { normalizeLanguageCode } from '../utils/languages'
import {
  extractImdbId,
  isCrossMediaCorruptedUrl,
  isLikelyPortraitUrl,
  upgradeArtworkUrl,
} from '../utils/mediaAspect'

const CINEMETA_BASE_URL = 'https://v3-cinemeta.strem.io/meta'
const enrichLookupCache = new Map()
const wikidataCertCache = new Map()

const TMDB_BASE_URL = 'https://api.themoviedb.org/3'
const TMDB_IMG_BASE = 'https://image.tmdb.org/t/p'
const OMDB_BASE_URL = 'https://www.omdbapi.com/'
const TVMAZE_BASE_URL = 'https://api.tvmaze.com'
const WIKI_API_URL = 'https://en.wikipedia.org/w/api.php'
const ANILIST_URL = 'https://graphql.anilist.co'
const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql'
const WIKIDATA_API_URL = 'https://www.wikidata.org/w/api.php'

const WIKIDATA_MPA_QIDS = {
  Q18665330: 'G',
  Q18665334: 'PG',
  Q18665339: 'PG-13',
  Q18665344: 'R',
  Q18665349: 'NC-17',
}

const WIKIDATA_GENRE_QIDS = {
  Q130232: 'Drama',
  Q157443: 'Comedy',
  Q842256: 'Musical',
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
  Q1146335: 'Comedy',
  Q18450913: 'Comedy',
}

const WIKIDATA_LANGUAGE_QIDS = {
  Q1860: 'en',
  Q1568: 'hi',
  Q8097: 'te',
  Q5885: 'ta',
  Q36236: 'ml',
  Q33673: 'kn',
  Q9176: 'ko',
  Q5287: 'ja',
  Q1321: 'es',
  Q150: 'fr',
  Q188: 'de',
  Q652: 'it',
  Q7850: 'zh',
  Q5146: 'pt',
  Q7737: 'ru',
  Q13955: 'ar',
}

function resolveApiKeys(settings) {
  const envTmdb = import.meta.env.VITE_TMDB_API_KEY || ''
  const envOmdb = import.meta.env.VITE_OMDB_API_KEY || ''
  return {
    tmdbApiKey: (settings?.tmdbApiKey || envTmdb).trim(),
    omdbApiKey: (settings?.omdbApiKey || envOmdb).trim(),
    providerMode: settings?.providerMode || 'auto',
  }
}

function formatRuntime(minutes) {
  if (!minutes || Number.isNaN(Number(minutes))) return ''
  const total = Number(minutes)
  const hours = Math.floor(total / 60)
  const mins = total % 60
  if (!hours) return `${mins}m`
  if (!mins) return `${hours}h`
  return `${hours}h ${mins}m`
}

function stripHtml(html) {
  if (!html) return ''
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

function buildTmdbImage(path, size) {
  if (!path) return null
  return `${TMDB_IMG_BASE}/${size}${path}`
}

async function fetchJsonWithTimeout(url, timeoutMs = 9000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) {
      const error = new Error(`HTTP ${response.status}`)
      error.status = response.status
      throw error
    }
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

async function searchTmdbMulti(query, apiKey) {
  if (!apiKey) throw new Error('TMDB API key is required for TMDB search.')
  const url = `${TMDB_BASE_URL}/search/multi?api_key=${encodeURIComponent(
    apiKey
  )}&query=${encodeURIComponent(query)}&include_adult=false&language=en-US`

  const data = await fetchJsonWithTimeout(url)
  const results = Array.isArray(data.results) ? data.results : []

  return results
    .filter((entry) => entry.media_type === 'movie' || entry.media_type === 'tv')
    .slice(0, 12)
    .map((entry) => {
      const mediaType = entry.media_type
      const title = mediaType === 'tv' ? entry.name : entry.title
      const rawDate = mediaType === 'tv' ? entry.first_air_date : entry.release_date
      return {
        uid: `tmdb-${mediaType}-${entry.id}`,
        source: 'tmdb',
        externalId: entry.id,
        mediaType,
        originalLanguage: normalizeLanguageCode(entry.original_language),
        title: title || 'Untitled',
        releaseYear: rawDate ? rawDate.slice(0, 4) : '',
        overview: entry.overview || '',
        posterUrl: buildTmdbImage(entry.poster_path, 'w780'),
        backdropCardUrl: buildTmdbImage(entry.backdrop_path, 'w1280'),
        tmdbRating:
          typeof entry.vote_average === 'number' && entry.vote_average > 0
            ? Number(entry.vote_average.toFixed(1))
            : null,
      }
    })
}

function extractTmdbCertification(data, endpoint) {
  if (endpoint === 'movie') {
    const groups = Array.isArray(data.release_dates?.results) ? data.release_dates.results : []
    const preferred =
      groups.find((g) => g.iso_3166_1 === 'US') ||
      groups.find((g) => g.iso_3166_1 === 'GB') ||
      groups.find((g) => g.iso_3166_1 === 'IN') ||
      groups[0]
    const match = preferred?.release_dates?.find((r) => r.certification?.trim())
    return match?.certification?.trim() || ''
  }

  const ratings = Array.isArray(data.content_ratings?.results) ? data.content_ratings.results : []
  const preferred =
    ratings.find((r) => r.iso_3166_1 === 'US') ||
    ratings.find((r) => r.iso_3166_1 === 'GB') ||
    ratings.find((r) => r.rating?.trim())
  return preferred?.rating?.trim() || ''
}

async function fetchWikidataCertification(imdbId) {
  if (!imdbId || !/^tt\d+$/.test(imdbId)) return ''
  if (wikidataCertCache.has(imdbId)) return wikidataCertCache.get(imdbId)

  const sparql = `SELECT ?mpa WHERE { ?item wdt:P345 "${imdbId}" . ?item wdt:P1657 ?mpa . } LIMIT 1`
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(sparql)}`
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3000)
    const response = await fetch(url, {
      headers: { Accept: 'application/sparql-results+json' },
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!response.ok) {
      wikidataCertCache.set(imdbId, '')
      return ''
    }
    const json = await response.json()
    const qid = json?.results?.bindings?.[0]?.mpa?.value?.split('/').pop()
    const cert = (qid && WIKIDATA_MPA_QIDS[qid]) || ''
    wikidataCertCache.set(imdbId, cert)
    return cert
  } catch {
    wikidataCertCache.set(imdbId, '')
    return ''
  }
}

async function fetchWikidataEntityMetadata(wikidataId, imdbId) {
  try {
    let targetId = wikidataId
    if (!targetId && imdbId && /^tt\d+$/.test(imdbId)) {
      const searchUrl = `${WIKIDATA_API_URL}?action=query&list=search&srsearch=${encodeURIComponent(
        `haswbstatement:P345=${imdbId}`
      )}&format=json&origin=*`
      const searchData = await fetchJsonWithTimeout(searchUrl, 6000)
      targetId = searchData?.query?.search?.[0]?.title || ''
    }
    if (!targetId) {
      const certFallback = await fetchWikidataCertification(imdbId)
      return { certification: certFallback, runtimeDisplay: '', genres: [], originalLanguage: '' }
    }

    const entityUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(
      targetId
    )}&props=claims&format=json&origin=*`
    const data = await fetchJsonWithTimeout(entityUrl, 6000)
    const claims = data?.entities?.[targetId]?.claims || {}

    const mpaQid = claims.P1657?.[0]?.mainsnak?.datavalue?.value?.id
    let certification = (mpaQid && WIKIDATA_MPA_QIDS[mpaQid]) || ''
    if (!certification && imdbId) {
      certification = await fetchWikidataCertification(imdbId)
    }

    const durRaw = claims.P2047?.[0]?.mainsnak?.datavalue?.value?.amount
    const durMins = durRaw ? Math.round(Math.abs(Number(durRaw))) : 0
    const runtimeDisplay = durMins > 0 ? formatRuntime(durMins) : ''

    const genreQids = (claims.P136 || [])
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter(Boolean)
    const genres = []
    for (const qid of genreQids) {
      const mapped = WIKIDATA_GENRE_QIDS[qid]
      if (mapped && !genres.includes(mapped)) genres.push(mapped)
      if (genres.length >= 3) break
    }

    const langQid = claims.P364?.[0]?.mainsnak?.datavalue?.value?.id
    const originalLanguage = (langQid && WIKIDATA_LANGUAGE_QIDS[langQid]) || ''

    return { certification, runtimeDisplay, genres, originalLanguage }
  } catch {
    return { certification: '', runtimeDisplay: '', genres: [], originalLanguage: '' }
  }
}

async function fetchTmdbDetails(mediaType, id, apiKey) {
  const endpoint = mediaType === 'tv' ? 'tv' : 'movie'
  const extraAppend = endpoint === 'movie' ? 'release_dates' : 'content_ratings'
  const url = `${TMDB_BASE_URL}/${endpoint}/${encodeURIComponent(
    id
  )}?api_key=${encodeURIComponent(apiKey)}&append_to_response=credits,images,${extraAppend}&language=en-US`

  const data = await fetchJsonWithTimeout(url)
  const title = endpoint === 'tv' ? data.name : data.title
  const rawDate = endpoint === 'tv' ? data.first_air_date : data.release_date
  const fallbackBackdrop = data.images?.backdrops?.[0]?.file_path || null
  const backdropPath = data.backdrop_path || fallbackBackdrop

  let runtimeDisplay = ''
  if (endpoint === 'movie') {
    runtimeDisplay = formatRuntime(data.runtime)
  } else if (typeof data.number_of_seasons === 'number' && data.number_of_seasons > 0) {
    runtimeDisplay = `${data.number_of_seasons} ${
      data.number_of_seasons === 1 ? 'Season' : 'Seasons'
    }`
  }

  return {
    id: `tmdb-${endpoint}-${data.id}`,
    source: 'tmdb',
    externalId: data.id,
    mediaType: endpoint,
    originalLanguage: normalizeLanguageCode(data.original_language),
    title: title || 'Untitled',
    releaseYear: rawDate ? rawDate.slice(0, 4) : '',
    certification: extractTmdbCertification(data, endpoint),
    runtimeDisplay,
    genres: Array.isArray(data.genres) ? data.genres.map((g) => g.name).slice(0, 4) : [],
    overview: data.overview || 'No synopsis available.',
    tmdbRating:
      typeof data.vote_average === 'number' && data.vote_average > 0
        ? Number(data.vote_average.toFixed(1))
        : null,
    cast: Array.isArray(data.credits?.cast)
      ? data.credits.cast.slice(0, 6).map((person) => person.name)
      : [],
    posterUrl: buildTmdbImage(data.poster_path, 'w780'),
    backdropCardUrl: buildTmdbImage(backdropPath, 'w1280'),
    backdropHeroUrl: buildTmdbImage(backdropPath, 'original'),
  }
}

async function searchOmdb(query, apiKey) {
  if (!apiKey) throw new Error('OMDb API key is required for OMDb search.')
  const url = `${OMDB_BASE_URL}?apikey=${encodeURIComponent(apiKey)}&s=${encodeURIComponent(
    query
  )}`
  const data = await fetchJsonWithTimeout(url)
  if (data.Response === 'False') {
    if (data.Error === 'Movie not found!') return []
    throw new Error(data.Error || 'OMDb search failed.')
  }
  const results = Array.isArray(data.Search) ? data.Search : []
  return results
    .filter((item) => item.Type === 'movie' || item.Type === 'series')
    .slice(0, 10)
    .map((item) => ({
      uid: `omdb-${item.imdbID}`,
      source: 'omdb',
      externalId: item.imdbID,
      mediaType: item.Type === 'series' ? 'tv' : 'movie',
      title: item.Title || 'Untitled',
      releaseYear: item.Year ? item.Year.slice(0, 4) : '',
      overview: 'Select to load full OMDb plot synopsis and cast.',
      posterUrl: item.Poster && item.Poster !== 'N/A' ? item.Poster : null,
      backdropCardUrl: null,
      tmdbRating: null,
    }))
}

async function fetchOmdbDetails(imdbId, apiKey) {
  const url = `${OMDB_BASE_URL}?apikey=${encodeURIComponent(apiKey)}&i=${encodeURIComponent(
    imdbId
  )}&plot=full`
  const data = await fetchJsonWithTimeout(url)
  if (data.Response === 'False') {
    throw new Error(data.Error || 'Failed to load OMDb details.')
  }

  const mediaType = data.Type === 'series' ? 'tv' : 'movie'
  let runtimeDisplay = ''
  if (mediaType === 'movie' && data.Runtime && data.Runtime !== 'N/A') {
    const mins = parseInt(data.Runtime, 10)
    runtimeDisplay = Number.isNaN(mins) ? data.Runtime : formatRuntime(mins)
  } else if (mediaType === 'tv' && data.totalSeasons && data.totalSeasons !== 'N/A') {
    const count = parseInt(data.totalSeasons, 10)
    runtimeDisplay = `${count} ${count === 1 ? 'Season' : 'Seasons'}`
  }

  const poster = data.Poster && data.Poster !== 'N/A' ? data.Poster : null
  const parsedRating = parseFloat(data.imdbRating)

  return {
    id: `omdb-${data.imdbID}`,
    source: 'omdb',
    externalId: data.imdbID,
    mediaType,
    originalLanguage: normalizeLanguageCode(data.Language),
    title: data.Title || 'Untitled',
    releaseYear: data.Year ? data.Year.slice(0, 4) : '',
    certification: data.Rated && data.Rated !== 'N/A' ? data.Rated : '',
    runtimeDisplay,
    genres:
      data.Genre && data.Genre !== 'N/A'
        ? data.Genre.split(',').map((g) => g.trim()).slice(0, 4)
        : [],
    overview: data.Plot && data.Plot !== 'N/A' ? data.Plot : 'No synopsis available.',
    tmdbRating: Number.isNaN(parsedRating) ? null : Number(parsedRating.toFixed(1)),
    cast:
      data.Actors && data.Actors !== 'N/A'
        ? data.Actors.split(',').map((a) => a.trim()).slice(0, 6)
        : [],
    posterUrl: poster,
    backdropCardUrl: `https://images.metahub.space/background/medium/${data.imdbID}/img`,
    backdropHeroUrl: `https://images.metahub.space/background/large/${data.imdbID}/img`,
  }
}

async function fetchCinemetaMeta(mediaType, imdbId) {
  if (!imdbId || !/^tt\d+$/i.test(imdbId)) return null
  const kind = mediaType === 'tv' ? 'series' : 'movie'
  try {
    const payload = await fetchJsonWithTimeout(
      `${CINEMETA_BASE_URL}/${kind}/${encodeURIComponent(imdbId)}.json`,
      6000
    )
    const meta = payload?.meta
    if (!meta) return null

    const runtimeStr = String(meta.runtime || '').trim()
    const mins = parseInt(runtimeStr, 10)
    const runtimeDisplay = !Number.isNaN(mins) && mins > 0 && kind === 'movie'
      ? formatRuntime(mins)
      : runtimeStr
    const parsedRating = parseFloat(meta.imdbRating)
    const yearMatch = String(meta.releaseInfo || meta.year || '').match(/\b(19\d\d|20[0-3]\d)\b/)

    return {
      imdbId,
      title: meta.name || '',
      releaseYear: yearMatch ? yearMatch[1] : '',
      overview: meta.description || '',
      runtimeDisplay,
      genres: Array.isArray(meta.genres) ? meta.genres.slice(0, 4) : [],
      cast: Array.isArray(meta.cast) ? meta.cast.slice(0, 6) : [],
      tmdbRating: Number.isNaN(parsedRating) ? null : Number(parsedRating.toFixed(1)),
      posterUrl: meta.poster
        ? meta.poster.replace('/poster/small/', '/poster/large/')
        : `https://images.metahub.space/poster/large/${imdbId}/img`,
      backdropCardUrl: `https://images.metahub.space/background/medium/${imdbId}/img`,
      backdropHeroUrl:
        meta.background?.replace('/background/medium/', '/background/large/') ||
        `https://images.metahub.space/background/large/${imdbId}/img`,
    }
  } catch {
    return null
  }
}

async function searchImdbPublic(query) {
  const slug = query
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!slug) return []
  const firstChar = slug[0]
  if (!/[a-z0-9]/.test(firstChar)) return []

  const url = `/api/imdb/suggestion/${firstChar}/${encodeURIComponent(slug)}.json`
  const data = await fetchJsonWithTimeout(url, 6000)
  const items = Array.isArray(data?.d) ? data.d : []

  return items
    .filter(
      (entry) =>
        entry.i?.imageUrl &&
        ['movie', 'tvSeries', 'tvMiniSeries', 'tvMovie', 'short'].includes(entry.qid)
    )
    .slice(0, 8)
    .map((entry) => {
      const mediaType = entry.qid === 'movie' ? 'movie' : 'tv'
      const rawPoster = entry.i.imageUrl
      const w = Number(entry.i.width || 0)
      const h = Number(entry.i.height || 0)
      const isLandscape = w > 0 && h > 0 && w > h * 1.15
      const hdPoster = upgradeArtworkUrl(rawPoster, isLandscape ? 'card' : 'poster')
      const heroPoster = upgradeArtworkUrl(rawPoster, 'hero')
      const cast = entry.s ? entry.s.split(',').map((s) => s.trim()).filter(Boolean) : []
      return {
        uid: `imdb-${mediaType}-${entry.id}`,
        source: 'imdb-public',
        externalId: entry.id,
        mediaType,
        title: entry.l || 'Untitled',
        releaseYear: entry.y ? String(entry.y) : '',
        overview: cast.length ? `Starring ${cast.join(', ')}.` : '',
        cast,
        posterUrl: isLandscape ? null : hdPoster,
        backdropCardUrl: isLandscape ? hdPoster : null,
        backdropHeroUrl: isLandscape ? heroPoster : null,
        tmdbRating: null,
      }
    })
}

async function fetchWikipediaSummary(title, year) {
  const searchTerm = year ? `${title} ${year} film` : `${title} film`
  const url = `${WIKI_API_URL}?action=query&generator=search&gsrsearch=${encodeURIComponent(
    searchTerm
  )}&gsrlimit=3&prop=extracts|pageprops&exintro=1&explaintext=1&format=json&origin=*`
  const data = await fetchJsonWithTimeout(url, 6000)
  const pages = Object.values(data?.query?.pages || {})
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
  const match = pages.find((p) => {
    const t = (p.title || '').toLowerCase()
    return !t.includes('disambiguation') && !t.includes('soundtrack') && p.extract
  })
  return {
    summary: match?.extract ? match.extract.split('\n')[0] : '',
    wikidataId: match?.pageprops?.wikibase_item || '',
  }
}

async function searchWikipediaMovies(query) {
  const url = `${WIKI_API_URL}?action=query&generator=search&gsrsearch=${encodeURIComponent(
    `${query} film`
  )}&gsrlimit=8&prop=pageimages|extracts&piprop=original|thumbnail&pithumbsize=1200&pilicense=any&exintro=1&explaintext=1&format=json&origin=*`

  const data = await fetchJsonWithTimeout(url)
  const pages = Object.values(data?.query?.pages || {})
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99))

  return pages
    .filter((page) => {
      const text = (page.extract || '').toLowerCase()
      const title = (page.title || '').toLowerCase()
      if (title.includes('disambiguation') || title.includes('soundtrack')) return false
      return (
        Boolean(page.thumbnail?.source || page.original?.source) &&
        (text.includes('film') || text.includes('movie') || text.includes('directed by'))
      )
    })
    .slice(0, 6)
    .map((page) => {
      const cleanTitle = page.title.replace(/\s*\([^)]*film\)$/i, '').trim()
      const yearMatch = (page.extract || '').match(/\b(19\d{2}|20\d{2})\b/)
      const imgMeta = page.original || page.thumbnail
      const imgUrl = page.thumbnail?.source || page.original?.source || null
      const w = Number(imgMeta?.width || 0)
      const h = Number(imgMeta?.height || 0)
      const isLandscape = w > 0 && h > 0 && w > h * 1.15
      return {
        uid: `wiki-movie-${page.pageid}`,
        source: 'wikipedia',
        externalId: page.pageid,
        mediaType: 'movie',
        title: cleanTitle,
        releaseYear: yearMatch ? yearMatch[1] : '',
        overview: page.extract ? page.extract.split('\n')[0] : '',
        posterUrl: isLandscape ? null : imgUrl,
        backdropCardUrl: isLandscape ? imgUrl : null,
        backdropHeroUrl: isLandscape ? imgUrl : null,
        tmdbRating: null,
      }
    })
}

async function searchTvMaze(query) {
  const url = `${TVMAZE_BASE_URL}/search/shows?q=${encodeURIComponent(query)}`
  const data = await fetchJsonWithTimeout(url)
  if (!Array.isArray(data)) return []

  return data.slice(0, 5).map(({ show }) => ({
    uid: `tvmaze-tv-${show.id}`,
    source: 'tvmaze',
    externalId: show.id,
    mediaType: 'tv',
    originalLanguage: normalizeLanguageCode(show.language),
    title: show.name || 'Untitled',
    releaseYear: show.premiered ? show.premiered.slice(0, 4) : '',
    overview: stripHtml(show.summary),
    posterUrl: show.image?.original || show.image?.medium || null,
    backdropCardUrl: show.image?.original || show.image?.medium || null,
    tmdbRating:
      typeof show.rating?.average === 'number' ? Number(show.rating.average.toFixed(1)) : null,
    genres: Array.isArray(show.genres) ? show.genres.slice(0, 4) : [],
  }))
}

async function fetchTvMazeDetails(showId) {
  const url = `${TVMAZE_BASE_URL}/shows/${encodeURIComponent(
    showId
  )}?embed[]=cast&embed[]=images&embed[]=seasons`
  const data = await fetchJsonWithTimeout(url)

  const images = Array.isArray(data._embedded?.images) ? data._embedded.images : []
  const bgImage = images.find((img) => img.type === 'background')?.resolutions?.original?.url
  const posterImage =
    images.find((img) => img.type === 'poster')?.resolutions?.original?.url ||
    data.image?.original ||
    data.image?.medium ||
    null

  const seasons = Array.isArray(data._embedded?.seasons) ? data._embedded.seasons.length : 0
  const runtimeDisplay =
    seasons > 0
      ? `${seasons} ${seasons === 1 ? 'Season' : 'Seasons'}`
      : formatRuntime(data.averageRuntime || data.runtime)

  const castList = Array.isArray(data._embedded?.cast)
    ? data._embedded.cast
        .slice(0, 6)
        .map((c) => c.person?.name)
        .filter(Boolean)
    : []

  const certification = data.externals?.imdb
    ? await fetchWikidataCertification(data.externals.imdb)
    : ''

  return {
    id: `tvmaze-tv-${data.id}`,
    source: 'tvmaze',
    externalId: data.id,
    mediaType: 'tv',
    originalLanguage: normalizeLanguageCode(data.language),
    title: data.name || 'Untitled',
    releaseYear: data.premiered ? data.premiered.slice(0, 4) : '',
    certification,
    runtimeDisplay,
    genres: Array.isArray(data.genres) ? data.genres.slice(0, 4) : [],
    overview: stripHtml(data.summary) || 'No synopsis available.',
    tmdbRating:
      typeof data.rating?.average === 'number' ? Number(data.rating.average.toFixed(1)) : null,
    cast: [...new Set(castList)],
    posterUrl: posterImage,
    backdropCardUrl: bgImage || null,
    backdropHeroUrl: bgImage || null,
  }
}

async function searchAniList(query) {
  const graphqlQuery = `
    query ($search: String) {
      Page(page: 1, perPage: 8) {
        media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
          id
          format
          isAdult
          countryOfOrigin
          seasonYear
          episodes
          duration
          genres
          averageScore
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
          characters(perPage: 6, sort: ROLE) {
            nodes {
              name {
                full
              }
            }
          }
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
      body: JSON.stringify({ query: graphqlQuery, variables: { search: query } }),
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`AniList HTTP ${response.status}`)
    const payload = await response.json()
    const items = Array.isArray(payload?.data?.Page?.media) ? payload.data.Page.media : []

    return items.map((entry) => {
      const mediaType = entry.format === 'MOVIE' ? 'movie' : 'tv'
      const title = entry.title?.english || entry.title?.romaji || 'Untitled'
      const posterUrl = entry.coverImage?.extraLarge || entry.coverImage?.large || null
      const backdropUrl = entry.bannerImage || null
      const cleanDesc = stripHtml(entry.description).replace(/\(Source:[^)]+\)\s*$/i, '').trim()

      let runtimeDisplay = ''
      if (mediaType === 'movie' && entry.duration) {
        runtimeDisplay = formatRuntime(entry.duration)
      } else if (entry.episodes) {
        runtimeDisplay = `${entry.episodes} ${entry.episodes === 1 ? 'Episode' : 'Episodes'}`
      }

      const cast = Array.isArray(entry.characters?.nodes)
        ? entry.characters.nodes.map((n) => n?.name?.full).filter(Boolean).slice(0, 6)
        : []

      return {
        uid: `anilist-${mediaType}-${entry.id}`,
        source: 'anilist',
        externalId: entry.id,
        mediaType,
        originalLanguage:
          entry.countryOfOrigin === 'KR'
            ? 'ko'
            : entry.countryOfOrigin === 'CN'
              ? 'zh'
              : 'ja',
        title,
        releaseYear: entry.seasonYear ? String(entry.seasonYear) : '',
        certification: entry.isAdult ? '18+' : '',
        runtimeDisplay,
        genres: Array.isArray(entry.genres) ? entry.genres.slice(0, 4) : [],
        overview: cleanDesc || 'No synopsis available.',
        cast,
        posterUrl,
        backdropCardUrl: backdropUrl,
        backdropHeroUrl: backdropUrl,
        tmdbRating:
          typeof entry.averageScore === 'number' && entry.averageScore > 0
            ? Number((entry.averageScore / 10).toFixed(1))
            : null,
      }
    })
  } finally {
    clearTimeout(timer)
  }
}

async function searchZeroKey(query) {
  const [imdbRes, tvRes] = await Promise.allSettled([
    searchImdbPublic(query),
    searchTvMaze(query),
  ])
  let movies =
    imdbRes.status === 'fulfilled'
      ? imdbRes.value.filter((item) => item.mediaType === 'movie')
      : []
  const shows = tvRes.status === 'fulfilled' ? tvRes.value : []

  if (movies.length === 0 && shows.length === 0) {
    try {
      movies = await searchWikipediaMovies(query)
    } catch {
      movies = []
    }
  }

  const combined = []
  const maxLen = Math.max(movies.length, shows.length)
  for (let i = 0; i < maxLen; i += 1) {
    if (movies[i]) combined.push(movies[i])
    if (shows[i]) combined.push(shows[i])
  }
  return combined
}

export async function searchTitles(query, settings, scope = 'all') {
  if (scope === 'anime') {
    try {
      const results = await searchAniList(query)
      if (results.length > 0) return { provider: 'anilist', results }
    } catch {
      // Fall through to IMDb/TVMaze zero-key lookup if AniList throttles or blocks CORS
    }
    const fallbackResults = await searchZeroKey(query)
    return { provider: 'public', results: fallbackResults, fallbackUsed: true }
  }

  const { tmdbApiKey, omdbApiKey, providerMode } = resolveApiKeys(settings)

  if (providerMode === 'omdb') {
    if (!omdbApiKey) {
      throw new Error('OMDb mode is active, but no OMDb API key is configured in Settings.')
    }
    const results = await searchOmdb(query, omdbApiKey)
    return { provider: 'omdb', results }
  }

  if (providerMode === 'tmdb') {
    if (!tmdbApiKey) {
      throw new Error('TMDB mode is active, but no TMDB API key is configured in Settings.')
    }
    const results = await searchTmdbMulti(query, tmdbApiKey)
    return { provider: 'tmdb', results }
  }

  if (tmdbApiKey) {
    try {
      const results = await searchTmdbMulti(query, tmdbApiKey)
      return { provider: 'tmdb', results }
    } catch (tmdbError) {
      if (omdbApiKey && tmdbError?.status !== 401) {
        const results = await searchOmdb(query, omdbApiKey)
        return { provider: 'omdb', results, fallbackUsed: true }
      }
      const results = await searchZeroKey(query)
      return { provider: 'public', results, fallbackUsed: true }
    }
  }

  if (omdbApiKey) {
    const results = await searchOmdb(query, omdbApiKey)
    return { provider: 'omdb', results }
  }

  const results = await searchZeroKey(query)
  return { provider: 'public', results }
}

export async function fetchTitleDetails(previewItem, settings) {
  const { tmdbApiKey, omdbApiKey } = resolveApiKeys(settings)
  if (previewItem.source === 'anilist') {
    let backdropCardUrl = previewItem.backdropCardUrl || null
    let backdropHeroUrl = previewItem.backdropHeroUrl || null
    let imdbExternalId = null

    if (!backdropCardUrl || !backdropHeroUrl) {
      const imdbHits = await searchImdbPublic(previewItem.title).catch(() => [])
      const imdbMatch = imdbHits.find((x) => /^tt\d+$/i.test(String(x.externalId || '')))
      if (imdbMatch) {
        imdbExternalId = imdbMatch.externalId
        backdropCardUrl =
          backdropCardUrl || `https://images.metahub.space/background/medium/${imdbExternalId}/img`
        backdropHeroUrl =
          backdropHeroUrl || `https://images.metahub.space/background/large/${imdbExternalId}/img`
      }
    }

    return {
      id: previewItem.uid,
      source: 'anilist',
      externalId: imdbExternalId || previewItem.externalId,
      mediaType: previewItem.mediaType || 'tv',
      originalLanguage: previewItem.originalLanguage || 'ja',
      title: previewItem.title,
      releaseYear: previewItem.releaseYear || '',
      certification: previewItem.certification || '',
      runtimeDisplay: previewItem.runtimeDisplay || '',
      genres: Array.isArray(previewItem.genres) ? previewItem.genres : [],
      overview: previewItem.overview || 'No synopsis available.',
      tmdbRating: previewItem.tmdbRating ?? null,
      cast: Array.isArray(previewItem.cast) ? previewItem.cast : [],
      posterUrl: previewItem.posterUrl,
      backdropCardUrl,
      backdropHeroUrl,
    }
  }
  if (previewItem.source === 'omdb') {
    return fetchOmdbDetails(previewItem.externalId, omdbApiKey)
  }
  if (previewItem.source === 'tmdb') {
    return fetchTmdbDetails(previewItem.mediaType, previewItem.externalId, tmdbApiKey)
  }
  if (previewItem.source === 'tvmaze') {
    return fetchTvMazeDetails(previewItem.externalId)
  }
  if (previewItem.source === 'imdb-public') {
    const imdbId = /^tt\d+$/i.test(String(previewItem.externalId || ''))
      ? previewItem.externalId
      : ''
    const [wikiRes, cinemetaRes] = await Promise.allSettled([
      fetchWikipediaSummary(previewItem.title, previewItem.releaseYear),
      imdbId ? fetchCinemetaMeta(previewItem.mediaType, imdbId) : Promise.resolve(null),
    ])
    const wiki =
      wikiRes.status === 'fulfilled' ? wikiRes.value : { summary: '', wikidataId: '' }
    const cinemeta = cinemetaRes.status === 'fulfilled' ? cinemetaRes.value : null
    const wd = await fetchWikidataEntityMetadata(wiki.wikidataId, imdbId || previewItem.externalId)

    return {
      id: previewItem.uid,
      source: 'imdb-public',
      externalId: imdbId || previewItem.externalId,
      mediaType: previewItem.mediaType || 'movie',
      originalLanguage: wd.originalLanguage || previewItem.originalLanguage || '',
      title: cinemeta?.title || previewItem.title,
      releaseYear: previewItem.releaseYear || cinemeta?.releaseYear || '',
      certification: wd.certification || '',
      runtimeDisplay: wd.runtimeDisplay || cinemeta?.runtimeDisplay || '',
      genres:
        wd.genres?.length > 0 ? wd.genres : cinemeta?.genres?.length ? cinemeta.genres : [],
      overview:
        wiki.summary ||
        cinemeta?.overview ||
        previewItem.overview ||
        'No synopsis available.',
      tmdbRating: cinemeta?.tmdbRating ?? null,
      cast:
        Array.isArray(previewItem.cast) && previewItem.cast.length > 0
          ? previewItem.cast
          : cinemeta?.cast || [],
      posterUrl: previewItem.posterUrl || cinemeta?.posterUrl || null,
      backdropCardUrl:
        previewItem.backdropCardUrl ||
        cinemeta?.backdropCardUrl ||
        (imdbId ? `https://images.metahub.space/background/medium/${imdbId}/img` : null),
      backdropHeroUrl:
        previewItem.backdropHeroUrl ||
        cinemeta?.backdropHeroUrl ||
        (imdbId ? `https://images.metahub.space/background/large/${imdbId}/img` : null),
    }
  }
  return {
    id: previewItem.uid,
    source: 'wikipedia',
    externalId: previewItem.externalId,
    mediaType: previewItem.mediaType || 'movie',
    originalLanguage: previewItem.originalLanguage || '',
    title: previewItem.title,
    releaseYear: previewItem.releaseYear || '',
    certification: '',
    runtimeDisplay: '',
    genres: [],
    overview: previewItem.overview || 'No synopsis available.',
    tmdbRating: null,
    cast: [],
    posterUrl: previewItem.posterUrl,
    backdropCardUrl: previewItem.backdropCardUrl || null,
    backdropHeroUrl: previewItem.backdropHeroUrl || null,
  }
}

export async function enrichTitleMetadata(draft, settings, options = {}) {
  const searchTitle = String(draft?.title || '').trim()
  if (!searchTitle) return draft

  const force = Boolean(options?.force)

  const scope =
    draft.source === 'anilist' ||
    (draft.genres || []).some((g) => g.toLowerCase() === 'anime')
      ? 'anime'
      : 'all'

  const artOnly =
    !force &&
    Boolean(
      draft.certification &&
        draft.runtimeDisplay &&
        draft.originalLanguage &&
        draft.overview &&
        draft.overview !== 'Personal archive entry.' &&
        !isCrossMediaCorruptedUrl(draft.posterUrl, 'cinema')
    )

  try {
    const cacheKey = `${artOnly ? 'art' : 'full'}:${scope}:${draft.mediaType || 'any'}:${searchTitle.toLowerCase()}`
    let lookupPromise = !force ? enrichLookupCache.get(cacheKey) : null

    if (!lookupPromise) {
      lookupPromise = (async () => {
        const searchRes = await searchTitles(searchTitle, settings, scope)
        const candidates = Array.isArray(searchRes?.results) ? searchRes.results : []
        if (candidates.length === 0) return null

        const targetTitle = searchTitle.toLowerCase()
        const targetYear = String(draft.releaseYear || '').trim()

        const bestMatch =
          candidates.find(
            (c) =>
              c.mediaType === draft.mediaType &&
              c.title.toLowerCase() === targetTitle &&
              (!targetYear || c.releaseYear === targetYear) &&
              (c.posterUrl || c.backdropCardUrl)
          ) ||
          candidates.find(
            (c) =>
              c.mediaType === draft.mediaType &&
              c.title.toLowerCase() === targetTitle &&
              (c.posterUrl || c.backdropCardUrl)
          ) ||
          candidates.find(
            (c) =>
              c.title.toLowerCase() === targetTitle &&
              (!targetYear || c.releaseYear === targetYear) &&
              (c.posterUrl || c.backdropCardUrl)
          ) ||
          candidates.find(
            (c) => c.title.toLowerCase() === targetTitle && (c.posterUrl || c.backdropCardUrl)
          ) ||
          candidates.find(
            (c) => c.mediaType === draft.mediaType && (c.posterUrl || c.backdropCardUrl)
          ) ||
          candidates.find((c) => c.posterUrl || c.backdropCardUrl) ||
          candidates[0]

        if (artOnly && bestMatch.source === 'imdb-public' && /^tt\d+$/i.test(String(bestMatch.externalId || ''))) {
          const imdbId = bestMatch.externalId
          return {
            details: {
              ...bestMatch,
              backdropCardUrl:
                bestMatch.backdropCardUrl || `https://images.metahub.space/background/medium/${imdbId}/img`,
              backdropHeroUrl:
                bestMatch.backdropHeroUrl || `https://images.metahub.space/background/large/${imdbId}/img`,
            },
            cinemetaFallback: null,
            resolvedImdbId: imdbId,
          }
        }

        const details = await fetchTitleDetails(bestMatch, settings)
        const resolvedImdbId = extractImdbId({ externalId: details.externalId })
        const cinemetaFallback =
          resolvedImdbId && (!details.backdropHeroUrl || isLikelyPortraitUrl(details.backdropHeroUrl))
            ? await fetchCinemetaMeta(details.mediaType || draft.mediaType, resolvedImdbId)
            : null
        return { details, cinemetaFallback, resolvedImdbId }
      })().catch(() => null)
      enrichLookupCache.set(cacheKey, lookupPromise)
    }

    const resolvedBundle = await lookupPromise
    if (!resolvedBundle) {
      enrichLookupCache.delete(cacheKey)
      return draft
    }

    const { details, resolvedImdbId: detailImdbId } = resolvedBundle
    const resolvedImdbId = detailImdbId || extractImdbId(draft)
    const cinemetaFallback = resolvedBundle.cinemetaFallback

    const hadCorruptedArt =
      isCrossMediaCorruptedUrl(draft.posterUrl, 'cinema') ||
      isCrossMediaCorruptedUrl(draft.backdropCardUrl, 'cinema') ||
      isCrossMediaCorruptedUrl(draft.backdropHeroUrl, 'cinema')

    const posterCorrupt = force || isCrossMediaCorruptedUrl(draft.posterUrl, 'cinema')
    const cardNeedsLandscape =
      force ||
      isCrossMediaCorruptedUrl(draft.backdropCardUrl, 'cinema') ||
      !draft.backdropCardUrl ||
      draft.backdropCardUrl === draft.posterUrl ||
      isLikelyPortraitUrl(draft.backdropCardUrl)
    const heroNeedsLandscape =
      force ||
      isCrossMediaCorruptedUrl(draft.backdropHeroUrl, 'cinema') ||
      !draft.backdropHeroUrl ||
      draft.backdropHeroUrl === draft.posterUrl ||
      isLikelyPortraitUrl(draft.backdropHeroUrl)

    const cleanDraftPoster = posterCorrupt ? null : upgradeArtworkUrl(draft.posterUrl, 'poster')
    const cleanDraftCard = cardNeedsLandscape ? null : upgradeArtworkUrl(draft.backdropCardUrl, 'card')
    const cleanDraftHero = heroNeedsLandscape ? null : upgradeArtworkUrl(draft.backdropHeroUrl, 'hero')

    const detailCard =
      (details.backdropCardUrl && !isLikelyPortraitUrl(details.backdropCardUrl)
        ? upgradeArtworkUrl(details.backdropCardUrl, 'card')
        : null) ||
      cinemetaFallback?.backdropCardUrl ||
      (resolvedImdbId ? `https://images.metahub.space/background/medium/${resolvedImdbId}/img` : null)

    const detailHero =
      (details.backdropHeroUrl && !isLikelyPortraitUrl(details.backdropHeroUrl)
        ? upgradeArtworkUrl(details.backdropHeroUrl, 'hero')
        : null) ||
      cinemetaFallback?.backdropHeroUrl ||
      (resolvedImdbId ? `https://images.metahub.space/background/large/${resolvedImdbId}/img` : null)

    const nextPoster =
      cleanDraftPoster ||
      upgradeArtworkUrl(details.posterUrl, 'poster') ||
      cinemetaFallback?.posterUrl ||
      upgradeArtworkUrl(details.backdropCardUrl, 'poster') ||
      null
    const nextCard = cleanDraftCard || detailCard || (!cardNeedsLandscape ? draft.backdropCardUrl : null)
    const nextHero = cleanDraftHero || detailHero || (!heroNeedsLandscape ? draft.backdropHeroUrl : null)

    return {
      ...draft,
      source: hadCorruptedArt || force ? details.source || draft.source : draft.source,
      externalId:
        hadCorruptedArt || force
          ? details.externalId || resolvedImdbId || draft.externalId
          : draft.externalId || details.externalId || resolvedImdbId,
      originalLanguage:
        (force ? details.originalLanguage : draft.originalLanguage) || details.originalLanguage || '',
      releaseYear:
        (force ? details.releaseYear : draft.releaseYear) ||
        details.releaseYear ||
        cinemetaFallback?.releaseYear ||
        '',
      certification: (force ? details.certification : draft.certification) || details.certification || '',
      runtimeDisplay:
        (force ? details.runtimeDisplay : draft.runtimeDisplay) ||
        details.runtimeDisplay ||
        cinemetaFallback?.runtimeDisplay ||
        '',
      genres:
        !force && !hadCorruptedArt && Array.isArray(draft.genres) && draft.genres.length > 0 && draft.source !== 'manual'
          ? draft.genres
          : details.genres?.length
            ? details.genres
            : cinemetaFallback?.genres?.length
              ? cinemetaFallback.genres
              : draft.genres || [],
      cast:
        !force && Array.isArray(draft.cast) && draft.cast.length > 0
          ? draft.cast
          : details.cast?.length
            ? details.cast
            : cinemetaFallback?.cast || [],
      overview:
        !force && !hadCorruptedArt && draft.overview && draft.overview !== 'Personal archive entry.'
          ? draft.overview
          : details.overview || cinemetaFallback?.overview || draft.overview || '',
      tmdbRating: force
        ? details.tmdbRating ?? cinemetaFallback?.tmdbRating ?? draft.tmdbRating
        : draft.tmdbRating ?? details.tmdbRating ?? cinemetaFallback?.tmdbRating ?? null,
      posterUrl: nextPoster,
      backdropCardUrl: nextCard,
      backdropHeroUrl: nextHero,
    }
  } catch {
    return draft
  }
}
