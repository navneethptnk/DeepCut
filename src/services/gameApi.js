import { isCrossMediaCorruptedUrl, upgradeArtworkUrl } from '../utils/mediaAspect'

const RAWG_BASE_URL = 'https://api.rawg.io/api'
const WIKI_API_URL = 'https://en.wikipedia.org/w/api.php'
const WIKIDATA_API_URL = 'https://www.wikidata.org/w/api.php'

const WIKIDATA_ESRB_QIDS = {
  Q14864327: 'EC',
  Q14864328: 'E',
  Q14864329: 'E10+',
  Q14864330: 'T',
  Q14864331: 'M',
  Q14864332: 'AO',
}

const WIKIDATA_PLATFORM_QIDS = {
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

const MOBILE_ONLY_QIDS = new Set(['Q48493', 'Q94', 'Q17517', 'Q215014'])

const WIKIDATA_GAME_GENRE_QIDS = {
  Q744038: 'RPG',
  Q1529437: 'RPG',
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
}

function stripHtml(html) {
  if (!html) return ''
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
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

function resolveRawgKey(settings) {
  const envRawg = import.meta.env.VITE_RAWG_API_KEY || ''
  return (settings?.rawgApiKey || envRawg).trim()
}

function normalizeRawgEsrb(name) {
  const n = String(name || '').toLowerCase()
  if (n.includes('mature')) return 'M'
  if (n.includes('teen')) return 'T'
  if (n.includes('everyone 10')) return 'E10+'
  if (n.includes('everyone')) return 'E'
  if (n.includes('adults')) return 'AO'
  return ''
}

function mapRawgPlatforms(platforms) {
  const allowed = []
  for (const entry of platforms || []) {
    const name = entry?.platform?.name || ''
    if (name === 'PC') allowed.push('PC')
    else if (name === 'PlayStation 5') allowed.push('PS5')
    else if (name === 'PlayStation 4') allowed.push('PS4')
    else if (name === 'Xbox Series S/X') allowed.push('Xbox Series X|S')
    else if (name === 'Xbox One') allowed.push('Xbox One')
    else if (name === 'Nintendo Switch') allowed.push('Switch')
  }
  return Array.from(new Set(allowed))
}

async function searchRawgGames(query, apiKey) {
  // Platform IDs: 4=PC, 187=PS5, 18=PS4, 186=Xbox Series S/X, 1=Xbox One, 7=Switch (no iOS/Android)
  const url = `${RAWG_BASE_URL}/games?key=${encodeURIComponent(apiKey)}&search=${encodeURIComponent(
    query
  )}&platforms=4,187,18,1,186,7&page_size=25`
  const data = await fetchJsonWithTimeout(url)
  return (data.results || [])
    .filter((g) => g.background_image)
    .slice(0, 20)
    .map((g) => ({
      uid: `rawg-game-${g.id}`,
      source: 'rawg',
      externalId: g.id,
      mediaType: 'game',
      title: g.name,
      releaseYear: g.released ? g.released.slice(0, 4) : '',
      certification: normalizeRawgEsrb(g.esrb_rating?.name),
      platforms: mapRawgPlatforms(g.platforms),
      genres: (g.genres || []).map((x) => x.name).slice(0, 3),
      overview: '',
      posterUrl: g.background_image,
      backdropCardUrl: g.background_image,
      backdropHeroUrl: g.background_image,
    }))
}

async function fetchRawgDetails(id, apiKey) {
  const url = `${RAWG_BASE_URL}/games/${encodeURIComponent(id)}?key=${encodeURIComponent(apiKey)}`
  const g = await fetchJsonWithTimeout(url)
  return {
    id: `rawg-game-${g.id}`,
    source: 'rawg',
    externalId: g.id,
    mediaType: 'game',
    title: g.name,
    releaseYear: g.released ? g.released.slice(0, 4) : '',
    certification: normalizeRawgEsrb(g.esrb_rating?.name),
    runtimeDisplay: g.playtime ? `${g.playtime}h avg` : '',
    platforms: mapRawgPlatforms(g.platforms),
    genres: (g.genres || []).map((x) => x.name).slice(0, 4),
    overview: stripHtml(g.description_raw || g.description) || 'No synopsis available.',
    cast: (g.developers || []).map((d) => d.name).slice(0, 3),
    posterUrl: g.background_image || null,
    backdropCardUrl: g.background_image || null,
    backdropHeroUrl: g.background_image_additional || g.background_image || null,
  }
}

const STEAM_JUNK_RE =
  /\b(demo|soundtrack|ost|artbook|season\s+pass|character\s+pass|dlc|expansion\s+pass|upgrade\s+pack|timesaver|playtest|dedicated\s+server|benchmark|sdk|wallpaper|additional\s+scenario|cosmetic\s+pack|starter\s+pack)\b/i

function normalizeGameKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9]/g, '')
}

