import {
  createUserPlaylist,
  normalizeItem,
  parseBackupPayload,
  upsertVaultBatch,
} from './archiveRepository'
import {
  convertTenScaleToUserRating,
  migrateNumericRatingToTier,
  normalizeUserRating,
} from '../utils/ratings'

const TEXT_ENTRY_RE = /\.(csv|tsv|txt|json)$/i
const ISO_DATE_RE = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/
const US_DATE_RE = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/

export function normalizeMigrationTitleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function slugifyKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

function parseIsoDate(raw) {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''
  const iso = trimmed.slice(0, 10).match(ISO_DATE_RE)
  if (iso) {
    const [, y, m, d] = iso
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const us = trimmed.slice(0, 10).match(US_DATE_RE)
  if (us) {
    const [, m, d, y] = us
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const parsed = Date.parse(trimmed)
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10)
  }
  return ''
}

function parseTimestamp(raw, fallbackMs) {
  const iso = parseIsoDate(raw)
  if (iso) {
    const ts = Date.parse(`${iso}T12:00:00Z`)
    if (!Number.isNaN(ts)) return ts
  }
  const rawTs = Date.parse(String(raw || '').trim())
  if (!Number.isNaN(rawTs)) return rawTs
  return fallbackMs
}

export function mapFiveStarToTier(rawRating) {
  const num = Number(rawRating)
  if (!rawRating || Number.isNaN(num) || num <= 0) return null
  if (num >= 4.5) return 'perfect'
  if (num >= 3.5) return 'go_for_it'
  if (num >= 2.5) return 'timepass'
  return 'skip'
}

export function mapRatingToUserRating(rawRating, scaleHint = 'auto') {
  const str = String(rawRating || '').trim()
  if (!str) return null
  const num = Number(str.replace(/★/g, '').trim())
  if (Number.isNaN(num) || num <= 0) return null
  if (scaleHint === '5' || (scaleHint === 'auto' && num <= 5)) {
    return normalizeUserRating(num)
  }
  if (num > 10) {
    return convertTenScaleToUserRating(num / 10)
  }
  return convertTenScaleToUserRating(num)
}

export function mapRatingToTier(rawRating, scaleHint = 'auto') {
  const str = String(rawRating || '').trim()
  if (!str) return null
  const num = Number(str.replace(/★/g, '').trim())
  if (Number.isNaN(num) || num <= 0) return null
  if (scaleHint === '5' || (scaleHint === 'auto' && num <= 5)) {
    return mapFiveStarToTier(num)
  }
  if (num > 10) {
    return migrateNumericRatingToTier(num / 10)
  }
  return migrateNumericRatingToTier(num)
}

function extractLetterboxdSlug(uri) {
  const match = String(uri || '').match(/letterboxd\.com\/(?:[^/]+\/)?film\/([^/?#]+)/i)
  if (match) return slugifyKey(match[1])
  const shortMatch = String(uri || '').match(/boxd\.it\/([a-z0-9]+)/i)
  return shortMatch ? `boxd-${shortMatch[1].toLowerCase()}` : ''
}

/**
 * Pure-JS ZIP extractor using browser-native DecompressionStream('deflate-raw').
 * Reads the Central Directory so compressed sizes are always reliable.
 */
export async function extractZipTextEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  const minOffset = Math.max(0, bytes.length - 65557)
  let eocdOffset = -1
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Could not read ZIP archive (invalid End of Central Directory).')
  }

  const cdEntryCount = view.getUint16(eocdOffset + 10, true)
  const cdOffset = view.getUint32(eocdOffset + 16, true)

  const decoder = new TextDecoder('utf-8')
  const entries = []
  let cursor = cdOffset

  for (let idx = 0; idx < cdEntryCount && cursor + 46 <= bytes.length; idx += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break
    const method = view.getUint16(cursor + 10, true)
    const compressedSize = view.getUint32(cursor + 20, true)
    const nameLen = view.getUint16(cursor + 28, true)
    const extraLen = view.getUint16(cursor + 30, true)
    const commentLen = view.getUint16(cursor + 32, true)
    const localHeaderOffset = view.getUint32(cursor + 42, true)

    const filePath = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen))
    cursor += 46 + nameLen + extraLen + commentLen

    if (!filePath || filePath.endsWith('/') || filePath.startsWith('__MACOSX/')) continue
    if (!TEXT_ENTRY_RE.test(filePath)) continue
    if (localHeaderOffset + 30 > bytes.length) continue
    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue

    const localNameLen = view.getUint16(localHeaderOffset + 26, true)
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const dataEnd = Math.min(bytes.length, dataStart + compressedSize)
    const compressedSlice = bytes.subarray(dataStart, dataEnd)

    let rawBytes
    if (method === 0) {
      rawBytes = compressedSlice
    } else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('This browser cannot decompress ZIP files directly. Unzip first and upload CSVs.')
      }
      const ds = new DecompressionStream('deflate-raw')
      const decompressedStream = new Blob([compressedSlice]).stream().pipeThrough(ds)
      const buf = await new Response(decompressedStream).arrayBuffer()
      rawBytes = new Uint8Array(buf)
    } else {
      continue
    }

    entries.push({
      path: filePath.replace(/\\/g, '/'),
      text: decoder.decode(rawBytes),
    })
  }

  return entries
}

