import { normalizePreferredGenres } from '../utils/backfillGenres'
import { normalizeLanguageCode } from '../utils/languages'
import {
  getRatingTier,
  migrateNumericRatingToTier,
  normalizeUserRating,
} from '../utils/ratings'
import { requireSupabase } from './supabaseClient'

const ARCHIVE_STORAGE_KEY = 'deepcut.archive.v1'
const GAMES_STORAGE_KEY = 'deepcut.games.v1'
const BUCKET_STORAGE_KEY = 'deepcut.bucketlist.v1'
const GAMES_BUCKET_STORAGE_KEY = 'deepcut.games.bucketlist.v1'
const SETTINGS_STORAGE_KEY = 'deepcut.settings.v1'
const BUCKET_HIDDEN_KEY = 'deepcut.bucketlist.hidden.v1'
const ONBOARDING_STORAGE_KEY = 'deepcut.onboarding.completed.v1'
const RAPID_BACKFILL_KICKSTART_PREFIX = 'deepcut.rapidbackfill.kickstart.v1.'

const VAULT_ENTRIES_TABLE = 'vault_entries'
const USER_SETTINGS_TABLE = 'user_settings'
const USER_PLAYLISTS_TABLE = 'user_playlists'
const SHARED_LISTS_TABLE = 'shared_lists'
const INITIAL_VAULT_PAGE_SIZE = 100
const BACKGROUND_VAULT_PAGE_SIZE = 400

const VAULT_DISPLAY_COLUMNS = [
  'client_id',
  'source',
  'external_id',
  'media_type',
  'original_language',
  'title',
  'release_year',
  'certification',
  'runtime_display',
  'platforms',
  'genres',
  'overview',
  'tmdb_rating',
  'rating_tier',
  'cast_list',
  'poster_url',
  'backdrop_card_url',
  'backdrop_hero_url',
  'memory_note',
  'custom_tags',
  'date_watched',
  'added_at',
  'is_pinned_hero',
  'is_favorite',
  'is_comfort',
].join(',')

export const DEFAULT_LANDING_SHELVES = [
  { id: 'comfort', label: 'Comfort Space', enabled: true },
  { id: 'hall_of_fame', label: 'Hall of Fame', enabled: true, mode: 'favorites_or_perfect' },
  { id: 'recent', label: 'Recently Logged', enabled: true, spotlightCategory: null },
]

export function normalizeLandingShelves(rawShelves) {
  const defaultsById = new Map(DEFAULT_LANDING_SHELVES.map((s) => [s.id, { ...s }]))
  const seen = new Set()
  const normalized = []

  if (Array.isArray(rawShelves)) {
    for (const entry of rawShelves) {
      const id = entry?.id
      if (!id || !defaultsById.has(id) || seen.has(id)) continue
      seen.add(id)
      const base = defaultsById.get(id)
      const next = {
        ...base,
        enabled: entry.enabled !== undefined ? Boolean(entry.enabled) : base.enabled,
      }
      if (id === 'hall_of_fame') {
        next.mode = entry.mode === 'manual_favorites' ? 'manual_favorites' : 'favorites_or_perfect'
      }
      if (id === 'recent') {
        next.spotlightCategory =
          typeof entry.spotlightCategory === 'string' && entry.spotlightCategory.trim()
            ? entry.spotlightCategory.trim()
            : null
      }
      normalized.push(next)
    }
  }

  for (const def of DEFAULT_LANDING_SHELVES) {
    if (!seen.has(def.id)) {
      normalized.push({ ...def })
    }
  }

  if (!normalized.some((s) => s.enabled)) {
    normalized[0].enabled = true
  }

  return normalized
}

const DEFAULT_SETTINGS = {
  tmdbApiKey: '',
  omdbApiKey: '',
  rawgApiKey: '',
  providerMode: 'auto',
  bucketListHidden: false,
  preferredLanguages: [],
  preferredGenres: [],
  landingShelves: DEFAULT_LANDING_SHELVES.map((s) => ({ ...s })),
}

