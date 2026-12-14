import { normalizeLanguageCode } from '../utils/languages'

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
        posterUrl: buildTmdbImage(entry.poster_path, 'w500'),
        backdropCardUrl: buildTmdbImage(entry.backdrop_path, 'w780'),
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
  const sparql = `SELECT ?mpa WHERE { ?item wdt:P345 "${imdbId}" . ?item wdt:P1657 ?mpa . } LIMIT 1`
  const url = `${WIKIDATA_SPARQL_URL}?format=json&query=${encodeURIComponent(sparql)}`
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    const response = await fetch(url, {
      headers: { Accept: 'application/sparql-results+json' },
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!response.ok) return ''
    const json = await response.json()
    const qid = json?.results?.bindings?.[0]?.mpa?.value?.split('/').pop()
    return (qid && WIKIDATA_MPA_QIDS[qid]) || ''
  } catch {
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
    posterUrl: buildTmdbImage(data.poster_path, 'w500'),
    backdropCardUrl: buildTmdbImage(backdropPath, 'w780'),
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
    backdropCardUrl: poster,
    backdropHeroUrl: poster,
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
      const hdPoster = entry.i.imageUrl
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
        posterUrl: hdPoster,
        backdropCardUrl: hdPoster,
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
      const posterUrl = page.thumbnail?.source || page.original?.source || null
      return {
        uid: `wiki-movie-${page.pageid}`,
        source: 'wikipedia',
        externalId: page.pageid,
        mediaType: 'movie',
        title: cleanTitle,
        releaseYear: yearMatch ? yearMatch[1] : '',
        overview: page.extract ? page.extract.split('\n')[0] : '',
        posterUrl,
        backdropCardUrl: posterUrl,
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
    backdropCardUrl: bgImage || posterImage,
    backdropHeroUrl: bgImage || posterImage,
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
      const backdropUrl = entry.bannerImage || posterUrl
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
  const [imdbRes, tvRes, animeRes] = await Promise.allSettled([
    searchImdbPublic(query),
    searchTvMaze(query),
    searchAniList(query),
  ])
  let movies =
    imdbRes.status === 'fulfilled'
      ? imdbRes.value.filter((item) => item.mediaType === 'movie')
      : []
  const shows = tvRes.status === 'fulfilled' ? tvRes.value : []
  const anime = animeRes.status === 'fulfilled' ? animeRes.value.slice(0, 3) : []

  if (movies.length === 0) {
    try {
      movies = await searchWikipediaMovies(query)
    } catch {
      movies = []
    }
  }

  const combined = []
  const maxLen = Math.max(movies.length, shows.length, anime.length)
  for (let i = 0; i < maxLen; i += 1) {
    if (movies[i]) combined.push(movies[i])
    if (shows[i]) combined.push(shows[i])
    if (anime[i]) combined.push(anime[i])
  }
  return combined
}

export async function searchTitles(query, settings, scope = 'all') {
  if (scope === 'anime') {
    const results = await searchAniList(query)
    return { provider: 'anilist', results }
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
    return {
      id: previewItem.uid,
      source: 'anilist',
      externalId: previewItem.externalId,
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
      backdropCardUrl: previewItem.backdropCardUrl || previewItem.posterUrl,
      backdropHeroUrl: previewItem.backdropHeroUrl || previewItem.posterUrl,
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
    const wiki = await fetchWikipediaSummary(previewItem.title, previewItem.releaseYear).catch(
      () => ({ summary: '', wikidataId: '' })
    )
    const wd = await fetchWikidataEntityMetadata(wiki.wikidataId, previewItem.externalId)
    return {
      id: previewItem.uid,
      source: 'imdb-public',
      externalId: previewItem.externalId,
      mediaType: previewItem.mediaType || 'movie',
      originalLanguage: wd.originalLanguage || previewItem.originalLanguage || '',
      title: previewItem.title,
      releaseYear: previewItem.releaseYear || '',
      certification: wd.certification || '',
      runtimeDisplay: wd.runtimeDisplay || '',
      genres: wd.genres || [],
      overview: wiki.summary || previewItem.overview || 'No synopsis available.',
      tmdbRating: null,
      cast: Array.isArray(previewItem.cast) ? previewItem.cast : [],
      posterUrl: previewItem.posterUrl,
      backdropCardUrl: previewItem.posterUrl,
      backdropHeroUrl: previewItem.posterUrl,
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
    backdropCardUrl: previewItem.posterUrl,
    backdropHeroUrl: previewItem.posterUrl,
  }
}

export async function enrichTitleMetadata(draft, settings) {
  const title = String(draft?.title || '').trim()
  if (!title) return draft

  const scope =
    draft.source === 'anilist' ||
    (draft.genres || []).some((g) => g.toLowerCase() === 'anime')
      ? 'anime'
      : 'all'

  try {
    const searchRes = await searchTitles(title, settings, scope)
    const candidates = Array.isArray(searchRes?.results) ? searchRes.results : []
    if (candidates.length === 0) return draft

    const targetTitle = title.toLowerCase()
    const targetYear = String(draft.releaseYear || '').trim()

    const bestMatch =
      candidates.find(
        (c) =>
          c.title.toLowerCase() === targetTitle &&
          (!targetYear || c.releaseYear === targetYear) &&
          c.posterUrl
      ) ||
      candidates.find((c) => c.title.toLowerCase() === targetTitle && c.posterUrl) ||
      candidates.find((c) => c.mediaType === draft.mediaType && c.posterUrl) ||
      candidates.find((c) => c.posterUrl) ||
      candidates[0]

    const details = await fetchTitleDetails(bestMatch, settings)

    return {
      ...draft,
      externalId: draft.externalId || details.externalId,
      originalLanguage: draft.originalLanguage || details.originalLanguage || '',
      releaseYear: draft.releaseYear || details.releaseYear || '',
      certification: draft.certification || details.certification || '',
      runtimeDisplay: draft.runtimeDisplay || details.runtimeDisplay || '',
      genres:
        Array.isArray(draft.genres) && draft.genres.length > 0 && draft.source !== 'manual'
          ? draft.genres
          : details.genres?.length
            ? details.genres
            : draft.genres || [],
      cast:
        Array.isArray(draft.cast) && draft.cast.length > 0
          ? draft.cast
          : details.cast || [],
      overview:
        draft.overview && draft.overview !== 'Personal archive entry.'
          ? draft.overview
          : details.overview || draft.overview || '',
      tmdbRating: draft.tmdbRating ?? details.tmdbRating ?? null,
      posterUrl: draft.posterUrl || details.posterUrl || details.backdropCardUrl || null,
      backdropCardUrl:
        draft.backdropCardUrl || details.backdropCardUrl || details.posterUrl || draft.posterUrl || null,
      backdropHeroUrl:
        draft.backdropHeroUrl || details.backdropHeroUrl || details.posterUrl || draft.posterUrl || null,
    }
  } catch {
    return draft
  }
}
