function stripTrackingParams(rawUrl) {
  try {
    const u = new URL(rawUrl)
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) {
      u.searchParams.delete(key)
    }
    return u.toString()
  } catch {
    return rawUrl
  }
}

function unwrapRedirectImageUrl(parsed) {
  const host = parsed.hostname.toLowerCase()
  if (host.includes('google.') && (parsed.pathname === '/imgres' || parsed.pathname === '/url')) {
    const candidate = parsed.searchParams.get('imgurl') || parsed.searchParams.get('url') || parsed.searchParams.get('q')
    if (candidate) return candidate
  }
  if (host.includes('bing.com') && parsed.pathname.startsWith('/images')) {
    const candidate = parsed.searchParams.get('mediaurl')
    if (candidate) return candidate
  }
  return ''
}

export function normalizeImageInputUrl(value) {
  let trimmed = String(value || '').trim()
  if (!trimmed) return ''

  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    trimmed = trimmed.slice(1, -1).trim()
  }
  if (!trimmed) return ''

  if (/^(javascript|data|blob|file):/i.test(trimmed)) return ''

  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`
  } else if (!/^https?:\/\//i.test(trimmed) && /^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    trimmed = `https://${trimmed}`
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return ''
    const unwrapped = unwrapRedirectImageUrl(parsed)
    if (unwrapped && unwrapped !== trimmed) {
      return normalizeImageInputUrl(unwrapped)
    }
    return parsed.toString()
  } catch {
    return ''
  }
}

export function isValidHttpUrl(value) {
  const normalized = normalizeImageInputUrl(value)
  if (!normalized) return false
  try {
    const parsed = new URL(normalized)
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname.includes('.') || parsed.hostname === 'localhost')
    )
  } catch {
    return false
  }
}