/**
 * RFC 4180 compliant CSV/TSV parser supporting quoted newlines and escaped quotes.
 */
export function parseDelimitedTable(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '')
  const firstLineEnd = text.search(/\r?\n/)
  const sampleLine = firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text
  const tabCount = (sampleLine.match(/\t/g) || []).length
  const commaCount = (sampleLine.match(/,/g) || []).length
  const delimiter = tabCount > commaCount ? '\t' : ','

  const rows = []
  let currentRow = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentCell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        currentCell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === delimiter) {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1
      currentRow.push(currentCell)
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ''
    } else if (ch === '\n') {
      currentRow.push(currentCell)
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow)
      }
      currentRow = []
      currentCell = ''
    } else {
      currentCell += ch
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell)
    if (currentRow.some((cell) => cell.trim() !== '')) {
      rows.push(currentRow)
    }
  }

  return rows
}

function rowsToObjects(rows, headerRowIndex = 0) {
  if (!Array.isArray(rows) || rows.length <= headerRowIndex) return []
  const headers = rows[headerRowIndex].map((h) => String(h || '').trim())
  const objects = []
  for (let i = headerRowIndex + 1; i < rows.length; i += 1) {
    const row = rows[i]
    if (!row || row.every((c) => !String(c || '').trim())) continue
    const obj = {}
    for (let j = 0; j < headers.length; j += 1) {
      const key = headers[j]
      if (key) obj[key] = String(row[j] ?? '').trim()
    }
    objects.push(obj)
  }
  return objects
}

function normalizeHeadersLower(headers) {
  return headers.map((h) => String(h || '').trim().toLowerCase())
}

function getField(row, candidates) {
  const keys = Object.keys(row)
  for (const cand of candidates) {
    const lowerCand = cand.toLowerCase()
    const match = keys.find((k) => k.toLowerCase() === lowerCand)
    if (match && row[match]) return row[match]
  }
  return ''
}

function buildDeterministicId(prefix, title, year, externalHint = '') {
  const hint = slugifyKey(externalHint)
  if (hint) return `${prefix}-${hint}`
  const titleSlug = slugifyKey(title) || 'title'
  return year ? `${prefix}-${titleSlug}-${year}` : `${prefix}-${titleSlug}`
}

function mergeTags(existingTags = [], rawTags) {
  const set = new Set(existingTags)
  const parts = String(rawTags || '')
    .split(/[,;|]/)
    .map((t) => t.trim())
    .filter(Boolean)
  for (const part of parts) {
    set.add(part)
  }
  return Array.from(set).slice(0, 10)
}

function isLetterboxdHeaderSet(headersLower) {
  return (
    headersLower.includes('letterboxd uri') ||
    (headersLower.includes('name') &&
      headersLower.includes('year') &&
      (headersLower.includes('watched date') ||
        headersLower.includes('rewatch') ||
        headersLower.includes('rating')))
  )
}

function isLetterboxdListRows(rows) {
  if (!Array.isArray(rows) || rows.length < 3) return false
  const firstCell = String(rows[0]?.[0] || '').toLowerCase()
  if (firstCell.includes('letterboxd list export')) return true
  const headerIdx = rows.findIndex((r) => {
    const low = normalizeHeadersLower(r)
    return low.includes('position') && low.includes('name') && low.includes('url')
  })
  return headerIdx >= 0
}