function storageGet(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function storageSet(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function safeParse(raw, fallback) {
  if (!raw) return fallback
  try {
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

const RATING_TAG_PREFIX = '__dc_rating:'

function extractUserRatingFromTags(rawTags) {
  if (!Array.isArray(rawTags)) return { cleanTags: [], tagRating: null }
  const cleanTags = []
  let tagRating = null
  for (const tag of rawTags) {
    if (typeof tag !== 'string' || !tag) continue
    if (tag.startsWith(RATING_TAG_PREFIX)) {
      const parsed = normalizeUserRating(tag.slice(RATING_TAG_PREFIX.length))
      if (parsed !== null) tagRating = parsed
    } else {
      cleanTags.push(tag)
    }
  }
  return { cleanTags, tagRating }
}

export function normalizeItem(item, defaultMediaType = 'movie') {
  const { cleanTags, tagRating } = extractUserRatingFromTags(item.customTags)
  const explicitRating =
    'userRating' in item
      ? item.userRating
      : 'user_rating' in item
        ? item.user_rating
        : tagRating
  const userRating = normalizeUserRating(explicitRating)

  const tier = item.ratingTier
    ? getRatingTier(item.ratingTier).id
    : migrateNumericRatingToTier(item.personalRating)

  const mediaType =
    item.mediaType === 'game' || defaultMediaType === 'game'
      ? 'game'
      : item.mediaType === 'tv'
        ? 'tv'
        : 'movie'

  const isManual =
    item.source === 'manual' || String(item.id || '').startsWith('manual:')

  return {
    id: String(item.id || `custom-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    source: isManual ? 'manual' : item.source || (mediaType === 'game' ? 'steam' : 'tmdb'),
    externalId: isManual ? (item.externalId ?? '') : (item.externalId ?? item.id),
    mediaType,
    originalLanguage: normalizeLanguageCode(item.originalLanguage || item.original_language || ''),
    title: String(item.title || 'Untitled'),
    releaseYear: String(item.releaseYear || ''),
    certification: String(item.certification || '').trim(),
    runtimeDisplay: String(item.runtimeDisplay || ''),
    platforms: Array.isArray(item.platforms) ? item.platforms.filter(Boolean) : [],
    genres: Array.isArray(item.genres) ? item.genres.filter(Boolean) : [],
    overview: String(item.overview || ''),
    tmdbRating:
      item.tmdbRating !== null && item.tmdbRating !== undefined && !Number.isNaN(Number(item.tmdbRating))
        ? Number(item.tmdbRating)
        : null,
    ratingTier: tier,
    userRating,
    cast: Array.isArray(item.cast) ? item.cast.filter(Boolean) : [],
    posterUrl: item.posterUrl || null,
    backdropCardUrl: item.backdropCardUrl || null,
    backdropHeroUrl: item.backdropHeroUrl || item.backdropCardUrl || null,
    memoryNote: String(item.memoryNote ?? ''),
    customTags: cleanTags,
    dateWatched: item.dateWatched ? String(item.dateWatched).trim() : '',
    addedAt:
      item.addedAt !== null && item.addedAt !== undefined && !Number.isNaN(Number(item.addedAt))
        ? Number(item.addedAt)
        : Date.now(),
    isPinnedHero: Boolean(item.isPinnedHero),
    isFavorite: Boolean(item.isFavorite),
    isComfort: Boolean(item.isComfort ?? item.is_comfort),
  }
}

function mapRowToItem(row) {
  return normalizeItem(
    {
      id: row.client_id,
      source: row.source,
      externalId: row.external_id,
      mediaType: row.media_type,
      originalLanguage: row.original_language || '',
      title: row.title,
      releaseYear: row.release_year,
      certification: row.certification,
      runtimeDisplay: row.runtime_display,
      platforms: row.platforms,
      genres: row.genres,
      overview: row.overview,
      tmdbRating: row.tmdb_rating,
      ratingTier: row.rating_tier,
      cast: row.cast_list,
      posterUrl: row.poster_url,
      backdropCardUrl: row.backdrop_card_url,
      backdropHeroUrl: row.backdrop_hero_url,
      memoryNote: row.memory_note,
      customTags: row.custom_tags,
      dateWatched: row.date_watched,
      addedAt: row.added_at,
      isPinnedHero: row.is_pinned_hero,
      isFavorite: row.is_favorite,
      isComfort: Boolean(row.is_comfort),
    },
    row.media_type
  )
}

function mapItemToRow(section, listType, userId, item) {
  const defaultMediaType = section === 'games' ? 'game' : 'movie'
  const normalized = normalizeItem(item, defaultMediaType)
  const tagsForDb =
    normalized.userRating !== null
      ? [...normalized.customTags, `${RATING_TAG_PREFIX}${normalized.userRating}`]
      : normalized.customTags

  return {
    user_id: userId,
    client_id: normalized.id,
    section,
    list_type: listType,
    source: normalized.source,
    external_id:
      normalized.externalId !== undefined && normalized.externalId !== null
        ? String(normalized.externalId)
        : null,
    media_type: normalized.mediaType,
    original_language: normalized.originalLanguage || '',
    title: normalized.title,
    release_year: normalized.releaseYear,
    certification: normalized.certification,
    runtime_display: normalized.runtimeDisplay,
    platforms: normalized.platforms,
    genres: normalized.genres,
    overview: normalized.overview,
    tmdb_rating: normalized.tmdbRating,
    rating_tier: normalized.ratingTier,
    cast_list: normalized.cast,
    poster_url: normalized.posterUrl,
    backdrop_card_url: normalized.backdropCardUrl,
    backdrop_hero_url: normalized.backdropHeroUrl,
    memory_note: normalized.memoryNote,
    custom_tags: tagsForDb,
    date_watched: normalized.dateWatched || null,
    added_at: normalized.addedAt,
    is_pinned_hero: listType === 'archive' ? normalized.isPinnedHero : false,
    is_favorite: normalized.isFavorite,
    is_comfort: normalized.isComfort,
  }
}

function mapSettingsRowToModel(row) {
  if (!row) {
    return {
      ...DEFAULT_SETTINGS,
      landingShelves: normalizeLandingShelves([]),
    }
  }
  return {
    tmdbApiKey: String(row.tmdb_api_key || ''),
    omdbApiKey: String(row.omdb_api_key || ''),
    rawgApiKey: String(row.rawg_api_key || ''),
    providerMode: ['auto', 'tmdb', 'omdb'].includes(row.provider_mode) ? row.provider_mode : 'auto',
    bucketListHidden: Boolean(row.bucket_list_hidden),
    preferredLanguages: Array.isArray(row.preferred_languages)
      ? Array.from(new Set(row.preferred_languages.map(normalizeLanguageCode).filter(Boolean)))
      : [],
    preferredGenres: normalizePreferredGenres(row.preferred_genres),
    landingShelves: normalizeLandingShelves(row.landing_shelves),
  }
}

function mapSettingsModelToRow(userId, settings) {
  const merged = { ...DEFAULT_SETTINGS, ...settings }
  return {
    user_id: userId,
    tmdb_api_key: String(merged.tmdbApiKey || '').trim(),
    omdb_api_key: String(merged.omdbApiKey || '').trim(),
    rawg_api_key: String(merged.rawgApiKey || '').trim(),
    provider_mode: ['auto', 'tmdb', 'omdb'].includes(merged.providerMode)
      ? merged.providerMode
      : 'auto',
    bucket_list_hidden: Boolean(merged.bucketListHidden),
    preferred_languages: Array.isArray(merged.preferredLanguages)
      ? Array.from(new Set(merged.preferredLanguages.map(normalizeLanguageCode).filter(Boolean)))
      : [],
    preferred_genres: normalizePreferredGenres(merged.preferredGenres),
    landing_shelves: normalizeLandingShelves(merged.landingShelves),
  }
}

async function fetchVaultRange(section, listType, userId, from, to) {
  const client = requireSupabase()
  const { data, error } = await client
    .from(VAULT_ENTRIES_TABLE)
    .select(VAULT_DISPLAY_COLUMNS)
    .eq('user_id', userId)
    .eq('section', section)
    .eq('list_type', listType)
    .order('added_at', { ascending: false })
    .range(from, to)

  if (error) throw error
  return (data || []).map(mapRowToItem)
}

async function fetchRemainingVaultPages(section, listType, userId, startOffset) {
  const collected = []
  let offset = startOffset
  while (true) {
    const chunk = await fetchVaultRange(
      section,
      listType,
      userId,
      offset,
      offset + BACKGROUND_VAULT_PAGE_SIZE - 1
    )
    collected.push(...chunk)
    if (chunk.length < BACKGROUND_VAULT_PAGE_SIZE) break
    offset += BACKGROUND_VAULT_PAGE_SIZE
  }
  return collected
}

export async function fetchInitialUserVaults(userId) {
  const limit = INITIAL_VAULT_PAGE_SIZE
  const [archive, gamesArchive, bucketList, gamesBucketList] = await Promise.all([
    fetchVaultRange('cinema', 'archive', userId, 0, limit - 1),
    fetchVaultRange('games', 'archive', userId, 0, limit - 1),
    fetchVaultRange('cinema', 'bucket_list', userId, 0, limit - 1),
    fetchVaultRange('games', 'bucket_list', userId, 0, limit - 1),
  ])

  return {
    archive,
    gamesArchive,
    bucketList,
    gamesBucketList,
    hasMore: {
      archive: archive.length === limit,
      gamesArchive: gamesArchive.length === limit,
      bucketList: bucketList.length === limit,
      gamesBucketList: gamesBucketList.length === limit,
    },
    initialPageSize: limit,
  }
}

export async function fetchRemainingUserVaults(userId, hasMore, startOffset = INITIAL_VAULT_PAGE_SIZE) {
  const [archive, gamesArchive, bucketList, gamesBucketList] = await Promise.all([
    hasMore?.archive
      ? fetchRemainingVaultPages('cinema', 'archive', userId, startOffset)
      : Promise.resolve([]),
    hasMore?.gamesArchive
      ? fetchRemainingVaultPages('games', 'archive', userId, startOffset)
      : Promise.resolve([]),
    hasMore?.bucketList
      ? fetchRemainingVaultPages('cinema', 'bucket_list', userId, startOffset)
      : Promise.resolve([]),
    hasMore?.gamesBucketList
      ? fetchRemainingVaultPages('games', 'bucket_list', userId, startOffset)
      : Promise.resolve([]),
  ])
  return { archive, gamesArchive, bucketList, gamesBucketList }
}

export async function pinVaultHero(section, clientId) {
  const client = requireSupabase()
  const { error } = await client.rpc('pin_vault_entry', {
    p_section: section,
    p_client_id: clientId,
  })
  if (error) throw error
}

export async function upsertVaultItem(section, listType, userId, item) {
  const client = requireSupabase()
  const row = mapItemToRow(section, listType, userId, item)
  const shouldPinHero = listType === 'archive' && row.is_pinned_hero

  const { data, error } = await client
    .from(VAULT_ENTRIES_TABLE)
    .upsert(shouldPinHero ? { ...row, is_pinned_hero: false } : row, {
      onConflict: 'user_id,section,list_type,client_id',
    })
    .select()
    .single()

  if (error) throw error

  const mapped = mapRowToItem(data)
  if (shouldPinHero) {
    await pinVaultHero(section, mapped.id)
    return { ...mapped, isPinnedHero: true }
  }
  return mapped
}

export async function upsertVaultBatch(section, listType, userId, items) {
  if (!Array.isArray(items) || items.length === 0) return []
  const client = requireSupabase()

  let pinnedClientId = null
  const seenIds = new Set()
  const rows = []

  for (const rawItem of items) {
    const row = mapItemToRow(section, listType, userId, rawItem)
    if (seenIds.has(row.client_id)) continue
    seenIds.add(row.client_id)

    if (listType === 'archive' && row.is_pinned_hero && !pinnedClientId) {
      pinnedClientId = row.client_id
    }
    rows.push({ ...row, is_pinned_hero: false })
  }

  const { data, error } = await client
    .from(VAULT_ENTRIES_TABLE)
    .upsert(rows, { onConflict: 'user_id,section,list_type,client_id' })
    .select()

  if (error) throw error

  if (pinnedClientId) {
    await pinVaultHero(section, pinnedClientId)
  }

  return (data || []).map((row) => {
    const mapped = mapRowToItem(row)
    return pinnedClientId && mapped.id === pinnedClientId
      ? { ...mapped, isPinnedHero: true }
      : mapped
  })
}

export async function deleteVaultItem(section, listType, userId, clientId) {
  const client = requireSupabase()
  const { error } = await client
    .from(VAULT_ENTRIES_TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('section', section)
    .eq('list_type', listType)
    .eq('client_id', clientId)

  if (error) throw error
}

export async function clearVault(section, listType, userId) {
  const client = requireSupabase()
  const { error } = await client
    .from(VAULT_ENTRIES_TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('section', section)
    .eq('list_type', listType)

  if (error) throw error
}

export async function fetchUserSettings(userId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from(USER_SETTINGS_TABLE)
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()

  if (error) throw error
  return mapSettingsRowToModel(data)
}

export async function saveUserSettings(userId, settings) {
  const client = requireSupabase()
  const row = mapSettingsModelToRow(userId, settings)
  const { data, error } = await client
    .from(USER_SETTINGS_TABLE)
    .upsert(row, { onConflict: 'user_id' })
    .select()
    .single()

  if (error) throw error
  return mapSettingsRowToModel(data)
}

export function readLegacyLocalBackup() {
  const rawArchive = safeParse(storageGet(ARCHIVE_STORAGE_KEY), [])
  const rawGames = safeParse(storageGet(GAMES_STORAGE_KEY), [])
  const rawBucket = safeParse(storageGet(BUCKET_STORAGE_KEY), [])
  const rawGamesBucket = safeParse(storageGet(GAMES_BUCKET_STORAGE_KEY), [])
  const rawSettings = safeParse(storageGet(SETTINGS_STORAGE_KEY), null)
  const rawHidden = storageGet(BUCKET_HIDDEN_KEY)

  const archive = Array.isArray(rawArchive)
    ? rawArchive.map((item) => normalizeItem(item, 'movie'))
    : []
  const gamesArchive = Array.isArray(rawGames)
    ? rawGames.map((item) => normalizeItem(item, 'game'))
    : []
  const bucketList = Array.isArray(rawBucket)
    ? rawBucket.map((item) => normalizeItem(item, 'movie'))
    : []
  const gamesBucketList = Array.isArray(rawGamesBucket)
    ? rawGamesBucket.map((item) => normalizeItem(item, 'game'))
    : []

  const settings =
    rawSettings || rawHidden !== null
      ? {
          ...DEFAULT_SETTINGS,
          ...(rawSettings || {}),
          bucketListHidden:
            rawHidden !== null ? rawHidden === 'true' : Boolean(rawSettings?.bucketListHidden),
        }
      : null

  const hasData =
    archive.length > 0 ||
    gamesArchive.length > 0 ||
    bucketList.length > 0 ||
    gamesBucketList.length > 0 ||
    Boolean(
      settings &&
        (settings.tmdbApiKey || settings.omdbApiKey || settings.rawgApiKey || settings.bucketListHidden)
    )

  return {
    hasData,
    archive,
    gamesArchive,
    bucketList,
    gamesBucketList,
    settings,
  }
}

export function parseBackupPayload(rawJson) {
  const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson
  const cinemaItems = Array.isArray(parsed) ? parsed : parsed?.items
  const gameItems = Array.isArray(parsed?.games) ? parsed.games : null
  const bucketItems = Array.isArray(parsed?.bucketList) ? parsed.bucketList : null
  const gamesBucketItems = Array.isArray(parsed?.gamesBucketList) ? parsed.gamesBucketList : null

  if (
    !Array.isArray(cinemaItems) &&
    !Array.isArray(gameItems) &&
    !Array.isArray(bucketItems) &&
    !Array.isArray(gamesBucketItems)
  ) {
    throw new Error('Invalid DeepCut backup file format.')
  }

  return {
    cinema: Array.isArray(cinemaItems)
      ? cinemaItems.map((item) => normalizeItem(item, 'movie'))
      : null,
    games: Array.isArray(gameItems)
      ? gameItems.map((item) => normalizeItem(item, 'game'))
      : null,
    bucketList: Array.isArray(bucketItems)
      ? bucketItems.map((item) => normalizeItem(item, 'movie'))
      : null,
    gamesBucketList: Array.isArray(gamesBucketItems)
      ? gamesBucketItems.map((item) => normalizeItem(item, 'game'))
      : null,
  }
}

export function exportFullBackupPayload(vaults) {
  return {
    app: 'DeepCut',
    appVersion: '1.0.0',
    version: 4,
    exportedAt: new Date().toISOString(),
    items: vaults?.items ?? [],
    games: vaults?.games ?? [],
    bucketList: vaults?.bucketList ?? [],
    gamesBucketList: vaults?.gamesBucketList ?? [],
  }
}

export function hasCompletedOnboarding() {
  return storageGet(ONBOARDING_STORAGE_KEY) === 'true'
}

export function markOnboardingCompleted() {
  storageSet(ONBOARDING_STORAGE_KEY, 'true')
}

export function hasSeenRapidBackfillKickstart(userId) {
  if (!userId) return false
  return storageGet(`${RAPID_BACKFILL_KICKSTART_PREFIX}${userId}`) === 'true'
}

export function markRapidBackfillKickstartSeen(userId) {
  if (!userId) return
  storageSet(`${RAPID_BACKFILL_KICKSTART_PREFIX}${userId}`, 'true')
}

function mapPlaylistRow(row) {
  return {
    id: row.id,
    section: row.section === 'games' ? 'games' : 'cinema',
    name: String(row.name || 'Untitled Playlist'),
    itemIds: Array.isArray(row.item_ids) ? row.item_ids.filter(Boolean) : [],
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
  }
}

export async function fetchUserPlaylists(userId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from(USER_PLAYLISTS_TABLE)
    .select('id,section,name,item_ids,created_at,updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map(mapPlaylistRow)
}

export async function createUserPlaylist(userId, { section = 'cinema', name, itemIds = [] }) {
  const client = requireSupabase()
  const trimmedName = String(name || '').trim()
  if (!trimmedName) throw new Error('Playlist name is required.')
  const uniqueIds = Array.from(new Set((itemIds || []).map(String).filter(Boolean)))

  const { data, error } = await client
    .from(USER_PLAYLISTS_TABLE)
    .insert({
      user_id: userId,
      section: section === 'games' ? 'games' : 'cinema',
      name: trimmedName,
      item_ids: uniqueIds,
    })
    .select('id,section,name,item_ids,created_at,updated_at')
    .single()

  if (error) throw error
  return mapPlaylistRow(data)
}

export async function updateUserPlaylist(userId, playlistId, { name, itemIds } = {}) {
  const client = requireSupabase()
  const patch = {
    updated_at: new Date().toISOString(),
  }
  if (name !== undefined) {
    const trimmed = String(name || '').trim()
    if (!trimmed) throw new Error('Playlist name is required.')
    patch.name = trimmed
  }
  if (itemIds !== undefined) {
    patch.item_ids = Array.from(new Set((itemIds || []).map(String).filter(Boolean)))
  }

  const { data, error } = await client
    .from(USER_PLAYLISTS_TABLE)
    .update(patch)
    .eq('user_id', userId)
    .eq('id', playlistId)
    .select('id,section,name,item_ids,created_at,updated_at')
    .single()

  if (error) throw error
  return mapPlaylistRow(data)
}

export async function deleteUserPlaylist(userId, playlistId) {
  const client = requireSupabase()
  const { error } = await client
    .from(USER_PLAYLISTS_TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('id', playlistId)

  if (error) throw error
}

const SLUG_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

function generateShortSlug(length = 9) {
  const chars = []
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(length)
    crypto.getRandomValues(bytes)
    for (let i = 0; i < length; i += 1) {
      chars.push(SLUG_ALPHABET[bytes[i] % SLUG_ALPHABET.length])
    }
    return chars.join('')
  }
  for (let i = 0; i < length; i += 1) {
    chars.push(SLUG_ALPHABET[Math.floor(Math.random() * SLUG_ALPHABET.length)])
  }
  return chars.join('')
}

/**
 * Strictly strips all personal notes, watch dates, tags, overview, cast, flags,
 * and user identity before publishing a public list snapshot.
 */
function sanitizeItemsForListShare(items) {
  if (!Array.isArray(items)) return []
  return items.map((item) => ({
    title: String(item?.title || 'Untitled'),
    releaseYear: item?.releaseYear ? String(item.releaseYear) : '',
    mediaType: item?.mediaType || 'movie',
    posterUrl: item?.posterUrl || '',
    backdropCardUrl: item?.backdropCardUrl || '',
    ratingTier: item?.ratingTier || 'go_for_it',
    externalId:
      item?.externalId !== undefined && item?.externalId !== null
        ? String(item.externalId)
        : '',
    source: item?.source || '',
    platforms: Array.isArray(item?.platforms) ? item.platforms.filter(Boolean) : [],
  }))
}

export async function createSharedList(userId, { section = 'cinema', title, items }) {
  const client = requireSupabase()
  const safeSection = section === 'games' ? 'games' : 'cinema'
  const cleanTitle = String(title || '').trim()
  if (!cleanTitle) throw new Error('List title is required.')
  const sanitizedItems = sanitizeItemsForListShare(items)
  if (sanitizedItems.length === 0) throw new Error('Select at least 1 title to share.')

  let lastError = null
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const slug = generateShortSlug(9)
    const { data, error } = await client
      .from(SHARED_LISTS_TABLE)
      .insert({
        slug,
        user_id: userId,
        section: safeSection,
        title: cleanTitle,
        items: sanitizedItems,
      })
      .select('id,slug,section,title,items,created_at')
      .single()

    if (!error) {
      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      return {
        id: data.id,
        slug: data.slug,
        section: data.section,
        title: data.title,
        items: Array.isArray(data.items) ? data.items : sanitizedItems,
        createdAt: data.created_at,
        url: `${origin}/?list=${data.slug}`,
      }
    }
    lastError = error
    if (error.code !== '23505') break
  }

  throw lastError || new Error('Could not create shared list link.')
}

export async function fetchSharedListBySlug(slug) {
  const cleanSlug = String(slug || '').trim()
  if (!cleanSlug) return null
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_shared_list', { p_slug: cleanSlug })
  if (error) throw error
  const row = Array.isArray(data) ? data[0] || null : data || null
  if (!row) return null
  return {
    slug: row.slug,
    section: row.section === 'games' ? 'games' : 'cinema',
    title: String(row.title || 'Shared List'),
    items: sanitizeItemsForListShare(Array.isArray(row.items) ? row.items : []),
    createdAt: row.created_at || null,
  }
}

export async function fetchOwnSharedLists(userId) {
  const client = requireSupabase()
  const { data, error } = await client
    .from(SHARED_LISTS_TABLE)
    .select('id,slug,section,title,items,created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) throw error
  return (data || []).map((row) => ({
    id: row.id,
    slug: row.slug,
    section: row.section === 'games' ? 'games' : 'cinema',
    title: String(row.title || 'Shared List'),
    itemCount: Array.isArray(row.items) ? row.items.length : 0,
    createdAt: row.created_at || null,
  }))
}

export async function deleteSharedList(userId, id) {
  const client = requireSupabase()
  const { error } = await client
    .from(SHARED_LISTS_TABLE)
    .delete()
    .eq('user_id', userId)
    .eq('id', id)

  if (error) throw error
}
