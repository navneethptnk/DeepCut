import { useCallback, useEffect, useRef, useState } from 'react'

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

function mapSpeechError(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access blocked — allow mic permission in browser settings'
    case 'audio-capture':
      return 'No microphone detected — connect a mic and try again'
    case 'no-speech':
      return 'No speech detected — tap the mic and try again'
    case 'network':
      return 'Speech recognition needs an active network connection'
    case 'aborted':
      return ''
    default:
      return 'Voice dictation encountered an error — try again'
  }
}

export function useVoiceInput() {
  const [isSupported] = useState(() => Boolean(getSpeechRecognitionCtor()))
  const [isListening, setIsListening] = useState(false)
  const [activeTarget, setActiveTarget] = useState(null)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [finalTranscript, setFinalTranscript] = useState('')
  const [error, setError] = useState('')

  const recognitionRef = useRef(null)
  const finalBufferRef = useRef('')
  const interimBufferRef = useRef('')
  const callbacksRef = useRef({ onTranscript: null, onComplete: null })
  const abortedRef = useRef(false)

  const cleanupInstance = useCallback(() => {
    const rec = recognitionRef.current
    if (!rec) return
    rec.onresult = null
    rec.onerror = null
    rec.onend = null
    recognitionRef.current = null
  }, [])

  const abortListening = useCallback(() => {
    abortedRef.current = true
    const rec = recognitionRef.current
    if (rec) {
      try {
        rec.abort()
      } catch {
        // Ignore abort errors on inactive instance
      }
      cleanupInstance()
    }
    finalBufferRef.current = ''
    interimBufferRef.current = ''
    setIsListening(false)
    setActiveTarget(null)
    setInterimTranscript('')
  }, [cleanupInstance])

  const stopListening = useCallback(() => {
    abortedRef.current = false
    const rec = recognitionRef.current
    if (!rec) {
      setIsListening(false)
      setActiveTarget(null)
      return
    }
    try {
      rec.stop()
    } catch {
      cleanupInstance()
      setIsListening(false)
      setActiveTarget(null)
    }
  }, [cleanupInstance])

  const startListening = useCallback(
    ({ target, continuous = false, lang, onTranscript, onComplete } = {}) => {
      const Ctor = getSpeechRecognitionCtor()
      if (!Ctor) {
        setError('Voice dictation is not supported in this browser')
        return false
      }

      // Stop any previous session cleanly before starting a new one
      if (recognitionRef.current) {
        abortedRef.current = true
        try {
          recognitionRef.current.abort()
        } catch {
          // Ignore
        }
        cleanupInstance()
      }

      abortedRef.current = false
      finalBufferRef.current = ''
      interimBufferRef.current = ''
      callbacksRef.current = {
        onTranscript: typeof onTranscript === 'function' ? onTranscript : null,
        onComplete: typeof onComplete === 'function' ? onComplete : null,
      }

      setError('')
      setInterimTranscript('')
      setFinalTranscript('')

      let recognition
      try {
        recognition = new Ctor()
      } catch {
        setError('Could not initialize voice recognition in this browser')
        return false
      }

      recognition.continuous = Boolean(continuous)
      recognition.interimResults = true
      recognition.maxAlternatives = 1
      if (lang) {
        recognition.lang = lang
      } else if (typeof navigator !== 'undefined' && navigator.language) {
        recognition.lang = navigator.language
      }

      recognition.onresult = (event) => {
        let finalized = ''
        let interim = ''

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i]
          const chunk = result?.[0]?.transcript || ''
          if (!chunk) continue
          if (result.isFinal) {
            finalized += `${finalized ? ' ' : ''}${chunk.trim()}`
          } else {
            interim += `${interim ? ' ' : ''}${chunk.trim()}`
          }
        }

        finalBufferRef.current = finalized.trim()
        interimBufferRef.current = interim.trim()

        const combined = [finalBufferRef.current, interimBufferRef.current]
          .filter(Boolean)
          .join(' ')
          .trim()

        setFinalTranscript(finalBufferRef.current)
        setInterimTranscript(interimBufferRef.current)

        callbacksRef.current.onTranscript?.({
          finalText: finalBufferRef.current,
          interimText: interimBufferRef.current,
          combinedText: combined,
        })
      }

      recognition.onerror = (event) => {
        const mapped = mapSpeechError(event?.error)
        if (mapped) {
          setError(mapped)
        }
      }

      recognition.onend = () => {
        const wasAborted = abortedRef.current
        const finalText = finalBufferRef.current
        const interimText = interimBufferRef.current
        const combinedText = [finalText, interimText].filter(Boolean).join(' ').trim()
        const onCompleteCb = callbacksRef.current.onComplete

        cleanupInstance()
        setIsListening(false)
        setActiveTarget(null)
        setInterimTranscript('')

        if (!wasAborted && combinedText && onCompleteCb) {
          onCompleteCb({ finalText, interimText, combinedText })
        }
      }

      recognitionRef.current = recognition
      setActiveTarget(target || 'default')
      setIsListening(true)

      try {
        recognition.start()
        return true
      } catch {
        cleanupInstance()
        setIsListening(false)
        setActiveTarget(null)
        setError('Could not start microphone — check browser permissions')
        return false
      }
    },
    [cleanupInstance]
  )

  const clearError = useCallback(() => setError(''), [])

  useEffect(() => {
    return () => {
      abortedRef.current = true
      const rec = recognitionRef.current
      if (rec) {
        try {
          rec.abort()
        } catch {
          // Ignore
        }
        cleanupInstance()
      }
    }
  }, [cleanupInstance])

  return {
    isSupported,
    isListening,
    activeTarget,
    interimTranscript,
    finalTranscript,
    error,
    startListening,
    stopListening,
    abortListening,
    clearError,
  }
}