async function searchSteamGames(query) {
  const url = `/api/steam/storesearch/?term=${encodeURIComponent(query)}&l=english&cc=US&category1=998`
  const data = await fetchJsonWithTimeout(url, 6000)
  const items = Array.isArray(data?.items) ? data.items : []

  const filtered = items.filter((entry) => {
    const name = String(entry?.name || '').trim()
    return Boolean(name && !STEAM_JUNK_RE.test(name))
  })

  return filtered.slice(0, 12).map((entry) => {
    const appId = entry.id
    const cleanTitle = String(entry.name || 'Untitled')
      .replace(/[™®©]/g, '')
      .trim()
    const verticalArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900_2x.jpg`
    const landscapeArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/capsule_616x353.jpg`
    const heroArt = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/library_hero.jpg`
    const platforms = ['PC']
    return {
      uid: `steam-game-${appId}`,
      source: 'steam',
      externalId: appId,
      mediaType: 'game',
      title: cleanTitle,
      releaseYear: '',
      platforms,
      overview: 'PC video game on Steam.',
      posterUrl: verticalArt,
      backdropCardUrl: landscapeArt,
      backdropHeroUrl: heroArt,
      thumbFallback: entry.tiny_image || null,
    }
  })
}

const WIKI_GAME_EXTRACT_RE =
  /\b(video\s+game|fighting\s+game|racing\s+game|action-adventure\s+game|action\s+game|role-playing|rpg|first-person\s+shooter|third-person\s+shooter|shooter\s+game|platform\s+game|platformer|survival\s+horror|horror\s+game|stealth\s+game|strategy\s+game|simulation\s+game|sports\s+game|adventure\s+game|puzzle\s+game|arcade\s+game|metroidvania|roguelike|battle\s+royale|mmorpg|playstation|xbox|windows|nintendo|game\s+boy|codemasters|bandai\s+namco)\b/i

const WIKI_NON_GAME_TITLE_RE =
  /(?:\b(?:disambiguation|soundtrack|comics?|tv\s+series|television\s+series|novel|manga|character|franchise|album|band|youtube|industry|troupe|list\s+of|the\s+game\s+awards|video\s+game\s+remake)\b|^(?:characters|development|music|history|gameplay|list)\s+of\b|\((?:[^)]*\s)?film\)$)/i

const WIKI_LEAD_NON_GAME_RE =
  /\b(?:is|was|are)\s+(?:an?|the)\s+(?:[^.]*?\b(?:fictional\s+character|video\s+game\s+series|game\s+series|media\s+franchise|comic\s+book\s+series|television\s+series|sketch\s+comedy|studio\s+album|video\s+game\s+(?:director|designer|developer|producer|writer|composer)|japanese\s+video\s+game\s+(?:director|designer)|(?:american|british|japanese|canadian)\s+(?:actor|actress|voice\s+actress|director|writer|musician)))\b|\bmay\s+refer\s+to\b/i

function extractGamePlatformsFromText(text) {
  const lower = String(text || '').toLowerCase()
  const found = []
  if (/\b(?:windows|microsoft windows|pc)\b/.test(lower)) found.push('PC')
  if (/\bplaystation\s*5\b/.test(lower)) found.push('PS5')
  if (/\bplaystation\s*4\b/.test(lower)) found.push('PS4')
  if (/\bxbox\s+series\s+x\s*\/?\s*s\b/.test(lower)) found.push('Xbox Series X|S')
  if (/\bxbox\s+one\b/.test(lower)) found.push('Xbox One')
  if (/\bnintendo\s+switch\b/.test(lower)) found.push('Switch')
  return found
}

function extractGameGenresFromText(text) {
  const lower = String(text || '').toLowerCase()
  const genres = []
  if (/\bsoulslike\b/.test(lower)) genres.push('Soulslike')
  if (/\baction\s+role-?playing\b/.test(lower)) genres.push('Action RPG')
  else if (/\b(?:role-?playing|rpg)\b/.test(lower)) genres.push('RPG')
  if (/\bopen[- ]world\b/.test(lower)) genres.push('Open World')
  if (/\bfirst-?person\s+shooter\b/.test(lower)) genres.push('FPS')
  if (/\bsurvival\s+horror\b/.test(lower)) genres.push('Survival Horror')
  if (/\bmetroidvania\b/.test(lower)) genres.push('Metroidvania')
  if (/\baction-?adventure\b/.test(lower)) genres.push('Action', 'Adventure')
  else if (/\baction\s+game\b/.test(lower)) genres.push('Action')
  if (/\bstealth\b/.test(lower)) genres.push('Stealth')
  if (/\bplatform(?:er|\s+game)\b/.test(lower)) genres.push('Platformer')
  if (/\bracing\b/.test(lower)) genres.push('Racing')
  if (/\bfighting\b/.test(lower)) genres.push('Fighting')
  return Array.from(new Set(genres)).slice(0, 4)
}

async function queryWikipediaPages(searchTerm, limit = 20) {
  const url = `${WIKI_API_URL}?action=query&generator=search&gsrsearch=${encodeURIComponent(
    searchTerm
  )}&gsrlimit=${limit}&prop=pageimages|extracts|pageprops&piprop=original|thumbnail&pithumbsize=1200&pilicense=any&exintro=1&explaintext=1&format=json&origin=*`
  const data = await fetchJsonWithTimeout(url, 6500)
  const pages = Object.values(data?.query?.pages || {})
  pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
  return pages
}

async function fetchWikipediaGames(query) {
  const trimmed = String(query || '').trim()
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length

  const [broadRes, titleRes] = await Promise.allSettled([
    queryWikipediaPages(`${trimmed} video game`, 20),
    wordCount <= 4
      ? queryWikipediaPages(`intitle:"${trimmed.replace(/"/g, '')}"`, 20)
      : Promise.resolve([]),
  ])

  const mergedPages = []
  const seenPageIds = new Set()
  for (const res of [broadRes, titleRes]) {
    if (res.status !== 'fulfilled') continue
    for (const page of res.value) {
      if (!page?.pageid || seenPageIds.has(page.pageid)) continue
      seenPageIds.add(page.pageid)
      mergedPages.push(page)
    }
  }

  return mergedPages
    .filter((page) => {
      const t = (page.title || '').toLowerCase()
      const ex = (page.extract || '').toLowerCase()
      const lead = ex.slice(0, 280)
      const looksLikeMobileOnly =
        (ex.includes('mobile game') || ex.includes('ios and android')) &&
        !ex.includes('playstation') &&
        !ex.includes('xbox') &&
        !ex.includes('windows') &&
        !ex.includes('pc') &&
        !ex.includes('nintendo')
      return (
        Boolean(page.thumbnail?.source || page.original?.source) &&
        !WIKI_NON_GAME_TITLE_RE.test(t) &&
        !WIKI_LEAD_NON_GAME_RE.test(lead) &&
        !looksLikeMobileOnly &&
        WIKI_GAME_EXTRACT_RE.test(ex)
      )
    })
    .slice(0, 20)
    .map((page) => {
      const rawTitle = page.title || ''
      const yearParenMatch = rawTitle.match(/\((\d{4})\s+video\s+game\)/i)
      const cleanTitle = rawTitle
        .replace(/\s*\((?:\d{4}\s+)?video\s+game\)\s*$/i, '')
        .trim()
      const extract = page.extract ? page.extract.split('\n')[0] : ''
      const yearMatch = yearParenMatch || extract.match(/\b(19\d\d|20[0-3]\d)\b/)
      const imgMeta = page.original || page.thumbnail
      const img = page.original?.source || page.thumbnail?.source || null
      const w = Number(imgMeta?.width || 0)
      const h = Number(imgMeta?.height || 0)
      const isLandscape = w > 0 && h > 0 && w > h * 1.15
      return {
        uid: `wiki-game-${page.pageid}`,
        source: 'wikipedia-game',
        externalId: page.pageprops?.wikibase_item || String(page.pageid),
        wikidataId: page.pageprops?.wikibase_item || '',
        mediaType: 'game',
        title: cleanTitle,
        releaseYear: yearMatch ? yearMatch[1] : '',
        isYearDisambiguated: Boolean(yearParenMatch),
        platforms: [],
        overview: extract,
        posterUrl: isLandscape ? null : img,
        backdropCardUrl: isLandscape ? img : null,
        backdropHeroUrl: isLandscape ? img : null,
      }
    })
}

