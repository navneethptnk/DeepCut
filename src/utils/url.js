/**
 * Validates that a non-empty string is an absolute http:// or https:// URL.
 */
export function isValidHttpUrl(value) {
  const trimmed = String(value || '').trim()
  if (!trimmed) return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Generates a collision-proof client_id for Manual Entry items.
 */
export function createManualClientId(section = 'cinema') {
  const safeSection = section === 'games' ? 'games' : 'cinema'
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `manual:${safeSection}:${uuid}`
}
