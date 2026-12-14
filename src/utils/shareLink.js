import { getRatingTier } from './ratings'

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token) {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/')
  const padLen = (4 - (padded.length % 4)) % 4
  const binary = atob(padded + '='.repeat(padLen))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder().decode(bytes)
}

function sanitizeImageUrl(url) {
  if (!url || typeof url !== 'string') return null
  const trimmed = url.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return null
}

function truncateAtWord(text, maxLength = 150) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  if (clean.length <= maxLength) return clean
  const sliced = clean.slice(0, maxLength - 1)
  const lastSpace = sliced.lastIndexOf(' ')
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`
}

function getCleanSynopsis(item) {
  const overview = String(item.overview || '').trim()
  const ignored = [
    'no synopsis available.',
    'personal archive entry.',
    'personal game archive entry.',
    'pc video game on steam.',
  ]
  if (overview && !ignored.includes(overview.toLowerCase())) {
    return truncateAtWord(overview, 150)
  }
  const note = String(item.memoryNote || '').trim()
  return note ? truncateAtWord(note, 150) : ''
}

function buildShareUrl(item) {
  const img = sanitizeImageUrl(item.posterUrl || item.backdropCardUrl)
  const synopsis = getCleanSynopsis(item)
  const note = truncateAtWord(item.memoryNote || '', 120)
  const payload = {
    t: String(item.title || 'Untitled').slice(0, 140),
    m: item.mediaType === 'game' ? 'game' : item.mediaType === 'tv' ? 'tv' : 'movie',
    v: getRatingTier(item.ratingTier).id,
    ...(item.releaseYear ? { y: String(item.releaseYear).slice(0, 10) } : {}),
    ...(item.certification ? { c: String(item.certification).slice(0, 16) } : {}),
    ...(item.runtimeDisplay ? { r: String(item.runtimeDisplay).slice(0, 24) } : {}),
    ...(Array.isArray(item.platforms) && item.platforms.length > 0
      ? { p: item.platforms.slice(0, 4) }
      : {}),
    ...(Array.isArray(item.genres) && item.genres.length > 0
      ? { g: item.genres.slice(0, 4) }
      : {}),
    ...(synopsis ? { o: synopsis } : {}),
    ...(note && note !== synopsis ? { n: note } : {}),
    ...(img ? { img } : {}),
  }

  const encoded = toBase64Url(JSON.stringify(payload))
  return `${window.location.origin}/s?share=${encoded}`
}

export function decodeShareToken(token) {
  if (!token || typeof token !== 'string') return null
  try {
    const raw = JSON.parse(fromBase64Url(token))
    if (!raw || !raw.t) return null
    const mediaType = raw.m === 'game' ? 'game' : raw.m === 'tv' ? 'tv' : 'movie'
    const posterUrl = sanitizeImageUrl(raw.img)
    const backdropCardUrl = sanitizeImageUrl(raw.bg) || posterUrl
    return {
      id: `shared-${mediaType}-${Date.now()}`,
      source: 'shared',
      externalId: Date.now(),
      mediaType,
      title: String(raw.t),
      releaseYear: String(raw.y || ''),
      certification: String(raw.c || ''),
      runtimeDisplay: String(raw.r || ''),
      platforms: Array.isArray(raw.p) ? raw.p.filter(Boolean) : [],
      genres: Array.isArray(raw.g) ? raw.g.filter(Boolean) : [],
      overview: String(raw.o || ''),
      ratingTier: getRatingTier(raw.v).id,
      cast: [],
      posterUrl,
      backdropCardUrl,
      backdropHeroUrl: backdropCardUrl,
      memoryNote: String(raw.n || ''),
      customTags: [],
      dateWatched: '',
      addedAt: Date.now(),
      isPinnedHero: false,
      isFavorite: false,
    }
  } catch {
    return null
  }
}

export function readShareItemFromUrl() {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const token = params.get('share')
  return token ? decodeShareToken(token) : null
}

function buildShareText(item) {
  const header = item.releaseYear ? `${item.title} (${item.releaseYear})` : item.title
  const synopsis = getCleanSynopsis(item)

  if (synopsis) {
    return `Hey, here's my recommendation: ${header}\n\n${synopsis}`
  }

  return `Hey, here's my recommendation: ${header}`
}

async function copyTextFallback(value) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value)
    return
  }
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

export async function copyShareText(value) {
  return copyTextFallback(value)
}

export function canUseNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

export function buildShareTargets(item) {
  const shareUrl = buildShareUrl(item)
  const shareText = buildShareText(item)
  const shareTitle = item.releaseYear ? `${item.title} (${item.releaseYear})` : item.title
  const fullMessage = `${shareText}\n\nOpen in DeepCut:\n${shareUrl}`

  return {
    shareUrl,
    shareText,
    shareTitle,
    fullMessage,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
    xUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullMessage)}`,
    smsUrl: `sms:?&body=${encodeURIComponent(fullMessage)}`,
    emailUrl: `mailto:?subject=${encodeURIComponent(`DeepCut Recommendation: ${shareTitle}`)}&body=${encodeURIComponent(fullMessage)}`,
    geminiUrl: 'https://gemini.google.com/app',
  }
}

export async function triggerNativeShare(item, cardFile = null) {
  if (!canUseNativeShare()) {
    return { method: 'unsupported' }
  }
  const { shareUrl, shareText, shareTitle } = buildShareTargets(item)
  const payload = {
    title: `DeepCut: ${shareTitle}`,
    text: `${shareText}\n\nOpen in DeepCut:`,
    url: shareUrl,
  }
  if (cardFile && navigator.canShare?.({ files: [cardFile] })) {
    payload.files = [cardFile]
  }
  try {
    await navigator.share(payload)
    return { method: 'native', url: shareUrl }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { method: 'cancelled', url: shareUrl }
    }
    return { method: 'fallback', url: shareUrl }
  }
}

export async function shareItemRecommendation(item) {
  const nativeResult = await triggerNativeShare(item)
  if (nativeResult.method === 'native' || nativeResult.method === 'cancelled') {
    return nativeResult
  }

  return {
    method: 'fallback',
    url: nativeResult.url || buildShareUrl(item),
  }
}