async function fetchWikidataGameClaims(wikidataId, titleFallback) {
  try {
    let targetId = wikidataId
    if (!targetId && titleFallback) {
      const searchUrl = `${WIKIDATA_API_URL}?action=wbsearchentities&search=${encodeURIComponent(
        titleFallback
      )}&language=en&limit=4&format=json&origin=*`
      const searchData = await fetchJsonWithTimeout(searchUrl, 5000)
      const gameHit = (searchData?.search || []).find((hit) =>
        (hit.description || '').toLowerCase().includes('video game')
      )
      targetId = gameHit?.id || ''
    }
    if (!targetId) return null

    const entityUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(
      targetId
    )}&props=claims&format=json&origin=*`
    const data = await fetchJsonWithTimeout(entityUrl, 5000)
    const claims = data?.entities?.[targetId]?.claims || {}

    const esrbQid = claims.P852?.[0]?.mainsnak?.datavalue?.value?.id
    const certification = (esrbQid && WIKIDATA_ESRB_QIDS[esrbQid]) || ''

    const platformQids = (claims.P400 || [])
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter(Boolean)
    const platforms = []
    for (const qid of platformQids) {
      const mapped = WIKIDATA_PLATFORM_QIDS[qid]
      if (mapped && !platforms.includes(mapped)) platforms.push(mapped)
    }

    const hasMobileOnly =
      platformQids.length > 0 &&
      platformQids.every((qid) => MOBILE_ONLY_QIDS.has(qid)) &&
      platforms.length === 0

    const genreQids = (claims.P136 || [])
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter(Boolean)
    const genres = []
    for (const qid of genreQids) {
      const mapped = WIKIDATA_GAME_GENRE_QIDS[qid]
      if (mapped && !genres.includes(mapped)) genres.push(mapped)
      if (genres.length >= 4) break
    }

    const pubTime = claims.P577?.[0]?.mainsnak?.datavalue?.value?.time || ''
    const yearMatch = pubTime.match(/\+?(\d{4})/)
    const releaseYear = yearMatch ? yearMatch[1] : ''

    const devQids = (claims.P178 || [])
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter(Boolean)
      .slice(0, 2)
    let developers = []
    if (devQids.length > 0) {
      const labelUrl = `${WIKIDATA_API_URL}?action=wbgetentities&ids=${encodeURIComponent(
        devQids.join('|')
      )}&props=labels&languages=en&format=json&origin=*`
      const labelData = await fetchJsonWithTimeout(labelUrl, 4000).catch(() => null)
      developers = devQids
        .map((id) => labelData?.entities?.[id]?.labels?.en?.value)
        .filter(Boolean)
    }

    return {
      certification,
      platforms,
      hasMobileOnly,
      genres,
      releaseYear,
      developers,
    }
  } catch {
    return null
  }
}

function scoreGameResult(item, query) {
  const qNorm = normalizeGameKey(query)
  const qLower = String(query || '').trim().toLowerCase()
  const titleNorm = normalizeGameKey(item.title)
  const titleLower = String(item.title || '').toLowerCase()

  let score = item.source === 'steam' ? 8 : 4
  if (titleNorm === qNorm) score += 120
  else if (titleLower.startsWith(qLower) || titleNorm.startsWith(qNorm)) score += 70
  else if (qLower && titleLower.includes(qLower)) score += 35

  if (/\b(?:colin\s+mcrae|dirt|tekken|forza|need\s+for\s+speed|gran\s+turismo)\b/i.test(item.title)) {
    score += 10
  }
  return score
}

export async function searchGames(query, settings) {
  const rawgKey = resolveRawgKey(settings)
  if (rawgKey) {
    try {
      const results = await searchRawgGames(query, rawgKey)
      if (results.length > 0) return { provider: 'rawg', results }
    } catch {
      // Fall through to zero-key Steam + Wikipedia pipeline
    }
  }

  const [steamRes, wikiRes] = await Promise.allSettled([
    searchSteamGames(query),
    fetchWikipediaGames(query),
  ])

  const steam = steamRes.status === 'fulfilled' ? steamRes.value : []
  const wiki = wikiRes.status === 'fulfilled' ? wikiRes.value : []

  const seenKeys = new Map()
  const merged = []

  const pushUnique = (item) => {
    const baseKey = normalizeGameKey(item.title)
    if (!baseKey) return
    const existingIdx = seenKeys.get(baseKey)
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx]
      // Keep distinct-year remakes/reboots (e.g. Resident Evil 4 2005 vs 2023, God of War 2005 vs 2018)
      const distinctYears =
        existing.releaseYear &&
        item.releaseYear &&
        Math.abs(Number(existing.releaseYear) - Number(item.releaseYear)) >= 4
      const steamVsClassicWiki =
        existing.source === 'steam' &&
        !existing.releaseYear &&
        item.isYearDisambiguated &&
        item.releaseYear &&
        Number(item.releaseYear) < 2017
      if (distinctYears || steamVsClassicWiki) {
        const yearKey = `${baseKey}::${item.releaseYear}`
        if (!seenKeys.has(yearKey)) {
          seenKeys.set(yearKey, merged.length)
          merged.push(item)
        }
      }
      return
    }
    seenKeys.set(baseKey, merged.length)
    merged.push(item)
  }

  steam.forEach(pushUnique)
  wiki.forEach(pushUnique)

  merged.sort((a, b) => scoreGameResult(b, query) - scoreGameResult(a, query))

  return { provider: 'public', results: merged.slice(0, 24) }
}

function mapSteamAgeToEsrb(reqAge) {
  const age = Number(reqAge)
  if (!age || Number.isNaN(age)) return ''
  if (age >= 17) return 'M'
  if (age >= 13) return 'T'
  if (age >= 10) return 'E10+'
  return 'E'
}

export async function fetchGameDetails(previewItem, settings) {
  const rawgKey = resolveRawgKey(settings)
  if (previewItem.source === 'rawg' && rawgKey) {
    return fetchRawgDetails(previewItem.externalId, rawgKey)
  }

  if (previewItem.source === 'steam') {
    const [steamRes, wdRes] = await Promise.allSettled([
      fetchJsonWithTimeout(
        `/api/steam/appdetails?appids=${encodeURIComponent(previewItem.externalId)}&l=english`,
        6000
      ),
      fetchWikidataGameClaims('', previewItem.title),
    ])

    const steamData =
      steamRes.status === 'fulfilled'
        ? steamRes.value?.[String(previewItem.externalId)]?.data
        : null
    const wd = wdRes.status === 'fulfilled' ? wdRes.value : null

    const releaseMatch = (steamData?.release_date?.date || '').match(/\b(19\d\d|20[0-3]\d)\b/)
    const releaseYear = releaseMatch?.[1] || wd?.releaseYear || previewItem.releaseYear || ''
    const genres =
      steamData?.genres?.map((g) => g.description).filter(Boolean).slice(0, 4) ||
      wd?.genres ||
      []
    const platforms = Array.from(new Set(['PC', ...(wd?.platforms || [])]))
    const certification =
      wd?.certification || mapSteamAgeToEsrb(steamData?.required_age) || ''
    const developers =
      (Array.isArray(steamData?.developers) && steamData.developers.length > 0
        ? steamData.developers
        : wd?.developers) || []

    return {
      id: previewItem.uid,
      source: 'steam',
      externalId: previewItem.externalId,
      mediaType: 'game',
      title: steamData?.name || previewItem.title,
      releaseYear,
      certification,
      runtimeDisplay: '',
      platforms,
      genres,
      overview:
        stripHtml(steamData?.short_description) || previewItem.overview || 'No synopsis available.',
      cast: developers.slice(0, 3),
      posterUrl: previewItem.posterUrl,
      backdropCardUrl:
        previewItem.backdropCardUrl ||
        upgradeArtworkUrl(steamData?.header_image, 'card') ||
        previewItem.thumbFallback ||
        null,
      backdropHeroUrl:
        previewItem.backdropHeroUrl ||
        upgradeArtworkUrl(steamData?.header_image, 'hero') ||
        steamData?.header_image ||
        null,
    }
  }

  const wd = await fetchWikidataGameClaims(previewItem.wikidataId, previewItem.title)
  const inferredPlatforms = extractGamePlatformsFromText(previewItem.overview)
  const inferredGenres = extractGameGenresFromText(previewItem.overview)
  return {
    id: previewItem.uid,
    source: previewItem.source || 'wikipedia-game',
    externalId: previewItem.externalId,
    mediaType: 'game',
    title: previewItem.title,
    releaseYear: previewItem.releaseYear || wd?.releaseYear || '',
    certification: wd?.certification || '',
    runtimeDisplay: '',
    platforms:
      wd?.platforms?.length > 0
        ? wd.platforms
        : previewItem.platforms?.length > 0
          ? previewItem.platforms
          : inferredPlatforms.length > 0
            ? inferredPlatforms
            : ['PC'],
    genres:
      wd?.genres?.length > 0
        ? wd.genres
        : previewItem.genres?.length > 0
          ? previewItem.genres
          : inferredGenres.length > 0
            ? inferredGenres
            : ['Action'],
    overview: previewItem.overview || 'No synopsis available.',
    cast: wd?.developers || [],
    posterUrl: previewItem.posterUrl,
    backdropCardUrl: previewItem.backdropCardUrl || null,
    backdropHeroUrl: previewItem.backdropHeroUrl || null,
  }
}

export async function enrichGameMetadata(draft, settings, options = {}) {
  const searchTitle = String(draft?.title || '').trim()
  if (!searchTitle) return draft

  const force = Boolean(options?.force)

  try {
    let details = null
    if (
      (draft.source === 'steam' && /^\d+$/.test(String(draft.externalId || '').trim())) ||
      (draft.source === 'rawg' && draft.externalId)
    ) {
      details = await fetchGameDetails(
        {
          uid: draft.id,
          source: draft.source,
          externalId: draft.externalId,
          title: searchTitle,
          releaseYear: draft.releaseYear || '',
          platforms: draft.platforms || [],
          genres: draft.genres || [],
          overview: draft.overview || '',
          posterUrl: isCrossMediaCorruptedUrl(draft.posterUrl, 'games') ? null : draft.posterUrl,
          backdropCardUrl: isCrossMediaCorruptedUrl(draft.backdropCardUrl, 'games')
            ? null
            : draft.backdropCardUrl,
          backdropHeroUrl: isCrossMediaCorruptedUrl(draft.backdropHeroUrl, 'games')
            ? null
            : draft.backdropHeroUrl,
        },
        settings
      )
    } else {
      const searchRes = await searchGames(searchTitle, settings)
      const candidates = Array.isArray(searchRes?.results) ? searchRes.results : []
      if (candidates.length === 0) return draft

      const targetTitle = searchTitle.toLowerCase()
      const targetYear = String(draft.releaseYear || '').trim()
      const bestMatch =
        (targetYear
          ? candidates.find(
              (c) =>
                c.title.toLowerCase() === targetTitle &&
                String(c.releaseYear || '').trim() === targetYear &&
                (c.posterUrl || c.backdropCardUrl)
            )
          : null) ||
        candidates.find(
          (c) => c.title.toLowerCase() === targetTitle && (c.posterUrl || c.backdropCardUrl)
        ) ||
        candidates.find((c) => c.posterUrl || c.backdropCardUrl) ||
        candidates[0]

      details = await fetchGameDetails(bestMatch, settings)
    }

    if (!details) return draft

    const posterCorrupt = force || isCrossMediaCorruptedUrl(draft.posterUrl, 'games')
    const cardCorrupt = force || isCrossMediaCorruptedUrl(draft.backdropCardUrl, 'games')
    const heroCorrupt = force || isCrossMediaCorruptedUrl(draft.backdropHeroUrl, 'games')

    const cleanPoster = posterCorrupt ? null : upgradeArtworkUrl(draft.posterUrl, 'poster')
    const cleanCard = cardCorrupt ? null : upgradeArtworkUrl(draft.backdropCardUrl, 'card')
    const cleanHero = heroCorrupt ? null : upgradeArtworkUrl(draft.backdropHeroUrl, 'hero')

    return {
      ...draft,
      externalId: force ? details.externalId || draft.externalId : draft.externalId || details.externalId,
      releaseYear: (force ? details.releaseYear : draft.releaseYear) || details.releaseYear || '',
      certification: (force ? details.certification : draft.certification) || details.certification || '',
      platforms:
        !force && Array.isArray(draft.platforms) && draft.platforms.length > 0
          ? draft.platforms
          : details.platforms || ['PC'],
      genres:
        !force && Array.isArray(draft.genres) && draft.genres.length > 0 && draft.source !== 'manual'
          ? draft.genres
          : details.genres?.length
            ? details.genres
            : draft.genres || ['Action'],
      cast:
        !force && Array.isArray(draft.cast) && draft.cast.length > 0
          ? draft.cast
          : details.cast || [],
      overview:
        !force &&
        draft.overview &&
        draft.overview !== 'Personal game archive entry.' &&
        draft.overview !== 'No synopsis available.' &&
        draft.overview !== 'PC video game on Steam.'
          ? draft.overview
          : details.overview || draft.overview || '',
      posterUrl:
        cleanPoster ||
        upgradeArtworkUrl(details.posterUrl, 'poster') ||
        upgradeArtworkUrl(details.backdropCardUrl, 'poster') ||
        null,
      backdropCardUrl:
        cleanCard || upgradeArtworkUrl(details.backdropCardUrl, 'card') || null,
      backdropHeroUrl:
        cleanHero || upgradeArtworkUrl(details.backdropHeroUrl, 'hero') || null,
    }
  } catch {
    return draft
  }
}
