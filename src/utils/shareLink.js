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

function getCleanSynopsis(item, includeNote = false) {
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
  if (!includeNote) return ''
  const note = String(item.memoryNote || '').trim()
  return note ? truncateAtWord(note, 150) : ''
}

function buildShareUrl(item, { includeNote = false } = {}) {
  const img = sanitizeImageUrl(item.posterUrl || item.backdropCardUrl)
  const synopsis = getCleanSynopsis(item, includeNote)
  const note = includeNote ? truncateAtWord(item.memoryNote || '', 120) : ''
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
    if (!raw || typeof raw.t !== 'string' || !raw.t.trim()) return null
    const mediaType = raw.m === 'game' ? 'game' : raw.m === 'tv' ? 'tv' : 'movie'
    const posterUrl = sanitizeImageUrl(raw.img)
    const backdropCardUrl = sanitizeImageUrl(raw.bg) || posterUrl
    const titleStr = raw.t.trim()
    const yearStr = String(raw.y || '').trim()
    const slug = titleStr
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
    const deterministicId = yearStr
      ? `shared-${mediaType}-${slug || 'title'}-${yearStr.replace(/[^0-9]/g, '')}`
      : `shared-${mediaType}-${slug || 'title'}`
    return {
      id: deterministicId,
      source: 'shared',
      externalId: deterministicId,
      mediaType,
      title: titleStr,
      releaseYear: yearStr,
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

function buildShareText(item, includeNote = false) {
  const header = item.releaseYear ? `${item.title} (${item.releaseYear})` : item.title
  const synopsis = getCleanSynopsis(item, false)
  const note = includeNote ? truncateAtWord(item.memoryNote || '', 120) : ''

  const body = [synopsis, note ? (synopsis ? `Note: ${note}` : note) : '']
    .filter(Boolean)
    .join('\n\n')

  if (body) {
    return `Hey, here's my recommendation: ${header}\n\n${body}`
  }

  return `Hey, here's my recommendation: ${header}`
}

async function copyTextFallback(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value)
      return
    } catch {
      // Fall through to execCommand fallback
    }
  }
  const textarea = document.createElement('textarea')
  textarea.value = value
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  textarea.setSelectionRange(0, value.length)
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok) {
    throw new Error('Clipboard copy failed')
  }
}

export async function copyShareText(value) {
  return copyTextFallback(value)
}

export function canUseNativeShare() {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

export function buildShareTargets(item, { includeNote = false } = {}) {
  const shareUrl = buildShareUrl(item, { includeNote })
  const shareText = buildShareText(item, includeNote)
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

export async function triggerNativeShare(item, cardFile = null, options = {}) {
  if (!canUseNativeShare()) {
    return { method: 'unsupported' }
  }
  const { shareUrl, shareText, shareTitle } = buildShareTargets(item, options)
  const basePayload = {
    title: `DeepCut: ${shareTitle}`,
    text: `${shareText}\n\nOpen in DeepCut:`,
    url: shareUrl,
  }
  const filePayload = cardFile ? { ...basePayload, files: [cardFile] } : null
  const useFilePayload = Boolean(
    filePayload && (!navigator.canShare || navigator.canShare(filePayload))
  )

  try {
    await navigator.share(useFilePayload ? filePayload : basePayload)
    return { method: 'native', url: shareUrl }
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { method: 'cancelled', url: shareUrl }
    }
    if (useFilePayload) {
      try {
        await navigator.share(basePayload)
        return { method: 'native', url: shareUrl }
      } catch (retryErr) {
        if (retryErr?.name === 'AbortError') {
          return { method: 'cancelled', url: shareUrl }
        }
      }
    }
    return { method: 'fallback', url: shareUrl }
  }
}
