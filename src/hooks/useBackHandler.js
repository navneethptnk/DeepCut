import { useEffect, useRef } from 'react'
import { registerBackLayer } from '../utils/backNavigation'

export function useBackHandler(isActive, onBack, priority = 0) {
  const onBackRef = useRef(onBack)

  useEffect(() => {
    onBackRef.current = onBack
  }, [onBack])

  useEffect(() => {
    if (!isActive) return undefined
    return registerBackLayer(priority, onBackRef)
  }, [isActive, priority])
}
