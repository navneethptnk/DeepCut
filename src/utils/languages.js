export const CINEMA_LANGUAGES = {
  en: { code: 'en', language: 'English', industry: 'Hollywood', tmdbMinVotes: 1500 },
  hi: { code: 'hi', language: 'Hindi', industry: 'Bollywood', tmdbMinVotes: 120 },
  te: { code: 'te', language: 'Telugu', industry: 'Tollywood', tmdbMinVotes: 40 },
  ta: { code: 'ta', language: 'Tamil', industry: 'Kollywood', tmdbMinVotes: 45 },
  ml: { code: 'ml', language: 'Malayalam', industry: 'Mollywood', tmdbMinVotes: 30 },
  kn: { code: 'kn', language: 'Kannada', industry: 'Sandalwood', tmdbMinVotes: 25 },
  ko: { code: 'ko', language: 'Korean', industry: 'K-Cinema', tmdbMinVotes: 250 },
  ja: { code: 'ja', language: 'Japanese', industry: 'Japanese Cinema', tmdbMinVotes: 200 },
  es: { code: 'es', language: 'Spanish', industry: 'Spanish Cinema', tmdbMinVotes: 300 },
  fr: { code: 'fr', language: 'French', industry: 'French Cinema', tmdbMinVotes: 300 },
}

export const LANGUAGE_OPTIONS = Object.values(CINEMA_LANGUAGES)

const INDUSTRY_SET = new Set(LANGUAGE_OPTIONS.map((entry) => entry.industry))

const LANGUAGE_NAME_TO_CODE = {
  english: 'en',
  hindi: 'hi',
  telugu: 'te',
  tamil: 'ta',
  malayalam: 'ml',
  kannada: 'kn',
  korean: 'ko',
  japanese: 'ja',
  spanish: 'es',
  castilian: 'es',
  french: 'fr',
  german: 'de',
  italian: 'it',
  portuguese: 'pt',
  russian: 'ru',
  mandarin: 'zh',
  chinese: 'zh',
  cantonese: 'cn',
  marathi: 'mr',
  bengali: 'bn',
  punjabi: 'pa',
  gujarati: 'gu',
  urdu: 'ur',
  arabic: 'ar',
  turkish: 'tr',
  persian: 'fa',
  thai: 'th',
  indonesian: 'id',
  swedish: 'sv',
  danish: 'da',
  norwegian: 'no',
  dutch: 'nl',
  polish: 'pl',
}

/**
 * Normalizes ISO 639-1 codes, locale strings, or OMDb/TVMaze language names
 * into a canonical lowercase ISO 639-1 code.
 */
export function normalizeLanguageCode(input) {
  if (!input || typeof input !== 'string') return ''
  const first = input.split(',')[0].trim().toLowerCase()
  if (!first || first === 'n/a' || first === 'none' || first === 'unknown') return ''

  if (LANGUAGE_NAME_TO_CODE[first]) {
    return LANGUAGE_NAME_TO_CODE[first]
  }

  const localeBase = first.split(/[-_]/)[0]
  if (/^[a-z]{2}$/.test(localeBase)) {
    return localeBase
  }

  return ''
}

export function getIndustryForLanguage(code) {
  const normalized = normalizeLanguageCode(code)
  return CINEMA_LANGUAGES[normalized]?.industry || ''
}

export function getLanguageLabel(code) {
  const normalized = normalizeLanguageCode(code)
  return CINEMA_LANGUAGES[normalized]?.language || ''
}

export function isIndustryCategory(categoryName) {
  return INDUSTRY_SET.has(categoryName)
}
