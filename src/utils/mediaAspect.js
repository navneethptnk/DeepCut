const STEAM_ASSET_RE =
  /^(https?:\/\/(?:shared|cdn)\.(?:akamai|fastly|cloudflare)\.steamstatic\.com\/store_item_assets\/steam\/apps\/(\d+)|https?:\/\/steamcdn-a\.akamaihd\.net\/steam\/apps\/(\d+))\/([^/?#]+)/i

const TMDB_SIZE_RE = /^(https?:\/\/image\.tmdb\.org\/t\/p)\/(w\d+|original)(\/.+)$/i
const IMDB_SIZE_RE = /^(https?:\/\/m\.media-amazon\.com\/images\/[^/]+\/[^.]+)\._V1_[^.]*\.jpg$/i
const TVMAZE_MEDIUM_RE = /^(https?:\/\/static\.tvmaze\.com\/uploads\/images)\/medium_portrait\/(.+)$/i
const METAHUB_RE = /^(https?:\/\/images\.metahub\.space)\/(background|poster)\/(small|medium|large)\/(tt\d+)\/img$/i

/**
 * Extracts a canonical IMDb ID (`tt...`) from an item if present in `imdbId`, `externalId`, or `id`.
 */
export function extractImdbId(item) {
  if (!item) return ''
  for (const candidate of [item.imdbId, item.externalId, item.id]) {
    if (typeof candidate !== 'string') continue
    const trimmed = candidate.trim()
    if (/^tt\d+$/i.test(trimmed)) return trimmed
    const match = trimmed.match(/\b(tt\d+)\b/i)
    if (match) return match[1]
  }
  return ''
}

/**
 * Extracts a Steam App ID from a game item or its Steam CDN image URLs.
 */
export function extractSteamAppId(item, urls = []) {
  if (item?.source === 'steam' && /^\d+$/.test(String(item.externalId || '').trim())) {
    return String(item.externalId).trim()
  }
  const idMatch = String(item?.id || '').match(/^steam-game-(\d+)$/i)
  if (idMatch) return idMatch[1]
  for (const url of urls) {
    if (typeof url !== 'string') continue
    const m = url.match(STEAM_ASSET_RE)
    if (m) return m[2] || m[3] || ''
  }
  return ''
}

/**
 * Returns true if an image URL belongs to game storefronts (Steam/RAWG) when attached to Cinema,
 * or to Cinema-only CDNs (IMDb/TMDB/TVMaze/AniList) when attached to Games.
 */
export function isCrossMediaCorruptedUrl(url, sectionOrMediaType = 'cinema') {
  if (!url || typeof url !== 'string') return false
  const isGames = sectionOrMediaType === 'games' || sectionOrMediaType === 'game'
  if (!isGames) {
    return /steamstatic\.com|steamcdn-a\.akamaihd\.net|api\.rawg\.io|media\.rawg\.io/i.test(url)
  }
  return /image\.tmdb\.org|media-amazon\.com|tvmaze\.com|anilist\.co|metahub\.space/i.test(url)
}

/**
 * Returns true if a URL is known to be a portrait-only movie/TV/game poster host.
 */
export function isLikelyPortraitUrl(url) {
  if (!url || typeof url !== 'string') return false
  if (/metahub\.space\/poster\//i.test(url)) return true
  if (/m\.media-amazon\.com\/images\//i.test(url)) return true
  if (/anilist\.co\/file\/anilistcdn\/media\/anime\/cover\//i.test(url)) return true
  if (/(?:steamstatic\.com|steamcdn-a\.akamaihd\.net)\/.*\/library_600x900/i.test(url)) return true
  return false
}

/**
 * Upgrades image URLs to appropriate resolution for their display role ('hero' | 'card' | 'poster')
 * while respecting container aspect ratio.
 */
export function upgradeArtworkUrl(url, role = 'poster') {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()
  if (!trimmed) return null

  const metahubMatch = trimmed.match(METAHUB_RE)
  if (metahubMatch) {
    const [, prefix, kind, , imdbId] = metahubMatch
    const size = role === 'hero' ? 'large' : role === 'card' ? 'medium' : 'large'
    return `${prefix}/${kind}/${size}/${imdbId}/img`
  }

  const tmdbMatch = trimmed.match(TMDB_SIZE_RE)
  if (tmdbMatch) {
    const [, prefix, , suffix] = tmdbMatch
    const size = role === 'hero' ? 'original' : role === 'card' ? 'w1280' : 'w780'
    return `${prefix}/${size}${suffix}`
  }

  const imdbMatch = trimmed.match(IMDB_SIZE_RE)
  if (imdbMatch) {
    const [, base] = imdbMatch
    return role === 'hero' ? `${base}._V1_.jpg` : `${base}._V1_UX800_.jpg`
  }

  const tvMatch = trimmed.match(TVMAZE_MEDIUM_RE)
  if (tvMatch) {
    return `${tvMatch[1]}/original_untouched/${tvMatch[2]}`
  }

  const steamMatch = trimmed.match(STEAM_ASSET_RE)
  if (steamMatch) {
    const [, appBase, , , filename] = steamMatch
    if (role === 'hero' && (filename === 'header.jpg' || filename.startsWith('capsule_'))) {
      return `${appBase}/library_hero.jpg`
    }
    if (role === 'card' && filename === 'header.jpg') {
      return `${appBase}/capsule_616x353.jpg`
    }
    if (role === 'poster' && (filename === 'header.jpg' || filename === 'library_hero.jpg')) {
      return `${appBase}/library_600x900_2x.jpg`
    }
  }

  return trimmed
}

/**
 * Deduplicates and upgrades an ordered list of candidate image URLs for a target role.
 * For Cinema landscape roles ('hero' | 'card'), automatically injects Metahub 16:9 widescreen
 * backdrops when an IMDb ID is known so horizontal containers receive true landscape art.
 * For Steam games, appends reliable CDN fallbacks (`header.jpg`, `library_600x900.jpg`).
 */
export function buildOrderedArtworkSources(
  urls = [],
  role = 'poster',
  sectionOrMediaType = 'cinema',
  item = null
) {
  const isGames = sectionOrMediaType === 'games' || sectionOrMediaType === 'game'
  const imdbId = !isGames ? extractImdbId(item) : ''
  const steamAppId = isGames ? extractSteamAppId(item, urls) : ''

  const prioritized = []
  const deferredPortrait = []

  if (!isGames && imdbId && (role === 'hero' || role === 'card')) {
    prioritized.push(
      `https://images.metahub.space/background/${role === 'hero' ? 'large' : 'medium'}/${imdbId}/img`
    )
  }

  const isManual =
    item?.source === 'manual' || String(item?.id || '').startsWith('manual:')

  for (const raw of urls) {
    if (!raw || typeof raw !== 'string') continue
    if (!isManual && isCrossMediaCorruptedUrl(raw, sectionOrMediaType)) continue
    if ((role === 'hero' || role === 'card') && isLikelyPortraitUrl(raw)) {
      deferredPortrait.push(raw)
    } else {
      prioritized.push(raw)
    }
  }

  if (!isGames && imdbId && role === 'poster') {
    prioritized.push(`https://images.metahub.space/poster/large/${imdbId}/img`)
  }

  const steamFallbacks = []
  if (isGames && steamAppId) {
    const base = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${steamAppId}`
    if (role === 'poster') {
      steamFallbacks.push(
        `${base}/library_600x900_2x.jpg`,
        `${base}/library_600x900.jpg`,
        `${base}/capsule_616x353.jpg`,
        `${base}/header.jpg`
      )
    } else if (role === 'card') {
      steamFallbacks.push(
        `${base}/capsule_616x353.jpg`,
        `${base}/header.jpg`,
        `${base}/library_hero.jpg`
      )
    } else {
      steamFallbacks.push(
        `${base}/library_hero.jpg`,
        `${base}/capsule_616x353.jpg`,
        `${base}/header.jpg`
      )
    }
  }

  const result = []
  const seen = new Set()

  for (const raw of [...prioritized, ...steamFallbacks, ...deferredPortrait]) {
    const upgraded = upgradeArtworkUrl(raw, role)
    for (const candidate of [upgraded, raw]) {
      if (candidate && !seen.has(candidate)) {
        seen.add(candidate)
        result.push(candidate)
      }
    }
  }

  return result
}
