import { useEffect, useState } from 'react'
import { getRatingDisplayPreference, RATING_DISPLAY_EVENT } from '../utils/ratings'

export function useRatingDisplayMode() {
  const [mode, setMode] = useState(() => getRatingDisplayPreference())

  useEffect(() => {
    const onChange = (event) => {
      setMode(event?.detail === 'ten' ? 'ten' : getRatingDisplayPreference())
    }
    window.addEventListener(RATING_DISPLAY_EVENT, onChange)
    return () => window.removeEventListener(RATING_DISPLAY_EVENT, onChange)
  }, [])

  return mode
}
