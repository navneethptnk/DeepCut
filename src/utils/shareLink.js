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

function buildShareUrl(item) {
  const img = sanitizeImageUrl(item.posterUrl || item.backdropCardUrl)
  const bg = sanitizeImageUrl(item.backdropCardUrl || item.backdropHeroUrl)
  const payload = {
    t: String(item.title || 'Untitled').slice(0, 140),
    y: String(item.releaseYear || '').slice(0, 10),
    m: item.mediaType === 'game' ? 'game' : item.mediaType === 'tv' ? 'tv' : 'movie',
    c: String(item.certification || '').slice(0, 16),
    r: String(item.runtimeDisplay || '').slice(0, 24),
    p: Array.isArray(item.platforms) ? item.platforms.slice(0, 4) : [],
    g: Array.isArray(item.genres) ? item.genres.slice(0, 4) : [],
    v: getRatingTier(item.ratingTier).id,
    o: String(item.overview || '').slice(0, 240),
    n: String(item.memoryNote || '').slice(0, 200),
    img,
    ...(bg && bg !== img ? { bg } : {}),
  }

  const encoded = toBase64Url(JSON.stringify(payload))
  const basePath = payload.m === 'game' ? '/games' : '/'
  return `${window.location.origin}${basePath}?share=${encoded}`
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
  const tier = getRatingTier(item.ratingTier)
  const typeLabel =
    item.mediaType === 'game' ? 'Game' : item.mediaType === 'tv' ? 'Series' : 'Film'
  const header = item.releaseYear ? `${item.title} (${item.releaseYear})` : item.title
  const meta = [typeLabel, item.certification, item.runtimeDisplay, `Verdict: ${tier.label}`]
    .filter(Boolean)
    .join(' · ')

  const lines = [`DeepCut Suggestion — ${header}`, meta]

  if (item.mediaType === 'game' && item.platforms?.length > 0) {
    lines.push(`Platforms: ${item.platforms.join(' · ')}`)
  } else if (item.genres?.length > 0) {
    lines.push(`Genres: ${item.genres.slice(0, 3).join(' · ')}`)
  }

  if (item.memoryNote?.trim()) {
    lines.push(`"${item.memoryNote.trim()}"`)
  }

  return lines.join('\n')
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
  const fullMessage = `${shareText}\n\n${shareUrl}`

  return {
    shareUrl,
    shareText,
    shareTitle,
    fullMessage,
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(fullMessage)}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`,
    xUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullMessage)}`,
    smsUrl: `sms:?&body=${encodeURIComponent(fullMessage)}`,
    emailUrl: `mailto:?subject=${encodeURIComponent(`DeepCut Suggestion: ${shareTitle}`)}&body=${encodeURIComponent(fullMessage)}`,
    geminiUrl: 'https://gemini.google.com/app',
  }
}

export async function triggerNativeShare(item) {
  if (!canUseNativeShare()) {
    return { method: 'unsupported' }
  }
  const { shareUrl, shareText, shareTitle } = buildShareTargets(item)
  try {
    await navigator.share({
      title: `DeepCut: ${shareTitle}`,
      text: shareText,
      url: shareUrl,
    })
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