function parseLetterboxdListCsv(rows, path, defaultUnratedTier) {
  let listName = path
    .split('/')
    .pop()
    .replace(/\.csv$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()

  const metaHeaderIdx = rows.findIndex((r) => {
    const low = normalizeHeadersLower(r)
    return low.includes('name') && low.includes('url') && !low.includes('position')
  })
  if (metaHeaderIdx >= 0 && rows[metaHeaderIdx + 1]) {
    const metaObj = rowsToObjects(rows, metaHeaderIdx)[0]
    if (metaObj?.Name) listName = metaObj.Name.trim()
  }

  const itemsHeaderIdx = rows.findIndex((r) => {
    const low = normalizeHeadersLower(r)
    return low.includes('name') && (low.includes('position') || low.includes('year'))
  })
  if (itemsHeaderIdx < 0) return null

  const items = rowsToObjects(rows, itemsHeaderIdx)
    .map((row, idx) => {
      const title = getField(row, ['Name', 'Title'])
      if (!title) return null
      const releaseYear = getField(row, ['Year']).slice(0, 4)
      const uri = getField(row, ['URL', 'Letterboxd URI'])
      const slug = extractLetterboxdSlug(uri)
      const id = buildDeterministicId('lbx-movie', title, releaseYear, slug)
      return {
        id,
        source: 'letterboxd',
        externalId: slug || id,
        mediaType: 'movie',
        title,
        releaseYear,
        ratingTier: defaultUnratedTier,
        memoryNote: getField(row, ['Description', 'Notes']),
        addedAt: Date.now() - idx * 1000,
      }
    })
    .filter(Boolean)

  if (items.length === 0) return null
  return {
    id: `lbx-list-${slugifyKey(listName) || Date.now()}`,
    name: listName || 'Letterboxd List',
    section: 'cinema',
    items,
  }
}

function parseLetterboxdEntries(lbxFiles, defaultUnratedTier) {
  const archiveMap = new Map()
  const watchlistEntries = []
  const playlists = []
  const sources = new Set()

  const upsertWatchedRecord = (row, kind, indexOffset) => {
    const title = getField(row, ['Name', 'Title'])
    if (!title) return
    const releaseYear = getField(row, ['Year']).slice(0, 4)
    const uri = getField(row, ['Letterboxd URI', 'URL'])
    const slug = extractLetterboxdSlug(uri)
    const key = slug ? `slug:${slug}` : `ty:${normalizeMigrationTitleKey(title)}::${releaseYear}`

    const existing = archiveMap.get(key) || {
      id: buildDeterministicId('lbx-movie', title, releaseYear, slug),
      source: 'letterboxd',
      externalId: slug || `${normalizeMigrationTitleKey(title)}-${releaseYear}`,
      mediaType: 'movie',
      title,
      releaseYear,
      ratingTier: defaultUnratedTier,
      userRating: null,
      hasExplicitRating: false,
      memoryNote: '',
      customTags: [],
      dateWatched: '',
      addedAt: Date.now() - indexOffset * 1000,
      isFavorite: false,
    }

    const rawRating = getField(row, ['Rating'])
    const mappedTier = mapFiveStarToTier(rawRating)
    const mappedUserRating = normalizeUserRating(rawRating)
    if (mappedTier) {
      existing.ratingTier = mappedTier
      existing.userRating = mappedUserRating
      existing.hasExplicitRating = true
    }

    const watchedDate = parseIsoDate(getField(row, ['Watched Date', 'Date']))
    if (watchedDate && (!existing.dateWatched || watchedDate > existing.dateWatched)) {
      existing.dateWatched = watchedDate
      existing.addedAt = parseTimestamp(watchedDate, existing.addedAt)
    } else if (!existing.dateWatched) {
      const loggedDate = getField(row, ['Date'])
      if (loggedDate) {
        existing.addedAt = parseTimestamp(loggedDate, existing.addedAt)
      }
    }

    const review = getField(row, ['Review'])
    if (review) {
      existing.memoryNote = existing.memoryNote
        ? existing.memoryNote.includes(review)
          ? existing.memoryNote
          : `${existing.memoryNote}\n\n${review}`
        : review
    }

    const rawTags = getField(row, ['Tags'])
    if (rawTags) {
      existing.customTags = mergeTags(existing.customTags, rawTags)
    }

    if (kind === 'likes') {
      existing.isFavorite = true
    }

    archiveMap.set(key, existing)
  }

  for (const file of lbxFiles) {
    const lowerPath = file.path.toLowerCase()
    const baseName = lowerPath.split('/').pop() || ''

    if (lowerPath.includes('/lists/') || isLetterboxdListRows(file.rows)) {
      const list = parseLetterboxdListCsv(file.rows, file.path, defaultUnratedTier)
      if (list) {
        playlists.push(list)
        sources.add('Letterboxd Lists')
      }
      continue
    }

    const objects = rowsToObjects(file.rows, 0)
    if (baseName === 'watchlist.csv' || lowerPath.endsWith('/watchlist.csv')) {
      sources.add('Letterboxd Watchlist')
      objects.forEach((row, idx) => {
        const title = getField(row, ['Name', 'Title'])
        if (!title) return
        const releaseYear = getField(row, ['Year']).slice(0, 4)
        const uri = getField(row, ['Letterboxd URI', 'URL'])
        const slug = extractLetterboxdSlug(uri)
        const key = slug ? `slug:${slug}` : `ty:${normalizeMigrationTitleKey(title)}::${releaseYear}`
        watchlistEntries.push({
          key,
          item: {
            id: buildDeterministicId('lbx-bucket', title, releaseYear, slug),
            source: 'letterboxd',
            externalId: slug || `${normalizeMigrationTitleKey(title)}-${releaseYear}`,
            mediaType: 'movie',
            title,
            releaseYear,
            ratingTier: 'go_for_it',
            addedAt: parseTimestamp(getField(row, ['Date']), Date.now() - idx * 1000),
          },
        })
      })
      continue
    }

    if (lowerPath.includes('likes/films') || baseName === 'films.csv') {
      sources.add('Letterboxd Likes')
      objects.forEach((row, idx) => upsertWatchedRecord(row, 'likes', idx))
      continue
    }

    if (baseName.includes('review')) {
      sources.add('Letterboxd Reviews')
      objects.forEach((row, idx) => upsertWatchedRecord(row, 'reviews', idx))
    } else if (baseName.includes('diary')) {
      sources.add('Letterboxd Diary')
      objects.forEach((row, idx) => upsertWatchedRecord(row, 'diary', idx))
    } else if (baseName.includes('rating')) {
      sources.add('Letterboxd Ratings')
      objects.forEach((row, idx) => upsertWatchedRecord(row, 'ratings', idx))
    } else {
      sources.add('Letterboxd Watched')
      objects.forEach((row, idx) => upsertWatchedRecord(row, 'watched', idx))
    }
  }

  const cinemaArchive = Array.from(archiveMap.values()).map(
    ({ hasExplicitRating: _unused, ...rest }) => normalizeItem(rest, 'movie')
  )
  const watchedKeys = new Set(archiveMap.keys())
  const cinemaBucket = watchlistEntries
    .filter((entry) => !watchedKeys.has(entry.key))
    .map((entry) => normalizeItem(entry.item, 'movie'))

  return {
    cinemaArchive,
    cinemaBucket,
    gamesArchive: [],
    gamesBucket: [],
    playlists,
    sources: Array.from(sources),
  }
}

function parseImdbCsv(rows, path, defaultUnratedTier) {
  const objects = rowsToObjects(rows, 0)
  const lowerPath = path.toLowerCase()
  const cinemaArchive = []
  const cinemaBucket = []
  const gamesArchive = []
  const gamesBucket = []

  objects.forEach((row, idx) => {
    const title = getField(row, ['Title', 'Original Title', 'Name'])
    if (!title) return

    const imdbId = getField(row, ['Const']).trim()
    const validImdb = /^tt\d+$/i.test(imdbId) ? imdbId : ''
    const titleType = getField(row, ['Title Type']).toLowerCase()
    const isGame = titleType.includes('game')
    const isTv =
      titleType.includes('tv') || titleType.includes('series') || titleType.includes('mini')
    const mediaType = isGame ? 'game' : isTv ? 'tv' : 'movie'

    const releaseYear = getField(row, ['Year']).slice(0, 4)
    const yourRating = getField(row, ['Your Rating', 'Rating'])
    const dateRated = parseIsoDate(getField(row, ['Date Rated', 'Created', 'Modified']))
    const isWatchlist =
      lowerPath.includes('watchlist') || (!yourRating && !getField(row, ['Date Rated']))

    const runtimeNum = Number(getField(row, ['Runtime (mins)']))
    const runtimeDisplay =
      !isGame && runtimeNum > 0
        ? runtimeNum >= 60
          ? `${Math.floor(runtimeNum / 60)}h ${runtimeNum % 60}m`.replace(' 0m', '')
          : `${runtimeNum}m`
        : ''

    const genres = getField(row, ['Genres'])
      .split(',')
      .map((g) => g.trim())
      .filter(Boolean)
      .slice(0, 4)

    const cast = getField(row, ['Directors'])
      .split(',')
      .map((d) => d.trim())
      .filter(Boolean)
      .slice(0, 3)

    const imdbScore = Number(getField(row, ['IMDb Rating']))
    const tmdbRating = !Number.isNaN(imdbScore) && imdbScore > 0 ? imdbScore : null

    const mappedTier = yourRating
      ? migrateNumericRatingToTier(yourRating)
      : defaultUnratedTier
    const mappedUserRating = yourRating ? convertTenScaleToUserRating(yourRating) : null

    const item = normalizeItem(
      {
        id: validImdb
          ? `imdb-${mediaType}-${validImdb}`
          : buildDeterministicId(`imdb-${mediaType}`, title, releaseYear),
        source: validImdb ? 'imdb-public' : 'imdb-csv',
        externalId: validImdb || buildDeterministicId('imdb', title, releaseYear),
        mediaType,
        title,
        releaseYear,
        runtimeDisplay,
        genres,
        cast,
        tmdbRating,
        ratingTier: mappedTier,
        userRating: isWatchlist ? null : mappedUserRating,
        dateWatched: isWatchlist ? '' : dateRated,
        addedAt: parseTimestamp(dateRated || getField(row, ['Created']), Date.now() - idx * 1000),
        posterUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/poster/large/${validImdb}/img`
            : null,
        backdropCardUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/background/medium/${validImdb}/img`
            : null,
        backdropHeroUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/background/large/${validImdb}/img`
            : null,
      },
      mediaType
    )

    if (isGame) {
      if (isWatchlist) gamesBucket.push(item)
      else gamesArchive.push(item)
    } else if (isWatchlist) {
      cinemaBucket.push(item)
    } else {
      cinemaArchive.push(item)
    }
  })

  return {
    cinemaArchive,
    cinemaBucket,
    gamesArchive,
    gamesBucket,
    playlists: [],
    sources: [lowerPath.includes('watchlist') ? 'IMDb Watchlist CSV' : 'IMDb Export CSV'],
  }
}

function parseGenericCsv(rows, path, defaultUnratedTier) {
  const objects = rowsToObjects(rows, 0)
  const lowerPath = path.toLowerCase()
  const headersLower = normalizeHeadersLower(rows[0] || [])

  // Detect rating scale across rows (5-star vs 10-point vs 100-point)
  let maxRating = 0
  for (const row of objects) {
    const val = Number(
      String(getField(row, ['Rating', 'Your Rating', 'Score', 'Stars', 'My Rating']) || '').replace(
        /★/g,
        ''
      )
    )
    if (!Number.isNaN(val) && val > maxRating) maxRating = val
  }
  const scaleHint = maxRating > 5 ? '10' : '5'

  const fileLooksLikeGames =
    lowerPath.includes('game') ||
    lowerPath.includes('backloggd') ||
    lowerPath.includes('steam') ||
    headersLower.includes('game') ||
    headersLower.includes('platform') ||
    headersLower.includes('platforms') ||
    headersLower.includes('developer') ||
    headersLower.includes('developers') ||
    headersLower.includes('esrb') ||
    headersLower.includes('playtime') ||
    headersLower.includes('appid') ||
    headersLower.includes('steam app id')

  const cinemaArchive = []
  const cinemaBucket = []
  const gamesArchive = []
  const gamesBucket = []

  objects.forEach((row, idx) => {
    const title = getField(row, [
      'Title',
      'Name',
      'Game',
      'Film',
      'Movie',
      'Show',
      'Series',
    ])
    if (!title) return

    const rawType = getField(row, ['Type', 'Media Type', 'MediaType', 'Category']).toLowerCase()
    const isGame = fileLooksLikeGames || rawType.includes('game')
    const isTv = rawType.includes('tv') || rawType.includes('show') || rawType.includes('series')
    const mediaType = isGame ? 'game' : isTv ? 'tv' : 'movie'

    const rawYear = getField(row, ['Year', 'Release Year', 'Release Date', 'Released'])
    const yearMatch = rawYear.match(/\b(19\d\d|20[0-3]\d)\b/)
    const releaseYear = yearMatch ? yearMatch[1] : ''

    const rawRating = getField(row, ['Rating', 'Your Rating', 'Score', 'Stars', 'My Rating'])
    const rawStatus = getField(row, ['Status', 'List', 'Bucket', 'Shelf']).toLowerCase()
    const isBucket =
      (/\b(watchlist|backlog|wishlist)\b/.test(lowerPath) && !rawRating && !/\b(played|completed|watched|finished)\b/.test(rawStatus)) ||
      /\b(watchlist|plan|backlog|wishlist|want|queue|to watch|to play)\b/.test(rawStatus)

    const ratingTier = mapRatingToTier(rawRating, scaleHint) || defaultUnratedTier
    const userRating = isBucket ? null : mapRatingToUserRating(rawRating, scaleHint)

    const imdbId = getField(row, ['IMDb ID', 'IMDB', 'Const'])
    const validImdb = /^tt\d+$/i.test(imdbId) ? imdbId : ''
    const tmdbId = getField(row, ['TMDB ID', 'TMDB'])
    const steamId = getField(row, ['Steam App ID', 'SteamID', 'AppID', 'Steam AppID'])

    const dateWatched = isBucket
      ? ''
      : parseIsoDate(getField(row, ['Watched Date', 'Date Watched', 'Date Rated', 'Date', 'Completed', 'Played Date']))

    const platforms = getField(row, ['Platforms', 'Platform'])
      .split(/[,;|]/)
      .map((p) => p.trim())
      .filter(Boolean)

    const genres = getField(row, ['Genres', 'Genre'])
      .split(/[,;|]/)
      .map((g) => g.trim())
      .filter(Boolean)
      .slice(0, 4)

    const cast = getField(row, isGame ? ['Developers', 'Developer', 'Studio', 'Cast'] : ['Cast', 'Directors', 'Director'])
      .split(/[,;|]/)
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 4)

    const certification = getField(row, ['ESRB', 'Certification', 'Age Rating']).trim().toUpperCase()
    const runtimeDisplay = getField(row, isGame ? ['Playtime', 'Hours', 'Runtime'] : ['Runtime', 'Duration']).trim()

    const item = normalizeItem(
      {
        id: validImdb
          ? `imdb-${mediaType}-${validImdb}`
          : steamId
            ? `steam-game-${steamId}`
            : buildDeterministicId(`import-${mediaType}`, title, releaseYear),
        source: validImdb
          ? 'imdb-public'
          : tmdbId
            ? 'tmdb'
            : steamId
              ? 'steam'
              : 'imported',
        externalId: validImdb || tmdbId || steamId || buildDeterministicId('imp', title, releaseYear),
        mediaType,
        title,
        releaseYear,
        certification,
        runtimeDisplay,
        platforms,
        genres,
        cast,
        ratingTier,
        userRating,
        memoryNote: getField(row, ['Review', 'Notes', 'Memory Note', 'Comment', 'Comments']),
        customTags: mergeTags([], getField(row, ['Tags', 'Tag'])),
        dateWatched,
        addedAt: parseTimestamp(dateWatched || getField(row, ['Date']), Date.now() - idx * 1000),
        posterUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/poster/large/${validImdb}/img`
            : steamId
              ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_600x900_2x.jpg`
              : null,
        backdropCardUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/background/medium/${validImdb}/img`
            : steamId
              ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamId}/capsule_616x353.jpg`
              : null,
        backdropHeroUrl:
          !isGame && validImdb
            ? `https://images.metahub.space/background/large/${validImdb}/img`
            : steamId
              ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamId}/library_hero.jpg`
              : null,
      },
      mediaType
    )

    if (isGame) {
      if (isBucket) gamesBucket.push(item)
      else gamesArchive.push(item)
    } else if (isBucket) {
      cinemaBucket.push(item)
    } else {
      cinemaArchive.push(item)
    }
  })

  return {
    cinemaArchive,
    cinemaBucket,
    gamesArchive,
    gamesBucket,
    playlists: [],
    sources: [fileLooksLikeGames ? 'Games CSV Import' : 'CSV / List Import'],
  }
}

export async function parseMigrationFiles(fileList, { defaultUnratedTier = 'go_for_it' } = {}) {
  const files = Array.from(fileList || [])
  if (files.length === 0) {
    throw new Error('Select at least one ZIP, CSV, or JSON export file.')
  }

  const rawTextFiles = []
  for (const file of files) {
    const lowerName = (file.name || '').toLowerCase()
    if (lowerName.endsWith('.zip')) {
      const buf = await file.arrayBuffer()
      const extracted = await extractZipTextEntries(buf)
      rawTextFiles.push(...extracted)
    } else {
      rawTextFiles.push({
        path: file.name || 'import.csv',
        text: await file.text(),
      })
    }
  }

  const letterboxdFiles = []
  const otherBuckets = {
    cinemaArchive: [],
    cinemaBucket: [],
    gamesArchive: [],
    gamesBucket: [],
    playlists: [],
    sources: new Set(),
  }

  for (const entry of rawTextFiles) {
    const lowerPath = entry.path.toLowerCase()
    if (lowerPath.endsWith('.json')) {
      try {
        const parsedBackup = parseBackupPayload(entry.text)
        if (parsedBackup.cinema) otherBuckets.cinemaArchive.push(...parsedBackup.cinema)
        if (parsedBackup.games) otherBuckets.gamesArchive.push(...parsedBackup.games)
        if (parsedBackup.bucketList) otherBuckets.cinemaBucket.push(...parsedBackup.bucketList)
        if (parsedBackup.gamesBucketList) otherBuckets.gamesBucket.push(...parsedBackup.gamesBucketList)
        otherBuckets.sources.add('DeepCut JSON')
      } catch {
        // Ignore unrecognized JSON files inside ZIPs (e.g., profile metadata)
      }
      continue
    }

    const rows = parseDelimitedTable(entry.text)
    if (rows.length < 2) continue
    const headersLower = normalizeHeadersLower(rows[0] || [])

    if (headersLower.includes('const') && headersLower.includes('title type')) {
      const imdbRes = parseImdbCsv(rows, entry.path, defaultUnratedTier)
      otherBuckets.cinemaArchive.push(...imdbRes.cinemaArchive)
      otherBuckets.cinemaBucket.push(...imdbRes.cinemaBucket)
      otherBuckets.gamesArchive.push(...imdbRes.gamesArchive)
      otherBuckets.gamesBucket.push(...imdbRes.gamesBucket)
      imdbRes.sources.forEach((s) => otherBuckets.sources.add(s))
      continue
    }

    if (
      lowerPath.includes('letterboxd') ||
      isLetterboxdHeaderSet(headersLower) ||
      isLetterboxdListRows(rows)
    ) {
      letterboxdFiles.push({ path: entry.path, rows })
      continue
    }

    const genericRes = parseGenericCsv(rows, entry.path, defaultUnratedTier)
    otherBuckets.cinemaArchive.push(...genericRes.cinemaArchive)
    otherBuckets.cinemaBucket.push(...genericRes.cinemaBucket)
    otherBuckets.gamesArchive.push(...genericRes.gamesArchive)
    otherBuckets.gamesBucket.push(...genericRes.gamesBucket)
    genericRes.sources.forEach((s) => otherBuckets.sources.add(s))
  }

  const lbxResult =
    letterboxdFiles.length > 0
      ? parseLetterboxdEntries(letterboxdFiles, defaultUnratedTier)
      : {
          cinemaArchive: [],
          cinemaBucket: [],
          gamesArchive: [],
          gamesBucket: [],
          playlists: [],
          sources: [],
        }

  const cinemaArchive = dedupeItems([...lbxResult.cinemaArchive, ...otherBuckets.cinemaArchive])
  const cinemaBucket = dedupeItems([...lbxResult.cinemaBucket, ...otherBuckets.cinemaBucket])
  const gamesArchive = dedupeItems([...lbxResult.gamesArchive, ...otherBuckets.gamesArchive])
  const gamesBucket = dedupeItems([...lbxResult.gamesBucket, ...otherBuckets.gamesBucket])
  const playlists = [...lbxResult.playlists, ...otherBuckets.playlists]
  const sources = Array.from(new Set([...lbxResult.sources, ...otherBuckets.sources]))

  if (
    cinemaArchive.length === 0 &&
    cinemaBucket.length === 0 &&
    gamesArchive.length === 0 &&
    gamesBucket.length === 0 &&
    playlists.length === 0
  ) {
    throw new Error(
      'No recognizable titles were found. Upload a Letterboxd .zip/.csv export, IMDb CSV, or title list CSV.'
    )
  }

  return {
    cinemaArchive,
    cinemaBucket,
    gamesArchive,
    gamesBucket,
    playlists,
    sources,
  }
}

function getItemMatchKeys(item) {
  const keys = []
  if (item.id) keys.push(`id:${item.id}`)
  if (item.externalId) {
    keys.push(`ext:${item.source || ''}:${item.mediaType || 'movie'}:${item.externalId}`)
  }
  const t = normalizeMigrationTitleKey(item.title)
  const y = String(item.releaseYear || '').trim()
  if (t && y) keys.push(`ty:${t}::${y}::${item.mediaType || 'movie'}`)
  if (t) keys.push(`t:${t}::${item.mediaType || 'movie'}`)
  return keys
}

function dedupeItems(items) {
  const seen = new Set()
  const result = []
  for (const item of items) {
    const keys = getItemMatchKeys(item)
    if (keys.some((k) => seen.has(k))) continue
    keys.forEach((k) => seen.add(k))
    result.push(item)
  }
  return result
}

export function extractLetterboxdUsername(rawInput) {
  const trimmed = String(rawInput || '').trim()
  if (!trimmed) return ''
  const urlMatch = trimmed.match(/letterboxd\.com\/([a-z0-9_.-]+)/i)
  if (urlMatch) return urlMatch[1].replace(/^@/, '')
  return trimmed.replace(/^@/, '').replace(/[^a-z0-9_.-]/gi, '')
}

function extractXmlTag(block, tagName) {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = block.match(new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i'))
  if (!match) return ''
  return match[1]
    .replace(/^<!\[CDATA\[/, '')
    .replace(/\]\]>$/, '')
    .trim()
}

function cleanLetterboxdRssReview(descHtml) {
  if (!descHtml) return ''
  const withoutImg = descHtml.replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, '')
  const paragraphs = Array.from(withoutImg.matchAll(/<p>([\s\S]*?)<\/p>/gi))
    .map((m) =>
      m[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#0*39;|&apos;/g, "'")
        .trim()
    )
    .filter((p) => p && !/^Watched on\s+/i.test(p))
  return paragraphs.join('\n\n').trim()
}

export async function fetchLetterboxdRssImport(
  usernameInput,
  { defaultUnratedTier = 'go_for_it' } = {}
) {
  const username = extractLetterboxdUsername(usernameInput)
  if (!username) {
    throw new Error('Enter a valid Letterboxd username or profile URL.')
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 9000)
  let xmlText = ''
  try {
    const res = await fetch(`/api/letterboxd/${encodeURIComponent(username)}/rss/`, {
      signal: controller.signal,
    })
    if (res.status === 404) {
      throw new Error(`Letterboxd user "${username}" was not found.`)
    }
    if (!res.ok) {
      throw new Error(`Letterboxd RSS returned HTTP ${res.status}. Try uploading your .zip export instead.`)
    }
    xmlText = await res.text()
  } finally {
    clearTimeout(timer)
  }

  const itemBlocks = Array.from(xmlText.matchAll(/<item>([\s\S]*?)<\/item>/gi)).map((m) => m[1])
  if (itemBlocks.length === 0) {
    throw new Error(`No public diary entries found for "${username}". Upload your Letterboxd .zip export for full history.`)
  }

  const items = []
  itemBlocks.forEach((block, idx) => {
    const title = extractXmlTag(block, 'letterboxd:filmTitle')
    if (!title) return
    const releaseYear = extractXmlTag(block, 'letterboxd:filmYear').slice(0, 4)
    const ratingRaw = extractXmlTag(block, 'letterboxd:memberRating')
    const liked = extractXmlTag(block, 'letterboxd:memberLike').toLowerCase() === 'yes'
    const watchedDate = parseIsoDate(extractXmlTag(block, 'letterboxd:watchedDate'))
    const tmdbId = extractXmlTag(block, 'tmdb:movieId')
    const link = extractXmlTag(block, 'link')
    const slug = extractLetterboxdSlug(link)
    const pubDate = extractXmlTag(block, 'pubDate')
    const review = cleanLetterboxdRssReview(extractXmlTag(block, 'description'))

    items.push(
      normalizeItem(
        {
          id: tmdbId
            ? `tmdb-movie-${tmdbId}`
            : buildDeterministicId('lbx-movie', title, releaseYear, slug),
          source: tmdbId ? 'tmdb' : 'letterboxd',
          externalId: tmdbId || slug || buildDeterministicId('lbx', title, releaseYear),
          mediaType: 'movie',
          title,
          releaseYear,
          ratingTier: mapFiveStarToTier(ratingRaw) || defaultUnratedTier,
          userRating: normalizeUserRating(ratingRaw),
          memoryNote: review,
          dateWatched: watchedDate,
          addedAt: parseTimestamp(watchedDate || pubDate, Date.now() - idx * 1000),
          isFavorite: liked,
        },
        'movie'
      )
    )
  })

  return {
    cinemaArchive: dedupeItems(items),
    cinemaBucket: [],
    gamesArchive: [],
    gamesBucket: [],
    playlists: [],
    sources: [`Letterboxd @${username} (Recent RSS)`],
  }
}

export function partitionMigrationAgainstExisting(
  parsed,
  { archive = [], gamesArchive = [], bucketList = [], gamesBucketList = [] }
) {
  const buildKeyMap = (list) => {
    const map = new Map()
    for (const item of list) {
      for (const k of getItemMatchKeys(item)) {
        if (!map.has(k)) map.set(k, item)
      }
    }
    return map
  }

  const partition = (incoming, existingMap) => {
    const fresh = []
    const duplicates = []
    for (const item of incoming) {
      let matched = null
      for (const k of getItemMatchKeys(item)) {
        if (existingMap.has(k)) {
          matched = existingMap.get(k)
          break
        }
      }
      if (matched) {
        duplicates.push({
          incoming: item,
          existing: matched,
          merged: normalizeItem(
            {
              ...matched,
              ratingTier: item.ratingTier || matched.ratingTier,
              userRating: item.userRating ?? matched.userRating ?? null,
              memoryNote: item.memoryNote || matched.memoryNote,
              dateWatched: item.dateWatched || matched.dateWatched,
              isFavorite: matched.isFavorite || item.isFavorite,
              customTags: Array.from(
                new Set([...(matched.customTags || []), ...(item.customTags || [])])
              ),
            },
            matched.mediaType
          ),
        })
      } else {
        fresh.push(item)
      }
    }
    return { fresh, duplicates }
  }

  return {
    cinemaArchive: partition(parsed.cinemaArchive, buildKeyMap(archive)),
    cinemaBucket: partition(parsed.cinemaBucket, buildKeyMap([...archive, ...bucketList])),
    gamesArchive: partition(parsed.gamesArchive, buildKeyMap(gamesArchive)),
    gamesBucket: partition(parsed.gamesBucket, buildKeyMap([...gamesArchive, ...gamesBucketList])),
  }
}

async function upsertInChunks(section, listType, userId, items, onChunkProgress) {
  const CHUNK_SIZE = 100
  const saved = []
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    const chunk = items.slice(i, i + CHUNK_SIZE)
    const res = await upsertVaultBatch(section, listType, userId, chunk)
    saved.push(...res)
    onChunkProgress?.(chunk.length)
  }
  return saved
}

export async function executeVaultMigration({
  userId,
  parsed,
  partitioned,
  existingItems,
  duplicateMode = 'skip',
  selectedPlaylistIds = [],
  onProgress,
}) {
  const pickList = (part) =>
    duplicateMode === 'merge'
      ? [...part.fresh, ...part.duplicates.map((d) => d.merged)]
      : part.fresh

  const cinemaToSave = pickList(partitioned.cinemaArchive)
  const cinemaBucketToSave = pickList(partitioned.cinemaBucket)
  const gamesToSave = pickList(partitioned.gamesArchive)
  const gamesBucketToSave = pickList(partitioned.gamesBucket)

  const selectedLists = (parsed.playlists || []).filter((pl) => selectedPlaylistIds.includes(pl.id))
  const totalSteps =
    cinemaToSave.length +
    cinemaBucketToSave.length +
    gamesToSave.length +
    gamesBucketToSave.length +
    selectedLists.length

  let completed = 0
  const report = (phase) => {
    onProgress?.({ phase, done: completed, total: Math.max(1, totalSteps) })
  }
  const advance = (delta, phase) => {
    completed += delta
    report(phase)
  }

  report('Transferring Cinema archive…')
  const savedCinema = await upsertInChunks('cinema', 'archive', userId, cinemaToSave, (n) =>
    advance(n, 'Transferring Cinema archive…')
  )

  report('Transferring Cinema watchlist…')
  const savedCinemaBucket = await upsertInChunks(
    'cinema',
    'bucket_list',
    userId,
    cinemaBucketToSave,
    (n) => advance(n, 'Transferring Cinema watchlist…')
  )

  report('Transferring Games archive…')
  const savedGames = await upsertInChunks('games', 'archive', userId, gamesToSave, (n) =>
    advance(n, 'Transferring Games archive…')
  )

  report('Transferring Games backlog…')
  const savedGamesBucket = await upsertInChunks(
    'games',
    'bucket_list',
    userId,
    gamesBucketToSave,
    (n) => advance(n, 'Transferring Games backlog…')
  )

  // Map all known cinema items by match key so imported playlists link cleanly to archive entries
  const allCinema = [...(existingItems?.archive || []), ...savedCinema]
  const lookup = new Map()
  for (const item of allCinema) {
    for (const k of getItemMatchKeys(item)) {
      if (!lookup.has(k)) lookup.set(k, item.id)
    }
  }

  const createdPlaylists = []
  const missingPlaylistItems = []
  for (const list of selectedLists) {
    const resolvedIds = []
    for (const rawEntry of list.items) {
      let existingId = null
      for (const k of getItemMatchKeys(rawEntry)) {
        if (lookup.has(k)) {
          existingId = lookup.get(k)
          break
        }
      }
      if (existingId) {
        resolvedIds.push(existingId)
      } else {
        const normalized = normalizeItem(rawEntry, 'movie')
        missingPlaylistItems.push(normalized)
        for (const k of getItemMatchKeys(normalized)) {
          lookup.set(k, normalized.id)
        }
        resolvedIds.push(normalized.id)
      }
    }
    if (missingPlaylistItems.length > 0) {
      const extraSaved = await upsertInChunks(
        'cinema',
        'archive',
        userId,
        missingPlaylistItems.splice(0, missingPlaylistItems.length)
      )
      savedCinema.push(...extraSaved)
    }
    if (resolvedIds.length > 0) {
      const created = await createUserPlaylist(userId, {
        section: 'cinema',
        name: list.name,
        itemIds: resolvedIds,
      })
      createdPlaylists.push(created)
    }
    advance(1, `Creating playlist "${list.name}"…`)
  }

  return {
    savedCinema,
    savedCinemaBucket,
    savedGames,
    savedGamesBucket,
    createdPlaylists,
  }
}
