import { normalizeLanguageCode } from './languages.js'

const CUE_REGEX =
  /\b(title|year|released|language|lang|platforms?|genres?|cast|director|starring|developer|studio|verdict|memory\s+notes?|notes?|overview|synopsis|plot|runtime|playtime|rating|certification|esrb)\b\s*:?\s*/gi

const PLATFORM_PATTERNS = [
  { regex: /\b(?:playstation\s*5|ps5)\b/i, value: 'PS5' },
  { regex: /\b(?:playstation\s*4|ps4)\b/i, value: 'PS4' },
  { regex: /\b(?:xbox\s*series\s*[xs]|xbox\s*series|xbox)\b/i, value: 'Xbox Series X|S' },
  { regex: /\b(?:xbox\s*one)\b/i, value: 'Xbox One' },
  { regex: /\b(?:nintendo\s*switch|switch)\b/i, value: 'Switch' },
  { regex: /\bpc\b/i, value: 'PC' },
]

function cleanPhrase(text) {
  return String(text || '')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function capitalizeFirst(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return ''
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

function extractPlatforms(text) {
  const found = []
  for (const entry of PLATFORM_PATTERNS) {
    if (entry.regex.test(text) && !found.includes(entry.value)) {
      found.push(entry.value)
    }
  }
  return found
}

function parseVerdict(text) {
  const lower = String(text || '').toLowerCase()
  if (/\b(perfect|masterpiece|10\s*out\s*of\s*10)\b/.test(lower)) return 'perfect'
  if (/\b(go\s+for\s+it|recommended|must\s+watch|must\s+play|great)\b/.test(lower)) {
    return 'go_for_it'
  }
  if (/\b(time\s*pass|timepass|okay|average|decent)\b/.test(lower)) return 'timepass'
  if (/\b(skip|avoid|pass|bad)\b/.test(lower)) return 'skip'
  return ''
}

function parseLanguage(text) {
  const cleaned = cleanPhrase(text)
  if (!cleaned) return ''
  const direct = normalizeLanguageCode(cleaned)
  if (direct) return direct

  const words = cleaned.split(/\s+/)
  for (const word of words) {
    const code = normalizeLanguageCode(word)
    if (code) return code
  }
  return ''
}

function parseGenres(text) {
  const cleaned = cleanPhrase(text)
  if (!cleaned) return []
  const parts = cleaned
    .split(/\s*,\s*|\s+\band\b\s+/i)
    .map((p) => cleanPhrase(p))
    .filter(Boolean)
    .map((p) =>
      p
        .split(/\s+/)
        .map((w) => (w.toLowerCase() === 'sci-fi' || w.toLowerCase() === 'scifi' ? 'Sci-Fi' : w.toLowerCase() === 'rpg' ? 'RPG' : w.toLowerCase() === 'fps' ? 'FPS' : capitalizeFirst(w)))
        .join(' ')
    )
  return Array.from(new Set(parts))
}

function parsePeopleOrStudios(text) {
  const cleaned = cleanPhrase(text)
  if (!cleaned) return ''
  return cleaned
    .split(/\s*,\s*|\s+\band\b\s+/i)
    .map((p) => cleanPhrase(p))
    .filter(Boolean)
    .join(', ')
}

function parseYear(text) {
  const match = String(text || '').match(/\b(19[2-9]\d|20[0-3]\d)\b/)
  return match ? match[1] : ''
}

function normalizeCueKey(rawKey) {
  const key = rawKey.toLowerCase().replace(/\s+/g, ' ').trim()
  if (key === 'title') return 'title'
  if (key === 'year' || key === 'released') return 'year'
  if (key === 'language' || key === 'lang') return 'language'
  if (key === 'platform' || key === 'platforms') return 'platforms'
  if (key === 'genre' || key === 'genres') return 'genres'
  if (
    key === 'cast' ||
    key === 'director' ||
    key === 'starring' ||
    key === 'developer' ||
    key === 'studio'
  ) {
    return 'cast'
  }
  if (key === 'verdict') return 'verdict'
  if (key === 'note' || key === 'notes' || key === 'memory note' || key === 'memory notes') {
    return 'memoryNote'
  }
  if (key === 'overview' || key === 'synopsis' || key === 'plot') return 'overview'
  if (key === 'runtime' || key === 'playtime') return 'runtimeDisplay'
  if (key === 'rating' || key === 'certification' || key === 'esrb') return 'certification'
  return ''
}

/**
 * Deterministically parses a spoken Voice Fill transcript into structured Manual Entry fields.
 * Only returns fields that were explicitly recognized in the transcript.
 */
export function parseVoiceFillTranscript(transcript, { isGames = false } = {}) {
  const raw = String(transcript || '').replace(/\s+/g, ' ').trim()
  if (!raw) return {}

  const parsed = {}
  const matches = []
  CUE_REGEX.lastIndex = 0
  let match
  while ((match = CUE_REGEX.exec(raw)) !== null) {
    matches.push({
      key: normalizeCueKey(match[1]),
      start: match.index,
      contentStart: match.index + match[0].length,
    })
  }

  const leadingText = matches.length > 0 ? raw.slice(0, matches[0].start) : raw

  const extractInlineCues = (phrase, allowYearStrip) => {
    let working = cleanPhrase(phrase)
    if (!working) return ''

    if (!isGames) {
      if (/\banime\b/i.test(working)) {
        parsed.isAnime = true
        working = working.replace(/\banime\b/gi, ' ')
      }
      if (/\b(?:tv\s+shows?|tv\s+series|series)\b/i.test(working)) {
        parsed.mediaType = 'tv'
        working = working.replace(/\b(?:tv\s+shows?|tv\s+series|series)\b/gi, ' ')
      } else if (/\b(?:movies?|films?)\b/i.test(working)) {
        parsed.mediaType = 'movie'
        working = working.replace(/\b(?:movies?|films?)\b/gi, ' ')
      }
    } else {
      const plats = extractPlatforms(working)
      if (plats.length > 0) {
        parsed.platforms = Array.from(new Set([...(parsed.platforms || []), ...plats]))
        for (const entry of PLATFORM_PATTERNS) {
          working = working.replace(entry.regex, ' ')
        }
        working = working.replace(/\b(?:on|for)\s*$/i, ' ')
      }
    }

    if (allowYearStrip && !parsed.releaseYear) {
      const yrMatch = working.match(/\b(19[2-9]\d|20[0-3]\d)\b/)
      if (yrMatch) {
        const candidateWithoutYear = cleanPhrase(working.replace(yrMatch[0], ' '))
        if (candidateWithoutYear) {
          parsed.releaseYear = yrMatch[1]
          working = candidateWithoutYear
        }
      }
    }

    return cleanPhrase(working)
  }

  const leadingTitle = extractInlineCues(leadingText, true)
  if (leadingTitle) {
    parsed.untaggedTitle = leadingTitle
  }

  for (let i = 0; i < matches.length; i += 1) {
    const current = matches[i]
    const next = matches[i + 1]
    const slice = cleanPhrase(raw.slice(current.contentStart, next ? next.start : raw.length))
    if (!slice) continue

    switch (current.key) {
      case 'title': {
        const cleanedTitle = extractInlineCues(slice, false)
        if (cleanedTitle) parsed.title = cleanedTitle
        break
      }
      case 'year': {
        const yr = parseYear(slice)
        if (yr) parsed.releaseYear = yr
        extractInlineCues(slice, false)
        break
      }
      case 'language': {
        if (!isGames) {
          const langCode = parseLanguage(slice)
          if (langCode) parsed.originalLanguage = langCode
        }
        break
      }
      case 'platforms': {
        if (isGames) {
          const plats = extractPlatforms(slice)
          if (plats.length > 0) {
            parsed.platforms = Array.from(new Set([...(parsed.platforms || []), ...plats]))
          }
        }
        break
      }
      case 'genres': {
        const list = parseGenres(slice)
        if (list.length > 0) {
          if (!isGames && list.some((g) => g.toLowerCase() === 'anime')) {
            parsed.isAnime = true
          }
          parsed.genres = list.join(', ')
        }
        break
      }
      case 'cast': {
        const formatted = parsePeopleOrStudios(slice)
        if (formatted) parsed.cast = formatted
        break
      }
      case 'verdict': {
        const tier = parseVerdict(slice)
        if (tier) parsed.ratingTier = tier
        break
      }
      case 'memoryNote': {
        parsed.memoryNote = capitalizeFirst(slice)
        break
      }
      case 'overview': {
        parsed.overview = capitalizeFirst(slice)
        break
      }
      case 'runtimeDisplay': {
        parsed.runtimeDisplay = slice
        break
      }
      case 'certification': {
        parsed.certification = slice.toUpperCase()
        break
      }
      default:
        break
    }
  }

  // Also check full raw text for standalone media type / anime cues if not yet detected
  if (!isGames && !parsed.mediaType && !parsed.isAnime) {
    if (/\banime\b/i.test(raw)) parsed.isAnime = true
    if (/\b(?:tv\s+shows?|tv\s+series)\b/i.test(raw)) parsed.mediaType = 'tv'
  }

  return parsed
}
