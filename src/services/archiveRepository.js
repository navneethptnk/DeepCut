import { getRatingTier, migrateNumericRatingToTier } from '../utils/ratings'

const ARCHIVE_STORAGE_KEY = 'deepcut.archive.v1'
const GAMES_STORAGE_KEY = 'deepcut.games.v1'
const SETTINGS_STORAGE_KEY = 'deepcut.settings.v1'

const DEFAULT_SETTINGS = {
  tmdbApiKey: '',
  omdbApiKey: '',
  rawgApiKey: '',
  providerMode: 'auto',
}

function safeParse(raw, fallback) {
  if (!raw) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function normalizeItem(item, defaultMediaType = 'movie') {
  const tier = item.ratingTier
    ? getRatingTier(item.ratingTier).id
    : migrateNumericRatingToTier(item.personalRating)

  const mediaType =
    item.mediaType === 'game' || defaultMediaType === 'game'
      ? 'game'
      : item.mediaType === 'tv'
        ? 'tv'
        : 'movie'

  return {
    id: String(item.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    source: item.source || (mediaType === 'game' ? 'steam' : 'tmdb'),
    externalId: item.externalId ?? item.id,
    mediaType,
    title: String(item.title || 'Untitled'),
    releaseYear: String(item.releaseYear || ''),
    certification: String(item.certification || '').trim(),
    runtimeDisplay: String(item.runtimeDisplay || ''),
    platforms: Array.isArray(item.platforms) ? item.platforms.filter(Boolean) : [],
    genres: Array.isArray(item.genres) ? item.genres.filter(Boolean) : [],
    overview: String(item.overview || ''),
    tmdbRating: typeof item.tmdbRating === 'number' ? item.tmdbRating : null,
    ratingTier: tier,
    cast: Array.isArray(item.cast) ? item.cast.filter(Boolean) : [],
    posterUrl: item.posterUrl || null,
    backdropCardUrl: item.backdropCardUrl || null,
    backdropHeroUrl: item.backdropHeroUrl || item.backdropCardUrl || null,
    memoryNote: String(item.memoryNote || ''),
    customTags: Array.isArray(item.customTags) ? item.customTags.filter(Boolean) : [],
    dateWatched: String(item.dateWatched || new Date().toISOString().slice(0, 10)),
    addedAt: typeof item.addedAt === 'number' ? item.addedAt : Date.now(),
    isPinnedHero: Boolean(item.isPinnedHero),
    isFavorite: Boolean(item.isFavorite),
  }
}

function createRepository(storageKey, defaultMediaType) {
  return {
    getAll() {
      const parsed = safeParse(localStorage.getItem(storageKey), [])
      if (!Array.isArray(parsed)) return []
      return parsed.map((item) => normalizeItem(item, defaultMediaType))
    },

    saveAll(items) {
      const normalized = items.map((item) => normalizeItem(item, defaultMediaType))
      localStorage.setItem(storageKey, JSON.stringify(normalized))
      return normalized
    },

    upsert(item) {
      const current = this.getAll()
      const normalized = normalizeItem(item, defaultMediaType)
      const existsIndex = current.findIndex((entry) => entry.id === normalized.id)

      let next =
        existsIndex >= 0
          ? current.map((entry, idx) => (idx === existsIndex ? normalized : entry))
          : [normalized, ...current]

      if (normalized.isPinnedHero) {
        next = next.map((entry) => ({
          ...entry,
          isPinnedHero: entry.id === normalized.id,
        }))
      }

      return this.saveAll(next)
    },

    update(id, patch) {
      const current = this.getAll()
      const next = current.map((entry) => {
        if (entry.id !== id) {
          return patch.isPinnedHero ? { ...entry, isPinnedHero: false } : entry
        }
        return normalizeItem({ ...entry, ...patch }, defaultMediaType)
      })
      return this.saveAll(next)
    },

    remove(id) {
      const next = this.getAll().filter((entry) => entry.id !== id)
      return this.saveAll(next)
    },

    pinToHero(id) {
      const next = this.getAll().map((entry) => ({
        ...entry,
        isPinnedHero: entry.id === id,
      }))
      return this.saveAll(next)
    },

    clearAll() {
      localStorage.removeItem(storageKey)
      return []
    },
  }
}

export const archiveRepository = createRepository(ARCHIVE_STORAGE_KEY, 'movie')
export const gamesRepository = createRepository(GAMES_STORAGE_KEY, 'game')

export function exportFullBackupPayload() {
  return {
    app: 'DeepCut',
    version: 3,
    exportedAt: new Date().toISOString(),
    items: archiveRepository.getAll(),
    games: gamesRepository.getAll(),
  }
}

export function importFullBackupPayload(rawJson) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson
  const cinemaItems = Array.isArray(parsed) ? parsed : parsed?.items
  const gameItems = Array.isArray(parsed?.games) ? parsed.games : null

  if (!Array.isArray(cinemaItems) && !Array.isArray(gameItems)) {
    throw new Error('Invalid DeepCut backup file format.')
  }

  const savedCinema = Array.isArray(cinemaItems)
    ? archiveRepository.saveAll(cinemaItems)
    : archiveRepository.getAll()
  const savedGames = Array.isArray(gameItems)
    ? gamesRepository.saveAll(gameItems)
    : gamesRepository.getAll()

  return { cinema: savedCinema, games: savedGames }
}

export const settingsRepository = {
  get() {
    const parsed = safeParse(localStorage.getItem(SETTINGS_STORAGE_KEY), {})
    return { ...DEFAULT_SETTINGS, ...parsed }
  },

  save(nextSettings) {
    const merged = { ...DEFAULT_SETTINGS, ...nextSettings }
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged))
    return merged
  },
}