function getWikimediaInfo(parsed) {
  const rawHost = parsed.hostname.toLowerCase()
  const isWikimediaHost =
    rawHost.endsWith('.wikipedia.org') ||
    rawHost.endsWith('.wikimedia.org') ||
    rawHost === 'wikipedia.org' ||
    rawHost === 'wikimedia.org'
  if (!isWikimediaHost) return null
  if (rawHost.startsWith('upload.wikimedia.org')) return null

  const apiHost = rawHost.replace(/\.m\.(wikipedia|wikimedia)\.org$/, '.$1.org')

  let hashFile = ''
  if (parsed.hash) {
    const mediaMatch = decodeURIComponent(parsed.hash).match(/#\/media\/((?:File|Image):.+)$/i)
    if (mediaMatch) {
      hashFile = mediaMatch[1].replace(/^Image:/i, 'File:')
    }
  }
  if (hashFile) {
    return { kind: 'file', apiHost, fileTitle: hashFile }
  }

  const titleParam = parsed.searchParams.get('title') || ''
  if (/^(File|Image):/i.test(titleParam)) {
    return {
      kind: 'file',
      apiHost,
      fileTitle: titleParam.replace(/^Image:/i, 'File:'),
    }
  }

  const wikiMatch = parsed.pathname.match(/^\/wiki\/(.+)$/i)
  if (wikiMatch) {
    const slug = decodeURIComponent(wikiMatch[1])
    if (/^(File|Image):/i.test(slug)) {
      return { kind: 'file', apiHost, fileTitle: slug.replace(/^Image:/i, 'File:') }
    }
    const specialFilePath = slug.match(/^Special:(?:FilePath|Redirect\/file)\/(.+)$/i)
    if (specialFilePath) {
      return { kind: 'file', apiHost, fileTitle: `File:${specialFilePath[1]}` }
    }
    if (!/^(Special|Category|Template|Help|Talk|Wikipedia|Portal|User|Draft):/i.test(slug)) {
      return { kind: 'article', apiHost, articleTitle: slug }
    }
  }

  return null
}

function getFandomFileInfo(parsed) {
  const host = parsed.hostname.toLowerCase()
  if (!host.endsWith('.fandom.com') && !host.endsWith('.wikia.com')) return null
  if (host.startsWith('static.wikia')) return null

  const fileParam = parsed.searchParams.get('file') || ''
  if (fileParam) {
    const clean = fileParam.replace(/^(File|Image):/i, '')
    return { apiHost: host, fileTitle: `File:${clean}` }
  }

  const wikiMatch = parsed.pathname.match(/^\/wiki\/(?:File|Image):(.+)$/i)
  if (wikiMatch) {
    return { apiHost: host, fileTitle: `File:${decodeURIComponent(wikiMatch[1])}` }
  }

  return null
}

export function isResolvableExternalPageUrl(value) {
  const normalized = normalizeImageInputUrl(value)
  if (!normalized) return false
  try {
    const parsed = new URL(normalized)
    return Boolean(getWikimediaInfo(parsed) || getFandomFileInfo(parsed))
  } catch {
    return false
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function queryWikimediaFileUrl(apiHost, fileTitle) {
  const endpoint = `https://${apiHost}/w/api.php?action=query&titles=${encodeURIComponent(
    fileTitle
  )}&prop=imageinfo&iiprop=url&format=json&origin=*`
  const data = await fetchJsonWithTimeout(endpoint)
  const pages = data?.query?.pages ? Object.values(data.query.pages) : []
  const direct = pages[0]?.imageinfo?.[0]?.url
  if (direct) return stripTrackingParams(direct)

  if (apiHost !== 'commons.wikimedia.org') {
    const commonsEndpoint = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
      fileTitle
    )}&prop=imageinfo&iiprop=url&format=json&origin=*`
    const commonsData = await fetchJsonWithTimeout(commonsEndpoint)
    const commonsPages = commonsData?.query?.pages
      ? Object.values(commonsData.query.pages)
      : []
    const commonsDirect = commonsPages[0]?.imageinfo?.[0]?.url
    if (commonsDirect) return stripTrackingParams(commonsDirect)
  }
  return null
}

async function queryWikipediaSummaryImage(apiHost, articleTitle) {
  const endpoint = `https://${apiHost}/api/rest_v1/page/summary/${encodeURIComponent(
    articleTitle.replace(/ /g, '_')
  )}`
  const data = await fetchJsonWithTimeout(endpoint)
  const source = data?.originalimage?.source || data?.thumbnail?.source || null
  return source ? stripTrackingParams(source) : null
}

async function queryFandomFileUrl(apiHost, fileTitle) {
  const endpoint = `https://${apiHost}/api.php?action=query&titles=${encodeURIComponent(
    fileTitle
  )}&prop=imageinfo&iiprop=url&format=json&origin=*`
  const data = await fetchJsonWithTimeout(endpoint)
  const pages = data?.query?.pages ? Object.values(data.query.pages) : []
  const direct = pages[0]?.imageinfo?.[0]?.url
  return direct ? stripTrackingParams(direct) : null
}

export async function resolveExternalImageUrl(value) {
  const normalized = normalizeImageInputUrl(value)
  if (!normalized) return ''

  let parsed
  try {
    parsed = new URL(normalized)
  } catch {
    return normalized
  }

  const fandomInfo = getFandomFileInfo(parsed)
  if (fandomInfo) {
    const resolved = await queryFandomFileUrl(fandomInfo.apiHost, fandomInfo.fileTitle)
    return resolved || normalized
  }

  const wikiInfo = getWikimediaInfo(parsed)
  if (!wikiInfo) return normalized

  if (wikiInfo.kind === 'file') {
    const resolved = await queryWikimediaFileUrl(wikiInfo.apiHost, wikiInfo.fileTitle)
    return resolved || normalized
  }

  if (wikiInfo.kind === 'article') {
    const resolved = await queryWikipediaSummaryImage(wikiInfo.apiHost, wikiInfo.articleTitle)
    return resolved || normalized
  }

  return normalized
}

export function createManualClientId(section = 'cinema') {
  const safeSection = section === 'games' ? 'games' : 'cinema'
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `manual:${safeSection}:${uuid}`
}
